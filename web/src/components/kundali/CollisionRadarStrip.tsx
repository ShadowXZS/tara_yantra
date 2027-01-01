import { getGrahaName, getRashiName, translate } from "../../i18n/i18n";
import { RASHI_NAMES, addDaysIso, computeActiveDashaInfo, createInitialTimeTravelState, resolveBoundaryJump, type TransitBoundaryKind } from "../../state/timeTravel";
import type { ChartOutput, GrahaId, Language } from "../../types/contracts";
import { MAX_TIMELINE_ISO_DATE, MIN_TIMELINE_ISO_DATE, clampTimelineIsoDate, formatDDMMYYYY } from "../../utils/dateFormat";
import { compute_ashtakavarga, query_transit_bindu } from "../../wasm/pkg/jyotish_core";

export interface CollisionRadarStripProps {
  readonly chart: ChartOutput;
  readonly language: Language;
  readonly targetDateIso: string;
  readonly onSelectDate?: ((isoDate: string) => void) | undefined;
}

type RadarKind = "dasha" | "ingress" | "station" | "drop";
interface RadarEvent { readonly id: string; readonly isoDate: string; readonly kind: RadarKind; readonly label: string; readonly severity: "info" | "warn" | "alert"; }
type RadarLifecycle =
  | { readonly status: "IDLE" }
  | { readonly status: "INITIALIZING" }
  | { readonly status: "PROCESSING" }
  | { readonly status: "SUCCESS"; readonly events: readonly RadarEvent[] }
  | { readonly status: "FAILURE"; readonly message: string };

const MAX_DISPLAY = formatDDMMYYYY(MAX_TIMELINE_ISO_DATE);
const RASHI_IDX = new Map<string, number>(RASHI_NAMES.map((name, i) => [name, i]));

function parseTransitLabel(raw: string, graha: "Saturn" | "Jupiter", lang: Language): { readonly kind: RadarKind; readonly label: string; readonly signIdx: number | null } {
  const gName = getGrahaName(graha, lang);
  const rxMatch = /stations\s+(Retrograde|Direct)\s+in\s+([A-Za-z]+)/.exec(raw);
  if (rxMatch) {
    const signIdx = RASHI_IDX.get(rxMatch[2] ?? "") ?? null;
    const rashi = signIdx !== null ? getRashiName(signIdx, lang) : "";
    return { kind: "station", label: translate(rxMatch[1] === "Retrograde" ? "kundaliDiag.radarStationRx" : "kundaliDiag.radarStationDirect", lang, { graha: gName, rashi }), signIdx };
  }
  const enterMatch = /enters\s+([A-Za-z]+)/.exec(raw);
  const signIdx = enterMatch ? (RASHI_IDX.get(enterMatch[1] ?? "") ?? null) : null;
  const rashi = signIdx !== null ? getRashiName(signIdx, lang) : "";
  return { kind: "ingress", label: translate("kundaliDiag.radarIngress", lang, { graha: gName, rashi }), signIdx };
}

function collectTransitEvents(cursorIso: string, kind: TransitBoundaryKind, graha: "Saturn" | "Jupiter", sav: readonly number[] | null, lang: Language): RadarEvent[] {
  const out: RadarEvent[] = [];
  let cursor = cursorIso;
  for (let i = 0; i < 4 && cursor < MAX_TIMELINE_ISO_DATE; i += 1) {
    const res = resolveBoundaryJump(createInitialTimeTravelState(cursor), kind);
    if (res.status !== "FOUND" || res.event.dateIso > MAX_TIMELINE_ISO_DATE) break;
    const parsed = parseTransitLabel(res.event.label, graha, lang);
    const savVal = parsed.signIdx !== null && sav ? (sav[parsed.signIdx] ?? null) : null;
    const dropTxt = savVal !== null && savVal < 28 ? ` · ${translate(savVal < 25 ? "kundaliDiag.radarSavLean" : "kundaliDiag.radarSavDrop", lang, { sav: savVal })}` : "";
    out.push({ id: `${graha}-${res.event.dateIso}-${i}`, isoDate: res.event.dateIso, kind: parsed.kind, label: `${parsed.label}${dropTxt}`, severity: savVal !== null && savVal < 25 ? "alert" : parsed.kind === "station" ? "warn" : "info" });
    if (res.event.dateIso <= cursor) break;
    cursor = res.event.dateIso;
  }
  return out;
}

function collectDashaEvents(chart: ChartOutput, cursorIso: string, lang: Language): RadarEvent[] {
  const moon = chart.grahas.find((g) => g.graha === "Moon");
  if (!moon) return [];
  const out: RadarEvent[] = [];
  let cursor = cursorIso;
  const curInfo = computeActiveDashaInfo(chart.input.birthDateIso, moon.longitudeDeg, cursor);
  let prevMdAd = curInfo ? `${curInfo.md}/${curInfo.ad}` : "";
  for (let i = 0; i < 6 && cursor < MAX_TIMELINE_ISO_DATE; i += 1) {
    const info = computeActiveDashaInfo(chart.input.birthDateIso, moon.longitudeDeg, cursor);
    if (!info?.nextChangeDateIso || info.nextChangeDateIso > MAX_TIMELINE_ISO_DATE) break;
    const nextCursor = addDaysIso(info.nextChangeDateIso, 1);
    const nextInfo = computeActiveDashaInfo(chart.input.birthDateIso, moon.longitudeDeg, nextCursor);
    const nextMdAd = nextInfo ? `${nextInfo.md}/${nextInfo.ad}` : "";
    if (nextInfo && nextMdAd !== prevMdAd) {
      out.push({ id: `dasha-${info.nextChangeDateIso}-${i}`, isoDate: info.nextChangeDateIso, kind: "dasha", label: translate("kundaliDiag.radarDashaShift", lang, { md: getGrahaName(nextInfo.md as GrahaId, lang), ad: getGrahaName(nextInfo.ad as GrahaId, lang) }), severity: "warn" });
      prevMdAd = nextMdAd;
    }
    if (nextCursor <= cursor) break;
    cursor = nextCursor;
  }
  return out;
}

