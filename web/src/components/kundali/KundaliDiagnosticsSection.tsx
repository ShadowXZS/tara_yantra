import { getGrahaName, getRashiName, translate } from "../../i18n/i18n";
import type { ChartOutput, GrahaId, Language, RemedyGuardrailClass } from "../../types/contracts";
import { normalizeDeg360 } from "../../utils/clientNormalize";
import { compute_jaimini_report, compute_kp_report, evaluate_all_remedies, evaluate_yogas_and_doshas } from "../../wasm/pkg/jyotish_core";

export interface KundaliDiagnosticsSectionProps {
  readonly chart: ChartOutput;
  readonly language: Language;
  readonly selectedHouseNumber: number;
}

interface YogaItem { readonly kind: string; readonly category: "Yoga" | "Dosha"; readonly status: "Active" | "Cancelled" | "Absent"; readonly involvedGrahas: readonly GrahaId[]; readonly bhangaChecked: boolean; readonly cancellationReasons: readonly string[]; }
interface KpPoint { readonly horaryNumber: number; readonly starLord: GrahaId; readonly subLord: GrahaId; readonly subSubLord: GrahaId; }
interface KpHouseSig { readonly houseNumber: number; readonly gradeA: readonly GrahaId[]; readonly gradeB: readonly GrahaId[]; readonly gradeC: readonly GrahaId[]; readonly gradeD: readonly GrahaId[]; }
interface KpData { readonly cusps: ReadonlyArray<{ readonly houseNumber: number; readonly point: KpPoint }>; readonly significators: readonly KpHouseSig[]; readonly rulingPlanets: { readonly dayLord: GrahaId; readonly moonSubLord: GrahaId; readonly lagnaSubLord: GrahaId; readonly uniqueRulers: readonly GrahaId[] }; }
interface JaiminiData { readonly karakas: ReadonlyArray<{ readonly role: string; readonly graha: GrahaId; readonly signIndex: number; readonly degreeInSign: number }>; readonly karakamshaSignIndex: number; readonly arudhaPadas: ReadonlyArray<{ readonly label: string; readonly signIndex: number; readonly exceptionApplied: boolean }>; }
interface RemedyItem { readonly graha: GrahaId; readonly classification: RemedyGuardrailClass; readonly housesRuled: readonly number[]; readonly allowed: boolean; readonly safeAlternatives: ReadonlyArray<{ readonly pariharaKey: string; readonly labelEn: string; readonly labelKn: string; readonly labelHi: string }>; }
type DiagLifecycle =
  | { readonly status: "IDLE" }
  | { readonly status: "INITIALIZING" }
  | { readonly status: "PROCESSING" }
  | { readonly status: "SUCCESS"; readonly yogas: readonly YogaItem[]; readonly kp: KpData; readonly jaimini: JaiminiData; readonly remedies: readonly RemedyItem[] }
  | { readonly status: "FAILURE"; readonly message: string };

const ABCD_LBL: Readonly<Record<Language, readonly [string, string, string, string]>> = {
  en: ["A", "B", "C", "D"],
  kn: ["ಅ", "ಆ", "ಇ", "ಈ"],
  hi: ["क", "ख", "ग", "घ"],
};
const toTitleCase = (s: string): string => s.replace(/\b[a-z]/g, (ch) => ch.toUpperCase());
const shortList = (gs: readonly GrahaId[], lang: Language): string =>
  gs.length > 0 ? gs.map((g) => translate(`chart.grahaShort.${g}`, lang)).join(", ") : "—";

function loadDiagnostics(chart: ChartOutput, house: number): DiagLifecycle {
  if (chart.grahas.length === 0) return { status: "IDLE" };
  try {
    const ascSign = Math.floor(normalizeDeg360(chart.ascendantDeg) / 30);
    const yRes = evaluate_yogas_and_doshas(chart) as { readonly findings: readonly YogaItem[] };
    const kp = compute_kp_report(chart, null, house) as KpData;
    const jaimini = compute_jaimini_report(chart, false) as JaiminiData;
    const remedies = evaluate_all_remedies(ascSign) as readonly RemedyItem[];
    return { status: "SUCCESS", yogas: yRes.findings, kp, jaimini, remedies };
  } catch (err) {
    const msg = typeof err === "object" && err !== null && "message" in err ? String((err as { message: unknown }).message) : "Diagnostics unavailable.";
    return { status: "FAILURE", message: msg };
  }
}

