import { useState } from "react";
import { getGrahaName, getRashiName, translate } from "../../i18n/i18n";
import { RASHI_NAMES, createInitialTimeTravelState, getTransitStateAt, resolveBoundaryJump, type TransitBoundaryKind } from "../../state/timeTravel";
import type { ChartOutput, GrahaId, Language } from "../../types/contracts";
import { MAX_TIMELINE_ISO_DATE, MIN_TIMELINE_ISO_DATE, clampTimelineIsoDate, formatDDMMYYYY } from "../../utils/dateFormat";
import { compute_ashtakavarga, query_transit_bindu } from "../../wasm/pkg/jyotish_core";

export type CollisionRadarKind = "dasha" | "ingress" | "station" | "drop";
export type CollisionRadarFilter = "all" | CollisionRadarKind;
export interface CollisionRadarEvent {
  readonly id: string; readonly isoDate: string; readonly displayDate: string;
  readonly kind: CollisionRadarKind; readonly label: string; readonly severity: "info" | "warn" | "alert";
}
export type CollisionRadarLifecycle =
  | { readonly status: "IDLE" } | { readonly status: "INITIALIZING" } | { readonly status: "PROCESSING" }
  | { readonly status: "SUCCESS"; readonly events: readonly CollisionRadarEvent[] }
  | { readonly status: "FAILURE"; readonly message: string };
export interface CollisionRadarPanelProps {
  readonly chart: ChartOutput; readonly language: Language; readonly targetDateIso: string;
  readonly maxEvents?: number; readonly onSelectDate?: ((isoDate: string) => void) | undefined;
}
const VIM_ORDER: readonly GrahaId[] = ["Ketu", "Venus", "Sun", "Moon", "Mars", "Rahu", "Jupiter", "Saturn", "Mercury"];
const VIM_YEARS: readonly number[] = [7, 20, 6, 10, 7, 18, 16, 19, 17];
const MS_PER_YEAR = 365.2425 * 86_400_000;
const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MAX_DISPLAY = formatDDMMYYYY(MAX_TIMELINE_ISO_DATE);
const RASHI_IDX = new Map<string, number>(RASHI_NAMES.map((n, i) => [n, i]));
const FILTERS: readonly CollisionRadarFilter[] = ["all", "dasha", "ingress", "station", "drop"];
const KIND_KEYS: Readonly<Record<CollisionRadarFilter, string>> = {
  all: "kundaliDiag.radarFilterAll", dasha: "kundaliDiag.radarKindDasha",
  ingress: "kundaliDiag.radarKindIngress", station: "kundaliDiag.radarKindStation", drop: "kundaliDiag.radarKindDrop",
};
const toIso = (ms: number): string => new Date(ms).toISOString().slice(0, 10);
const makeEvent = (id: string, isoDate: string, kind: CollisionRadarKind, label: string, severity: "info" | "warn" | "alert"): CollisionRadarEvent =>
  ({ id, isoDate, displayDate: formatDDMMYYYY(isoDate), kind, label, severity });
function collectMdAdTransitions(chart: ChartOutput, cursorIso: string, lang: Language): CollisionRadarEvent[] {
  const moon = chart.grahas.find((g) => g.graha === "Moon"); const bm = ISO_RE.exec(chart.input.birthDateIso.trim()); const cm = ISO_RE.exec(cursorIso);
  if (!moon || !bm || !cm) return [];
  const lon = ((moon.longitudeDeg % 360) + 360) % 360; const span = 360 / 27; const nak = Math.floor(lon / span); const sIdx = nak % 9;
  const bMs = Date.UTC(Number(bm[1]), Number(bm[2]) - 1, Number(bm[3])); const cMs = Date.UTC(Number(cm[1]), Number(cm[2]) - 1, Number(cm[3]));
  const maxMs = Date.UTC(2040, 11, 31, 23, 59, 59); const out: CollisionRadarEvent[] = [];
  let mdCur = bMs - ((lon - nak * span) / span) * (VIM_YEARS[sIdx] ?? 7) * MS_PER_YEAR;
  for (let i = 0; i < 18 && mdCur <= maxMs; i += 1) {
    const mi = (sIdx + i) % 9; const mdDur = (VIM_YEARS[mi] ?? 7) * MS_PER_YEAR; let adCur = mdCur;
    for (let j = 0; j < 9 && adCur <= maxMs; j += 1) {
      const ai = (mi + j) % 9; const adDur = (mdDur * (VIM_YEARS[ai] ?? 7)) / 120; const iso = adCur > cMs && adCur <= maxMs ? toIso(adCur) : "";
      if (iso >= MIN_TIMELINE_ISO_DATE && iso <= MAX_TIMELINE_ISO_DATE) out.push(makeEvent(`mdad-${iso}-${i}-${j}`, iso, "dasha", translate("kundaliDiag.radarDashaShift", lang, { md: getGrahaName(VIM_ORDER[mi] ?? "Ketu", lang), ad: getGrahaName(VIM_ORDER[ai] ?? "Ketu", lang) }), "warn"));
      adCur += adDur;
    }
    mdCur += mdDur;
  }
  return out;
}

