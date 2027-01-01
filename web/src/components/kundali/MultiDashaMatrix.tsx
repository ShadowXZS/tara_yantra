import { useState, type KeyboardEvent } from "react";
import { getGrahaName, getNakshatraName, getRashiName, translate } from "../../i18n/i18n";
import type { ChartOutput, GrahaId, Language, MultiDashaSystemId } from "../../types/contracts";
import { MAX_TIMELINE_ISO_DATE, MIN_TIMELINE_ISO_DATE, clampTimelineIsoDate, formatDDMMYYYY } from "../../utils/dateFormat";
import { compute_chara_dashas, compute_mudda_dashas, compute_yogini_dashas, lookup_vimshottari_at } from "../../wasm/pkg/jyotish_core";

export type MatrixDashaSystem = "Vimshottari" | "Yogini" | "Chara" | "Mudda";
export interface MultiDashaMatrixProps {
  readonly chart: ChartOutput; readonly language: Language; readonly targetDateIso: string;
  readonly activeSystem?: MatrixDashaSystem | undefined; readonly onSystemChange?: ((next: MultiDashaSystemId) => void) | undefined;
}
interface RawPeriod { readonly label: string; readonly lord?: GrahaId; readonly yogini?: string; readonly signIndex?: number; readonly startJd: number; readonly endJd: number; readonly durationDays: number; }
interface RawVimStack { readonly balance: { readonly nakshatraIndex: number; readonly startingLord: GrahaId; readonly balanceYears: number }; readonly mahadasha: RawPeriod; readonly antardasha: RawPeriod; readonly pratyantardasha: RawPeriod; readonly sookshma: RawPeriod; readonly prana: RawPeriod; }
interface MatrixRow { readonly id: string; readonly title: string; readonly subtitle: string; readonly startDisplay: string; readonly endDisplay: string; readonly isActive: boolean; }
type MatrixLifecycle =
  | { readonly status: "IDLE" | "INITIALIZING" | "PROCESSING" }
  | { readonly status: "SUCCESS"; readonly cycleYears: number; readonly balanceText?: string; readonly rows: readonly MatrixRow[] }
  | { readonly status: "FAILURE"; readonly message: string };

const SYSTEMS: readonly MatrixDashaSystem[] = ["Vimshottari", "Yogini", "Chara", "Mudda"];
const MAX_DISPLAY = formatDDMMYYYY(MAX_TIMELINE_ISO_DATE);

function isoToJdUt(iso: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  const y0 = m ? Number(m[1]) : 2026; const mo0 = m ? Number(m[2]) : 1; const d = m ? Number(m[3]) : 1;
  const y = mo0 <= 2 ? y0 - 1 : y0; const mo = mo0 <= 2 ? mo0 + 12 : mo0;
  const a = Math.floor(y / 100);
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (mo + 1)) + d + (2 - a + Math.floor(a / 4)) - 1524.5;
}
const jdToDmy = (jd: number): string => formatDDMMYYYY(new Date(Math.round((jd - 2440587.5) * 86_400_000)).toISOString().slice(0, 10));
const sysLabel = (sys: MatrixDashaSystem, lang: Language): string =>
  sys === "Mudda" ? translate("kundaliDiag.dashaMudda", lang) : translate(`dasha.systems.${sys}`, lang);

function resolveVarshaStartJd(birthIso: string, targetIso: string): number {
  const bm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthIso.trim());
  const tm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(targetIso.trim());
  if (!bm || !tm) return isoToJdUt(targetIso);
  const tYear = Number(tm[1]); const year = `${tm[2]}-${tm[3]}` < `${bm[2]}-${bm[3]}` ? tYear - 1 : tYear;
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const day = bm[2] === "02" && bm[3] === "29" && !leap ? "28" : bm[3];
  return isoToJdUt(`${String(year).padStart(4, "0")}-${bm[2]}-${day}`);
}

function formatBalance(bal: RawVimStack["balance"], lang: Language): string {
  const y = Math.floor(bal.balanceYears); const remM = (bal.balanceYears - y) * 12;
  const m = Math.floor(remM); const d = Math.floor((remM - m) * 30.4375);
  return `${getGrahaName(bal.startingLord, lang)} (${getNakshatraName(bal.nakshatraIndex, lang)}) · ${y}${translate("kundaliDiag.dashaUnitY", lang)} ${m}${translate("kundaliDiag.dashaUnitM", lang)} ${d}${translate("kundaliDiag.dashaUnitD", lang)}`;
}