function YogasBhangaBlock(p: { readonly yogas: readonly YogaItem[]; readonly tobUnknown: boolean; readonly lang: Language }) {
  return (
    <div className="ty-kd-panel" data-block="yogas-bhanga">
      <div className="ty-kd-head">
        <h3 className="ty-kd-title">{translate("kundaliDiag.yogasTitle", p.lang)}</h3>
        {p.tobUnknown ? <span className="ty-kd-pill ty-kd-pill-warn">{translate("kundaliDiag.yogasTobNote", p.lang)}</span> : null}
      </div>
      <div className="ty-kd-grid">
        {p.yogas.map((y, idx) => {
          const stCls = y.status === "Active" ? (y.category === "Yoga" ? "ty-kd-pill ty-kd-pill-ok" : "ty-kd-pill ty-kd-pill-err") : y.status === "Cancelled" ? "ty-kd-pill ty-kd-pill-warn" : "ty-kd-pill";
          const cancelTxt = y.cancellationReasons.length > 0 ? (p.lang === "en" ? y.cancellationReasons.join(" · ") : translate("kundaliDiag.yogasStatus.Cancelled", p.lang)) : translate("kundaliDiag.yogasNoCancel", p.lang);
          return (
            <article key={`${y.kind}-${idx}`} className="ty-kd-card">
              <div className="ty-kd-row" style={{ justifyContent: "space-between" }}>
                <strong>{translate(`kundaliDiag.yogasNames.${y.kind}`, p.lang)}</strong>
                <span className={stCls}>{translate(`kundaliDiag.yogasStatus.${y.status}`, p.lang)}</span>
              </div>
              <span className="ty-kd-sub">{`${translate(`kundaliDiag.yogasCat.${y.category}`, p.lang)} · ${y.involvedGrahas.map((g) => getGrahaName(g, p.lang)).join(", ")}${y.bhangaChecked ? ` · ${translate("kundaliDiag.yogasChecked", p.lang)}` : ""}`}</span>
              <span className="ty-kd-sub">{cancelTxt}</span>
            </article>
          );
        })}
      </div>
    </div>
  );
}

function KpJaiminiStrip(p: { readonly kp: KpData; readonly jaimini: JaiminiData; readonly house: number; readonly tobUnknown: boolean; readonly lang: Language }) {
  const cusp = p.kp.cusps.find((c) => c.houseNumber === p.house)?.point;
  const sig = p.kp.significators.find((s) => s.houseNumber === p.house);
  const ak = p.jaimini.karakas.find((k) => k.role === "AK");
  const al = p.jaimini.arudhaPadas.find((a) => a.label === "AL");
  const ul = p.jaimini.arudhaPadas.find((a) => a.label === "UL");
  const gN = (g: GrahaId): string => getGrahaName(g, p.lang);
  return (
    <div className="ty-kd-panel" data-block="kp-jaimini">
      <div className="ty-kd-head"><h3 className="ty-kd-title">{translate("kundaliDiag.kpTitle", p.lang)}</h3></div>
      <div className="ty-kd-grid">
        {!p.tobUnknown && cusp ? <article className="ty-kd-card"><strong>{translate("kundaliDiag.kpCuspLabel", p.lang, { house: p.house })}</strong><span className="ty-kd-sub">{translate("kundaliDiag.kpSubLabel", p.lang, { num: cusp.horaryNumber, star: gN(cusp.starLord), sub: gN(cusp.subLord), subSub: gN(cusp.subSubLord) })}</span></article> : null}
        {!p.tobUnknown && sig ? <article className="ty-kd-card"><strong>{translate("kundaliDiag.kpAbcdLabel", p.lang)}</strong><span className="ty-kd-sub">{`${ABCD_LBL[p.lang][0]}: ${shortList(sig.gradeA, p.lang)} · ${ABCD_LBL[p.lang][1]}: ${shortList(sig.gradeB, p.lang)} · ${ABCD_LBL[p.lang][2]}: ${shortList(sig.gradeC, p.lang)} · ${ABCD_LBL[p.lang][3]}: ${shortList(sig.gradeD, p.lang)}`}</span></article> : null}
        <article className="ty-kd-card"><strong>{translate("kundaliDiag.kpRulingLabel", p.lang)}</strong><span className="ty-kd-sub">{shortList(p.tobUnknown ? [p.kp.rulingPlanets.dayLord, p.kp.rulingPlanets.moonSubLord] : p.kp.rulingPlanets.uniqueRulers, p.lang)}</span></article>
        {ak ? <article className="ty-kd-card"><strong>{translate("kundaliDiag.jaiminiAk", p.lang)}</strong><span className="ty-kd-sub">{`${gN(ak.graha)} · ${getRashiName(ak.signIndex, p.lang)} ${ak.degreeInSign.toFixed(1)}°`}</span></article> : null}
        <article className="ty-kd-card"><strong>{translate("kundaliDiag.jaiminiKarakamsha", p.lang)}</strong><span className="ty-kd-sub">{getRashiName(p.jaimini.karakamshaSignIndex, p.lang)}</span></article>
        {!p.tobUnknown && al && ul ? <article className="ty-kd-card"><strong>{`${translate("kundaliDiag.jaiminiAl", p.lang)} / ${translate("kundaliDiag.jaiminiUl", p.lang)}`}</strong><span className="ty-kd-sub">{`${getRashiName(al.signIndex, p.lang)}${al.exceptionApplied ? ` (${translate("kundaliDiag.jaiminiException", p.lang)})` : ""} · ${getRashiName(ul.signIndex, p.lang)}${ul.exceptionApplied ? ` (${translate("kundaliDiag.jaiminiException", p.lang)})` : ""}`}</span></article> : <article className="ty-kd-card"><strong>{translate("chartView.tobUnknownBadge", p.lang)}</strong></article>}
      </div>
    </div>
  );
}