function readSavAndKakshyaDrop(chart: ChartOutput, cursorIso: string, lang: Language): { readonly sav: readonly number[] | null; readonly drop: RadarEvent | null } {
  try {
    const av = compute_ashtakavarga(chart) as { readonly sav: readonly number[] };
    const sat = chart.grahas.find((g) => g.graha === "Saturn");
    if (!sat) return { sav: av.sav, drop: null };
    const kc = query_transit_bindu(chart, "Saturn", sat.longitudeDeg) as { readonly kakshyaHasBindu: boolean; readonly kakshyaLord: string; readonly signSavBindus: number };
    if (kc.kakshyaHasBindu && kc.signSavBindus >= 28) return { sav: av.sav, drop: null };
    const lord = kc.kakshyaLord === "Lagna" ? translate("chartView.lagna", lang) : getGrahaName(kc.kakshyaLord as GrahaId, lang);
    const lbl = !kc.kakshyaHasBindu ? translate("kundaliDiag.radarKakshyaDrop", lang, { lord }) : translate(kc.signSavBindus < 25 ? "kundaliDiag.radarSavLean" : "kundaliDiag.radarSavDrop", lang, { sav: kc.signSavBindus });
    return { sav: av.sav, drop: { id: `drop-${cursorIso}`, isoDate: cursorIso, kind: "drop", label: `${getGrahaName("Saturn", lang)} · ${lbl}`, severity: kc.signSavBindus < 25 ? "alert" : "warn" } };
  } catch { return { sav: null, drop: null }; }
}

function buildRadarLifecycle(chart: ChartOutput, cursorIso: string, lang: Language): RadarLifecycle {
  const { sav, drop } = readSavAndKakshyaDrop(chart, cursorIso, lang);
  const events: RadarEvent[] = [
    ...(drop ? [drop] : []),
    ...collectDashaEvents(chart, cursorIso, lang),
    ...collectTransitEvents(cursorIso, "SATURN_SHIFT", "Saturn", sav, lang),
    ...collectTransitEvents(cursorIso, "JUPITER_SHIFT", "Jupiter", sav, lang),
  ]
    .filter((ev) => ev.isoDate >= MIN_TIMELINE_ISO_DATE && ev.isoDate <= MAX_TIMELINE_ISO_DATE)
    .sort((a, b) => (a.isoDate < b.isoDate ? -1 : a.isoDate > b.isoDate ? 1 : 0))
    .slice(0, 8);
  return { status: "SUCCESS", events };
}

const KIND_KEY: Readonly<Record<RadarKind, string>> = {
  dasha: "kundaliDiag.radarKindDasha",
  ingress: "kundaliDiag.radarKindIngress",
  station: "kundaliDiag.radarKindStation",
  drop: "kundaliDiag.radarKindDrop",
};

/** Compact Dasha & Gochara Collision Radar strip bounded strictly to MAX_TIMELINE_ISO_DATE (2040-12-31). */
export function CollisionRadarStrip(props: CollisionRadarStripProps) {
  const { chart, language: lang, onSelectDate } = props;
  const raw = props.targetDateIso.trim();
  const cursorIso = clampTimelineIsoDate(raw);
  const isClamped = raw > MAX_TIMELINE_ISO_DATE || raw < MIN_TIMELINE_ISO_DATE || cursorIso === MAX_TIMELINE_ISO_DATE;
  const lifecycle = buildRadarLifecycle(chart, cursorIso, lang);
  return (
    <section className="ty-kd-panel ty-numeric" data-collision-radar="true" data-max-date={MAX_DISPLAY} data-boundary-clamped={isClamped ? "true" : "false"} data-status={lifecycle.status} aria-label={translate("kundaliDiag.radarTitle", lang)}>
      <div className="ty-kd-head">
        <h3 className="ty-kd-title">{translate("kundaliDiag.radarTitle", lang)}</h3>
        <span className="ty-kd-pill">{translate("kundaliDiag.radarWindow", lang, { from: formatDDMMYYYY(cursorIso), to: MAX_DISPLAY })}</span>
      </div>
      {isClamped ? <p className="ty-kd-sub ty-kd-pill-warn" role="status">{translate("kundaliDiag.radarClamped", lang)}</p> : null}
      {lifecycle.status === "SUCCESS" && lifecycle.events.length === 0 ? <p className="ty-kd-sub" role="status">{translate("kundaliDiag.radarEmpty", lang)}</p> : null}
      {lifecycle.status === "SUCCESS" && lifecycle.events.length > 0 ? (
        <div className="ty-kd-grid">
          {lifecycle.events.map((ev) => {
            const badgeCls = ev.severity === "alert" ? "ty-kd-pill ty-kd-pill-err" : ev.severity === "warn" ? "ty-kd-pill ty-kd-pill-warn" : "ty-kd-pill";
            const inner = (<><div className="ty-kd-row" style={{ justifyContent: "space-between" }}><span className={badgeCls}>{translate(KIND_KEY[ev.kind], lang)}</span><strong>{formatDDMMYYYY(ev.isoDate)}</strong></div><span className="ty-kd-sub">{ev.label}</span></>);
            return onSelectDate ? <button key={ev.id} type="button" className="ty-kd-card ty-kd-event-btn" onClick={() => onSelectDate(ev.isoDate)}>{inner}</button> : <article key={ev.id} className="ty-kd-card">{inner}</article>;
          })}
        </div>
      ) : null}
    </section>
  );
}