function periodTitle(p: RawPeriod, sys: MatrixDashaSystem, lang: Language): string {
  if (sys === "Yogini" && p.yogini) return translate(`dasha.yoginis.${p.yogini}`, lang);
  if (sys === "Chara" && p.signIndex !== undefined) return getRashiName(p.signIndex, lang);
  return p.lord ? getGrahaName(p.lord, lang) : p.label;
}

function computeVimshottari(chart: ChartOutput, moonLon: number, targetJd: number, lang: Language): MatrixLifecycle {
  const st = lookup_vimshottari_at(moonLon, chart.julianDayUt, Math.max(chart.julianDayUt, targetJd)) as RawVimStack;
  const levels = [["Mahadasha", st.mahadasha], ["Antardasha", st.antardasha], ["Pratyantardasha", st.pratyantardasha], ["Sookshma", st.sookshma], ["Prana", st.prana]] as const;
  return {
    status: "SUCCESS", cycleYears: 120, balanceText: formatBalance(st.balance, lang),
    rows: levels.map(([lvl, p]) => ({ id: `${lvl}-${p.startJd}`, title: getGrahaName(p.lord ?? "Sun", lang), subtitle: translate(`dasha.levels.${lvl}`, lang), startDisplay: jdToDmy(Math.max(chart.julianDayUt, p.startJd)), endDisplay: jdToDmy(p.endJd), isActive: true })),
  };
}

function computeListSystem(sys: MatrixDashaSystem, chart: ChartOutput, moonLon: number, targetIso: string, targetJd: number, lang: Language): MatrixLifecycle {
  if (sys === "Chara" && (chart.input.birthTimeApproximate || chart.badge.birthTimeApproximate)) return { status: "IDLE" };
  const raw = sys === "Yogini" ? compute_yogini_dashas(moonLon, chart.julianDayUt) : sys === "Chara" ? compute_chara_dashas(chart) : compute_mudda_dashas(moonLon, resolveVarshaStartJd(chart.input.birthDateIso, targetIso));
  const list = raw as readonly RawPeriod[];
  const rows: MatrixRow[] = list.map((p, idx) => ({ id: `${sys}-${idx}-${p.startJd}`, title: periodTitle(p, sys, lang), subtitle: p.lord && sys !== "Mudda" ? getGrahaName(p.lord, lang) : sysLabel(sys, lang), startDisplay: jdToDmy(p.startJd), endDisplay: jdToDmy(p.endJd), isActive: targetJd >= p.startJd && targetJd < p.endJd }));
  const cycleYears = sys === "Yogini" ? 36 : sys === "Mudda" ? 1 : Math.round(list.reduce((a, p) => a + p.durationDays, 0) / 365.25);
  return { status: "SUCCESS", cycleYears, rows };
}

function resolveLifecycle(sys: MatrixDashaSystem, chart: ChartOutput, targetIso: string, lang: Language): MatrixLifecycle {
  const moon = chart.grahas.find((g) => g.graha === "Moon");
  if (!moon) return { status: "FAILURE", message: "Missing Moon longitude." };
  try {
    const targetJd = isoToJdUt(targetIso);
    return sys === "Vimshottari" ? computeVimshottari(chart, moon.longitudeDeg, targetJd, lang) : computeListSystem(sys, chart, moon.longitudeDeg, targetIso, targetJd, lang);
  } catch (err) {
    const message = typeof err === "object" && err !== null && "message" in err ? String((err as { message: unknown }).message) : "Dasha unavailable.";
    return { status: "FAILURE", message };
  }
}