function collectSlowPlanetEvents(cursorIso: string, kind: TransitBoundaryKind, graha: "Saturn" | "Jupiter", sav: readonly number[] | null, lang: Language): CollisionRadarEvent[] {
  const out: CollisionRadarEvent[] = [];
  const gName = getGrahaName(graha, lang);
  let cursor = cursorIso;
  for (let i = 0; i < 40 && cursor < MAX_TIMELINE_ISO_DATE; i += 1) {
    const res = resolveBoundaryJump(createInitialTimeTravelState(cursor), kind);
    if (res.status !== "FOUND" || res.event.dateIso > MAX_TIMELINE_ISO_DATE) break;
    const rx = /stations\s+(Retrograde|Direct)\s+in\s+([A-Za-z]+)/.exec(res.event.label);
    const enter = /enters\s+([A-Za-z]+)/.exec(res.event.label);
    const signIdx = RASHI_IDX.get((rx?.[2] ?? enter?.[1]) ?? "") ?? null;
    const rashi = signIdx !== null ? getRashiName(signIdx, lang) : "";
    const evKind: CollisionRadarKind = rx ? "station" : "ingress";
    const baseLabel = rx
      ? translate(rx[1] === "Retrograde" ? "kundaliDiag.radarStationRx" : "kundaliDiag.radarStationDirect", lang, { graha: gName, rashi })
      : translate("kundaliDiag.radarIngress", lang, { graha: gName, rashi });
    const savVal = signIdx !== null && sav ? (sav[signIdx] ?? null) : null;
    const dropTxt = !rx && savVal !== null && savVal < 28 ? ` · ${translate(savVal < 25 ? "kundaliDiag.radarSavLean" : "kundaliDiag.radarSavDrop", lang, { sav: savVal })}` : "";
    out.push(makeEvent(`${graha}-${res.event.dateIso}-${i}`, res.event.dateIso, evKind, `${baseLabel}${dropTxt}`, savVal !== null && savVal < 25 ? "alert" : rx ? "warn" : "info"));
    if (res.event.dateIso <= cursor) break;
    cursor = res.event.dateIso;
  }
  return out;
}

function readKakshyaSavDrops(chart: ChartOutput, cursorIso: string, lang: Language): { readonly sav: readonly number[] | null; readonly drops: readonly CollisionRadarEvent[] } {
  try {
    const av = compute_ashtakavarga(chart) as { readonly sav: readonly number[] };
    const drops: CollisionRadarEvent[] = [];
    for (const graha of ["Saturn", "Jupiter"] as const) {
      const tr = getTransitStateAt(graha, cursorIso);
      const natal = chart.grahas.find((g) => g.graha === graha);
      const lon = natal && natal.signIndex === tr.signIndex ? natal.longitudeDeg : tr.signIndex * 30 + 15;
      const kc = query_transit_bindu(chart, graha, lon) as { readonly kakshyaHasBindu: boolean; readonly kakshyaLord: string; readonly signSavBindus: number };
      if (!kc.kakshyaHasBindu || kc.signSavBindus < 28) {
        const lord = kc.kakshyaLord === "Lagna" ? translate("chartView.lagna", lang) : getGrahaName(kc.kakshyaLord as GrahaId, lang);
        const msg = !kc.kakshyaHasBindu ? translate("kundaliDiag.radarKakshyaDrop", lang, { lord }) : translate(kc.signSavBindus < 25 ? "kundaliDiag.radarSavLean" : "kundaliDiag.radarSavDrop", lang, { sav: kc.signSavBindus });
        drops.push(makeEvent(`drop-${graha}-${cursorIso}`, cursorIso, "drop", `${getGrahaName(graha, lang)} · ${msg}`, kc.signSavBindus < 25 ? "alert" : "warn"));
      }
    }
    return { sav: av.sav, drops };
  } catch { return { sav: null, drops: [] }; }
}

