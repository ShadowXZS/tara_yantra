import { getGrahaName, getNakshatraName, getRashiName, translate } from "../../i18n/i18n";
import { computeGocharaPositions, evaluateSaturnPhase, type ChartDisplayMode } from "../../state/consultationStore";
import { computeActiveDashaInfo } from "../../state/timeTravel";
import type { ChartOutput, GrahaId, Language } from "../../types/contracts";
import { formatDDMMYYYY } from "../../utils/dateFormat";
import { LORDS, normDeg } from "../inspector/HouseTabContent";

export interface KundaliSummaryStripProps {
  readonly chart: ChartOutput;
  readonly natalChart: ChartOutput;
  readonly language: Language;
  readonly mode: ChartDisplayMode;
  readonly transitDateIso: string;
  readonly selectedHouse: number | null;
  readonly clientName?: string | undefined;
}

const STRIP_CSS = `
.ty-kss{box-sizing:border-box;width:100%;background:var(--color-surface-base);border:1px solid var(--color-border-subtle);border-radius:var(--radius-md);padding:var(--space-3);display:grid;grid-template-columns:repeat(auto-fit,minmax(min(138px,100%),1fr));gap:var(--space-2)}
.ty-kss-stat{display:grid;gap:var(--space-1);min-width:0}
.ty-kss-k{font-size:var(--text-caption);color:var(--color-text-muted);font-weight:600}
.ty-kss-v{font-size:var(--text-body-sm);color:var(--color-text-primary);font-weight:600;overflow-wrap:anywhere}
.ty-kss-warn{color:var(--color-warning-text)}
`;

const EXALT_SIGN: Partial<Record<GrahaId, number>> = { Sun: 0, Moon: 1, Mars: 9, Mercury: 5, Jupiter: 3, Venus: 11, Saturn: 6 };
const DEBIL_SIGN: Partial<Record<GrahaId, number>> = { Sun: 6, Moon: 7, Mars: 3, Mercury: 11, Jupiter: 9, Venus: 5, Saturn: 0 };

function resolveDignityKey(graha: GrahaId, signIndex: number): string {
  if (EXALT_SIGN[graha] === signIndex) return "chartView.dignityExalted";
  if (DEBIL_SIGN[graha] === signIndex) return "chartView.dignityDebilitated";
  if (LORDS[signIndex] === graha) return "chartView.dignityOwn";
  return "chartView.dignityNeutral";
}

function resolveSaturnPhaseKey(moonSign: number, transitDateIso: string): { readonly key: string; readonly warn: boolean } {
  const gochara = computeGocharaPositions(transitDateIso, moonSign);
  const saturn = gochara.find((g) => g.graha === "Saturn");
  const phase = saturn ? evaluateSaturnPhase(moonSign, saturn.signIndex) : "None";
  if (phase === "SadeSatiRising") return { key: "ui.phaseRising", warn: true };
  if (phase === "SadeSatiPeak") return { key: "ui.phasePeak", warn: true };
  if (phase === "SadeSatiSetting") return { key: "ui.phaseSetting", warn: true };
  if (phase === "AshtamaShani") return { key: "ui.phaseAshtama", warn: true };
  return { key: "ui.phaseClear", warn: false };
}

function StatItem(p: { readonly label: string; readonly value: string; readonly warn?: boolean }) {
  return (
    <div className="ty-kss-stat">
      <span className="ty-kss-k">{p.label}</span>
      <span className={p.warn ? "ty-kss-v ty-kss-warn" : "ty-kss-v"}>{p.value}</span>
    </div>
  );
}

/** At-a-glance tabular-nums Kundali Summary Strip synced to targetDate (DD/MM/YYYY). */
export function KundaliSummaryStrip(props: KundaliSummaryStripProps) {
  const { chart, natalChart, language: lang, transitDateIso } = props;
  const tobUnknown = natalChart.input.birthTimeApproximate || natalChart.badge.birthTimeApproximate;
  const ascIdx = Math.floor(normDeg(chart.ascendantDeg) / 30);
  const lagnaDeg = normDeg(chart.ascendantDeg % 30).toFixed(1);
  const moon = chart.grahas.find((g) => g.graha === "Moon");
  const natalMoon = natalChart.grahas.find((g) => g.graha === "Moon");
  const lagnaLord = LORDS[ascIdx] ?? "Sun";
  const lordPos = chart.grahas.find((g) => g.graha === lagnaLord);
  const dasha = natalMoon ? computeActiveDashaInfo(natalChart.input.birthDateIso, natalMoon.longitudeDeg, transitDateIso) : null;
  const gLbl = (id: string | null | undefined): string => (id ? getGrahaName(id as GrahaId, lang) : "—");
  const dashaText = dasha ? `${gLbl(dasha.md)} / ${gLbl(dasha.ad)} / ${gLbl(dasha.pd)}` : "—";
  const saturn = resolveSaturnPhaseKey(natalMoon?.signIndex ?? 0, transitDateIso);
  const lagnaVal = tobUnknown ? translate("chartView.tobUnknownBadge", lang) : `${getRashiName(ascIdx, lang)} ${lagnaDeg}°`;
  const nakVal = moon ? `${getNakshatraName(moon.nakshatraIndex, lang)} ${translate("chartView.padaLabel", lang, { pada: moon.pada })}` : translate("chartView.pending", lang);
  const lordVal = tobUnknown || !lordPos
    ? "—"
    : `${getGrahaName(lagnaLord, lang)} (${translate("chartView.inHouse", lang, { house: lordPos.houseNumber })} · ${translate(resolveDignityKey(lagnaLord, lordPos.signIndex), lang)})`;
  return (
    <>
      <style>{STRIP_CSS}</style>
      <div className="ty-kss ty-numeric" data-kundali-summary-strip="true" aria-label={translate("chartView.summaryAria", lang)}>
        <StatItem label={translate("chartView.lagna", lang)} value={lagnaVal} warn={tobUnknown} />
        <StatItem label={translate("chartView.moonSign", lang)} value={moon ? getRashiName(moon.signIndex, lang) : translate("chartView.pending", lang)} />
        <StatItem label={translate("chartView.nakshatra", lang)} value={nakVal} />
        <StatItem label={translate("chartView.lagnaLord", lang)} value={lordVal} />
        <StatItem label={`${translate("chartView.activeMdAdPd", lang)} (${formatDDMMYYYY(transitDateIso)})`} value={dashaText} />
        <StatItem label={translate("chartView.saturnStatus", lang)} value={translate(saturn.key, lang)} warn={saturn.warn} />
      </div>
    </>
  );
}