function MatrixRowsGrid(p: { readonly lifecycle: Extract<MatrixLifecycle, { readonly status: "SUCCESS" }>; readonly lang: Language }) {
  return (
    <>
      <div className="ty-kd-row">
        <span className="ty-kd-pill">{translate("kundaliDiag.dashaCycle", p.lang, { years: p.lifecycle.cycleYears })}</span>
        {p.lifecycle.balanceText ? <span className="ty-kd-pill ty-kd-pill-ok">{`${translate("kundaliDiag.dashaBirthBalance", p.lang)}: ${p.lifecycle.balanceText}`}</span> : null}
      </div>
      <div className="ty-kd-grid">
        {p.lifecycle.rows.map((r) => (
          <article key={r.id} className="ty-kd-card" data-active={r.isActive ? "true" : "false"}>
            <div className="ty-kd-row" style={{ justifyContent: "space-between" }}>
              <strong>{r.title}</strong>
              {r.isActive ? <span className="ty-kd-pill">{translate("dasha.activeBadge", p.lang)}</span> : null}
            </div>
            <span className="ty-kd-sub">{r.subtitle}</span>
            <span className="ty-kd-sub">{translate("kundaliDiag.dashaRange", p.lang, { start: r.startDisplay, end: r.endDisplay })}</span>
          </article>
        ))}
      </div>
    </>
  );
}

/** Multi-System Dasha Matrix: Vimshottari (5 levels + birth balance), Yogini, Chara & Mudda. */
export function MultiDashaMatrix(props: MultiDashaMatrixProps) {
  const { chart, language: lang } = props;
  const [localSys, setLocalSys] = useState<MatrixDashaSystem>("Vimshottari");
  const sys = props.activeSystem ?? localSys;
  const rawDate = props.targetDateIso.trim();
  const targetIso = clampTimelineIsoDate(rawDate);
  const isClamped = rawDate > MAX_TIMELINE_ISO_DATE || rawDate < MIN_TIMELINE_ISO_DATE;
  const tobUnknown = chart.input.birthTimeApproximate || chart.badge.birthTimeApproximate;
  const lifecycle = resolveLifecycle(sys, chart, targetIso, lang);
  const selectSys = (next: MatrixDashaSystem): void => { if (props.activeSystem === undefined) setLocalSys(next); if (next !== "Mudda") props.onSystemChange?.(next); };
  const onKey = (idx: number, e: KeyboardEvent<HTMLButtonElement>): void => {
    if (e.key === "ArrowRight") selectSys(SYSTEMS[(idx + 1) % SYSTEMS.length] ?? "Vimshottari");
    if (e.key === "ArrowLeft") selectSys(SYSTEMS[(idx + SYSTEMS.length - 1) % SYSTEMS.length] ?? "Vimshottari");
  };
  return (
    <section className="ty-kd-panel ty-numeric" data-multi-dasha-matrix="true" data-dasha-system={sys} data-status={lifecycle.status} aria-label={translate("kundaliDiag.dashaTitle", lang)}>
      <div className="ty-kd-head">
        <div><h3 className="ty-kd-title">{translate("kundaliDiag.dashaTitle", lang)}</h3><p className="ty-kd-sub">{translate("kundaliDiag.dashaSubtitle", lang, { date: formatDDMMYYYY(targetIso) })}</p></div>
        <div className="ty-kd-row" role="tablist" aria-label={translate("kundaliDiag.dashaTabsAria", lang)}>
          {SYSTEMS.map((it, idx) => <button key={it} type="button" role="tab" aria-selected={sys === it} className="ty-kd-tab ty-touch-target" onClick={() => selectSys(it)} onKeyDown={(e) => onKey(idx, e)}>{sysLabel(it, lang)}</button>)}
        </div>
      </div>
      {isClamped ? <p className="ty-kd-sub ty-kd-pill-warn" role="status">{`${translate("kundaliDiag.dashaClamped", lang)} (${MAX_DISPLAY})`}</p> : null}
      {tobUnknown ? <p className="ty-kd-sub ty-kd-pill-warn" role="status">{sys === "Chara" ? `${translate("chartView.tobUnknownBadge", lang)} · ${translate("kundaliDiag.dashaCharaPaused", lang)}` : translate("states.dasha.warningApproxTime", lang)}</p> : null}
      {lifecycle.status === "FAILURE" ? <p className="ty-kd-card ty-kd-pill-err" role="alert">{`${translate("kundaliDiag.dashaUnavailable", lang)} ${lifecycle.message}`}</p> : null}
      {lifecycle.status === "SUCCESS" ? <MatrixRowsGrid lifecycle={lifecycle} lang={lang} /> : null}
    </section>
  );
}