function RemedySummaryBlock(p: { readonly remedies: readonly RemedyItem[]; readonly tobUnknown: boolean; readonly lang: Language }) {
  const pickAlt = (a: RemedyItem["safeAlternatives"][number]): string =>
    p.lang === "kn" ? a.labelKn : p.lang === "hi" ? a.labelHi : toTitleCase(a.labelEn);
  return (
    <div className="ty-kd-panel" data-block="functional-remedies">
      <div className="ty-kd-head">
        <h3 className="ty-kd-title">{translate("kundaliDiag.remedyTitle", p.lang)}</h3>
        <span className="ty-kd-pill ty-kd-pill-warn">{translate("kundaliDiag.remedyNoGem", p.lang)}</span>
      </div>
      <p className="ty-kd-sub">{translate("kundaliDiag.remedyGuardNote", p.lang)}</p>
      {p.tobUnknown ? (
        <p className="ty-kd-card ty-kd-pill-warn" role="status">{translate("chartView.tobUnknownBadge", p.lang)}</p>
      ) : (
        <div className="ty-kd-grid">
          {p.remedies.map((r) => (
            <article key={r.graha} className="ty-kd-card" data-remedy-row={r.graha}>
              <div className="ty-kd-row" style={{ justifyContent: "space-between" }}>
                <strong>{getGrahaName(r.graha, p.lang)}</strong>
                <span className={r.allowed ? "ty-kd-pill ty-kd-pill-ok" : "ty-kd-pill ty-kd-pill-err"}>{translate(`kundaliDiag.remedyClasses.${r.classification}`, p.lang)}</span>
              </div>
              <span className="ty-kd-sub">{r.housesRuled.length > 0 ? translate("kundaliDiag.remedyHouses", p.lang, { houses: r.housesRuled.join(", ") }) : translate("kundaliDiag.remedyNodes", p.lang)}</span>
              <span className="ty-kd-sub">{translate(r.allowed ? "kundaliDiag.remedySafe" : "kundaliDiag.remedyNoGem", p.lang)}</span>
              <span className="ty-kd-sub">{r.safeAlternatives.slice(0, 2).map(pickAlt).join(" · ")}</span>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

/** Practitioner diagnostics section: Yogas/Bhanga, KP/Jaimini strip, and Lagna functional remedies (zero inline AI buttons). */
export function KundaliDiagnosticsSection(props: KundaliDiagnosticsSectionProps) {
  const { chart, language: lang } = props;
  const house = Math.min(12, Math.max(1, props.selectedHouseNumber));
  const tobUnknown = chart.input.birthTimeApproximate || chart.badge.birthTimeApproximate;
  const lifecycle = loadDiagnostics(chart, house);
  return (
    <section className="ty-kd-panel ty-numeric" data-kundali-diagnostics="true" data-status={lifecycle.status} aria-label={translate("kundaliDiag.diagAria", lang)}>
      {lifecycle.status === "FAILURE" ? <p className="ty-kd-card ty-kd-pill-err" role="alert">{`${translate("kundaliDiag.diagUnavailable", lang)} ${lifecycle.message}`}</p> : null}
      {lifecycle.status === "IDLE" ? <p className="ty-kd-sub" role="status">{translate("kundaliDiag.diagUnavailable", lang)}</p> : null}
      {lifecycle.status === "SUCCESS" ? (
        <>
          <YogasBhangaBlock yogas={lifecycle.yogas} tobUnknown={tobUnknown} lang={lang} />
          <KpJaiminiStrip kp={lifecycle.kp} jaimini={lifecycle.jaimini} house={house} tobUnknown={tobUnknown} lang={lang} />
          <RemedySummaryBlock remedies={lifecycle.remedies} tobUnknown={tobUnknown} lang={lang} />
        </>
      ) : null}
    </section>
  );
}