/** Pure deterministic event builder strictly bounded to `[cursorIso, 2040-12-31]`. */
export function buildCollisionRadarEvents(chart: ChartOutput, targetDateIso: string, lang: Language, maxEvents = 24): CollisionRadarLifecycle {
  try {
    const cursorIso = clampTimelineIsoDate(targetDateIso.trim());
    const { sav, drops } = readKakshyaSavDrops(chart, cursorIso, lang);
    const events = [
      ...drops, ...collectMdAdTransitions(chart, cursorIso, lang),
      ...collectSlowPlanetEvents(cursorIso, "SATURN_SHIFT", "Saturn", sav, lang),
      ...collectSlowPlanetEvents(cursorIso, "JUPITER_SHIFT", "Jupiter", sav, lang),
    ]
      .filter((ev) => ev.isoDate >= cursorIso && ev.isoDate >= MIN_TIMELINE_ISO_DATE && ev.isoDate <= MAX_TIMELINE_ISO_DATE)
      .sort((a, b) => (a.isoDate < b.isoDate ? -1 : a.isoDate > b.isoDate ? 1 : a.id.localeCompare(b.id)))
      .slice(0, Math.max(1, maxEvents));
    return { status: "SUCCESS", events };
  } catch { return { status: "FAILURE", message: translate("kundaliDiag.radarError", lang) }; }
}

/** Dasha & Gochara Collision Radar panel bounded strictly to `2040-12-31` in `DD/MM/YYYY`. */
export function CollisionRadarPanel(props: CollisionRadarPanelProps) {
  const [filter, setFilter] = useState<CollisionRadarFilter>("all");
  const { chart, language: lang, onSelectDate, maxEvents = 24 } = props;
  const raw = props.targetDateIso.trim(); const cursorIso = clampTimelineIsoDate(raw);
  const clamped = raw > MAX_TIMELINE_ISO_DATE || raw < MIN_TIMELINE_ISO_DATE || cursorIso === MAX_TIMELINE_ISO_DATE;
  const lifecycle = buildCollisionRadarEvents(chart, cursorIso, lang, maxEvents);
  const visible = lifecycle.status === "SUCCESS" ? (filter === "all" ? lifecycle.events : lifecycle.events.filter((e) => e.kind === filter)) : [];
  return (
    <section className="ty-kd-panel ty-numeric" data-collision-radar-panel="true" data-max-date={MAX_DISPLAY} data-boundary-clamped={clamped ? "true" : "false"} data-status={lifecycle.status} lang={lang} aria-label={translate("kundaliDiag.radarTitle", lang)}>
      <div className="ty-kd-head"><h3 className="ty-kd-title">{translate("kundaliDiag.radarTitle", lang)}</h3><span className="ty-kd-pill">{translate("kundaliDiag.radarWindow", lang, { from: formatDDMMYYYY(cursorIso), to: MAX_DISPLAY })}</span></div>
      <div className="ty-kd-row" role="group" aria-label={translate("kundaliDiag.radarFilterAria", lang)}>{FILTERS.map((k) => <button key={k} type="button" className="ty-touch-target ty-kd-tab" aria-pressed={filter === k} onClick={() => setFilter(k)}>{translate(KIND_KEYS[k], lang)}</button>)}</div>
      {clamped ? <p className="ty-kd-sub ty-kd-pill-warn" role="status">{translate("kundaliDiag.radarClamped", lang)}</p> : null}
      {lifecycle.status === "FAILURE" ? <p className="ty-kd-sub ty-kd-pill-err" role="alert">{lifecycle.message}</p> : null}
      {lifecycle.status === "SUCCESS" && visible.length === 0 ? <p className="ty-kd-sub" role="status">{translate("kundaliDiag.radarEmpty", lang)}</p> : null}
      {lifecycle.status === "SUCCESS" && visible.length > 0 ? <div className="ty-kd-grid">{visible.map((ev) => { const cls = ev.severity === "alert" ? "ty-kd-pill ty-kd-pill-err" : ev.severity === "warn" ? "ty-kd-pill ty-kd-pill-warn" : "ty-kd-pill"; const inner = (<><div className="ty-kd-row" style={{ justifyContent: "space-between" }}><span className={cls}>{translate(KIND_KEYS[ev.kind], lang)}</span><strong>{ev.displayDate}</strong></div><span className="ty-kd-sub">{ev.label}</span></>); return onSelectDate ? <button key={ev.id} type="button" className="ty-touch-target ty-kd-card ty-kd-event-btn" data-radar-date={ev.displayDate} onClick={() => onSelectDate(ev.isoDate)}>{inner}</button> : <article key={ev.id} className="ty-kd-card" data-radar-date={ev.displayDate}>{inner}</article>; })}</div> : null}
    </section>
  );
}
