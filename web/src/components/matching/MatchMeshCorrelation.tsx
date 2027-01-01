import { getGrahaName, getRashiName, translate } from "../../i18n/i18n";
import { evaluateSaturnPhase, parashariAspectOffsets, type SaturnPhaseName } from "../../state/consultationStore";
import { computeActiveDashaInfo, getTransitStateAt } from "../../state/timeTravel";
import type { ChartOutput, GrahaId, Language } from "../../types/contracts";
import { circularOrbDeg, normalizeDeg360, relativeHouseOverlay } from "../../utils/clientNormalize";
import { formatDDMMYYYY, getLocalTodayIso } from "../../utils/dateFormat";

export interface MatchMeshCorrelationProps {
  readonly primaryChart: ChartOutput; readonly matchChart: ChartOutput;
  readonly primaryName: string; readonly matchName: string;
  readonly primaryTobUnknown?: boolean; readonly matchTobUnknown?: boolean;
  readonly activeDateIso?: string; readonly language?: Language;
}
export interface MatchOverlayItem { readonly graha: GrahaId; readonly targetHouse: number; }
export interface MatchConjunctionItem { readonly fromGraha: GrahaId; readonly toGraha: GrahaId; readonly orbDeg: number; }
export interface MatchDrishtiItem { readonly fromName: string; readonly toName: string; readonly fromGraha: GrahaId; readonly toGraha: GrahaId; readonly aspectHouse: number; }
export interface MatchMeshReport {
  readonly primaryName: string; readonly matchName: string;
  readonly primaryLagnaKnown: boolean; readonly matchLagnaKnown: boolean;
  readonly primaryToMatchMoonHouse: number | null; readonly matchToPrimaryMoonHouse: number | null;
  readonly primaryToMatchOverlays: readonly MatchOverlayItem[]; readonly matchToPrimaryOverlays: readonly MatchOverlayItem[];
  readonly tightConjunctions: readonly MatchConjunctionItem[]; readonly drishtiLinks: readonly MatchDrishtiItem[];
  readonly primaryMd: GrahaId | null; readonly primaryAd: GrahaId | null;
  readonly matchMd: GrahaId | null; readonly matchAd: GrahaId | null; readonly dashaRipple: boolean;
  readonly saturnSignIndex: number; readonly primarySaturnPhase: SaturnPhaseName; readonly matchSaturnPhase: SaturnPhaseName;
}
interface CauseCard { readonly key: string; readonly badge: string; readonly tone: "ok" | "warn" | "neutral"; readonly cause: string; readonly effect: string; }

const GRAHAS: readonly GrahaId[] = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Rahu", "Ketu"];
const PHASE_KEY: Record<SaturnPhaseName, string> = { SadeSatiRising: "ui.phaseRising", SadeSatiPeak: "ui.phasePeak", SadeSatiSetting: "ui.phaseSetting", AshtamaShani: "ui.phaseAshtama", None: "ui.phaseClear" };
const toGraha = (v: string | undefined): GrahaId | null => (v && GRAHAS.includes(v as GrahaId) ? (v as GrahaId) : null);
const fmtDasha = (md: GrahaId | null, ad: GrahaId | null, lang: Language): string => (md && ad ? `${getGrahaName(md, lang)} / ${getGrahaName(ad, lang)}` : md ? getGrahaName(md, lang) : "—");
const MM_CSS = `.ty-mm{box-sizing:border-box;min-width:0;max-width:100%;background:var(--color-surface-elevated);border:1px solid var(--color-border-standard);border-radius:var(--radius-lg);padding:var(--space-4);display:grid;gap:var(--space-3);box-shadow:var(--shadow-elevation-2);color:var(--color-text-primary);font-family:var(--font-sans)}.ty-mm-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--space-2);border-bottom:1px solid var(--color-border-subtle);padding-bottom:var(--space-2)}.ty-mm-h3{margin:0;font-size:var(--text-h3);font-weight:700;letter-spacing:var(--tracking-tight)}.ty-mm-sub{margin:0;font-size:var(--text-caption);color:var(--color-text-muted);line-height:var(--leading-normal)}.ty-mm-row{display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-2)}.ty-mm-split{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:var(--space-3)}.ty-mm-box{background:var(--color-surface-muted);border:1px solid var(--color-border-subtle);border-radius:var(--radius-md);padding:var(--space-3);display:grid;gap:var(--space-2);align-content:start;min-width:0}.ty-mm-pill{display:inline-flex;align-items:center;padding:2px var(--space-2);border-radius:var(--radius-sm);border:1px solid var(--color-border-standard);background:var(--color-surface-elevated);font-size:var(--text-caption);font-weight:600;max-width:100%;overflow-wrap:anywhere}.ty-mm-ok{border-color:var(--color-success-text);color:var(--color-success-text)}.ty-mm-warn{border-color:var(--color-warning-text);color:var(--color-warning-text)}.ty-mm-ce-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:var(--space-2)}.ty-mm-ce{padding:var(--space-3);border:1px solid var(--color-border-subtle);border-radius:var(--radius-md);background:var(--color-surface-base);display:grid;gap:var(--space-1);align-content:start;min-width:0}`;

function collectConjunctions(pChart: ChartOutput, mChart: ChartOutput): readonly MatchConjunctionItem[] {
  const list: MatchConjunctionItem[] = [];
  for (const pg of pChart.grahas) {
    for (const mg of mChart.grahas) {
      const orb = circularOrbDeg(pg.longitudeDeg, mg.longitudeDeg);
      if (orb <= 5.0) list.push({ fromGraha: pg.graha, toGraha: mg.graha, orbDeg: Number(orb.toFixed(1)) });
    }
  }
  return list.sort((a, b) => a.orbDeg - b.orbDeg);
}
function collectDrishti(fromName: string, toName: string, fromChart: ChartOutput, toChart: ChartOutput): readonly MatchDrishtiItem[] {
  const out: MatchDrishtiItem[] = [];
  for (const fg of fromChart.grahas) {
    const fSign = Math.floor(normalizeDeg360(fg.longitudeDeg) / 30) % 12;
    for (const offset of parashariAspectOffsets(fg.graha)) {
      const targetSign = (fSign + offset - 1) % 12;
      for (const tg of toChart.grahas) {
        if (Math.floor(normalizeDeg360(tg.longitudeDeg) / 30) % 12 === targetSign) out.push({ fromName, toName, fromGraha: fg.graha, toGraha: tg.graha, aspectHouse: offset });
      }
    }
  }
  return out;
}
/** Computes bidirectional House Mesh Co-Relation using reused orb/overlay/Parashari Drishti helpers. */
export function computeMatchMeshReport(p: MatchMeshCorrelationProps): MatchMeshReport {
  const lang: Language = p.language ?? "en"; const dateIso = p.activeDateIso ?? getLocalTodayIso();
  const primaryName = p.primaryName.trim() || translate("matchMesh.primaryFallback", lang);
  const matchName = p.matchName.trim() || translate("matchMesh.matchFallback", lang);
  const pKnown = !p.primaryTobUnknown && !p.primaryChart.input.birthTimeApproximate && !p.primaryChart.badge.birthTimeApproximate;
  const mKnown = !p.matchTobUnknown && !p.matchChart.input.birthTimeApproximate && !p.matchChart.badge.birthTimeApproximate;
  const pLagna = pKnown ? Math.floor(normalizeDeg360(p.primaryChart.ascendantDeg) / 30) % 12 : null;
  const mLagna = mKnown ? Math.floor(normalizeDeg360(p.matchChart.ascendantDeg) / 30) % 12 : null;
  const pMoon = p.primaryChart.grahas.find((g) => g.graha === "Moon"); const mMoon = p.matchChart.grahas.find((g) => g.graha === "Moon");
  const pMoonSign = pMoon ? pMoon.signIndex : 0; const mMoonSign = mMoon ? mMoon.signIndex : 0;
  const pDasha = computeActiveDashaInfo(p.primaryChart.input.birthDateIso, pMoon?.longitudeDeg ?? pMoonSign * 30, dateIso);
  const mDasha = computeActiveDashaInfo(p.matchChart.input.birthDateIso, mMoon?.longitudeDeg ?? mMoonSign * 30, dateIso);
  const [pMd, pAd, mMd, mAd] = [toGraha(pDasha?.md), toGraha(pDasha?.ad), toGraha(mDasha?.md), toGraha(mDasha?.ad)];
  const satIdx = getTransitStateAt("Saturn", dateIso).signIndex;
  return {
    primaryName, matchName, primaryLagnaKnown: pKnown, matchLagnaKnown: mKnown,
    primaryToMatchMoonHouse: mLagna !== null ? relativeHouseOverlay(pMoonSign, mLagna) : null,
    matchToPrimaryMoonHouse: pLagna !== null ? relativeHouseOverlay(mMoonSign, pLagna) : null,
    primaryToMatchOverlays: mLagna !== null ? p.primaryChart.grahas.map((g) => ({ graha: g.graha, targetHouse: relativeHouseOverlay(g.signIndex, mLagna) })) : [],
    matchToPrimaryOverlays: pLagna !== null ? p.matchChart.grahas.map((g) => ({ graha: g.graha, targetHouse: relativeHouseOverlay(g.signIndex, pLagna) })) : [],
    tightConjunctions: collectConjunctions(p.primaryChart, p.matchChart),
    drishtiLinks: [...collectDrishti(primaryName, matchName, p.primaryChart, p.matchChart), ...collectDrishti(matchName, primaryName, p.matchChart, p.primaryChart)],
    primaryMd: pMd, primaryAd: pAd, matchMd: mMd, matchAd: mAd, dashaRipple: Boolean(pMd && mMd && (pMd === mMd || pMd === mAd || mMd === pAd)),
    saturnSignIndex: satIdx, primarySaturnPhase: evaluateSaturnPhase(pMoonSign, satIdx), matchSaturnPhase: evaluateSaturnPhase(mMoonSign, satIdx),
  };
}
function DirectionBox(p: { readonly fromName: string; readonly toName: string; readonly known: boolean; readonly moonHouse: number | null; readonly overlays: readonly MatchOverlayItem[]; readonly md: GrahaId | null; readonly ad: GrahaId | null; readonly saturnPhase: SaturnPhaseName; readonly saturnSignIndex: number; readonly lang: Language }) {
  return (
    <div className="ty-mm-box" data-mesh-direction={`${p.fromName}->${p.toName}`}>
      <div className="ty-mm-head" style={{ borderBottom: 0, paddingBottom: 0 }}>
        <strong>{translate("matchMesh.directionBadge", p.lang, { from: p.fromName, to: p.toName })}</strong>
        <span className={p.saturnPhase !== "None" ? "ty-mm-pill ty-mm-warn" : "ty-mm-pill"}>{translate(PHASE_KEY[p.saturnPhase], p.lang)}</span>
      </div>
      {p.known && p.moonHouse !== null ? (
        <><span className="ty-mm-pill ty-mm-ok ty-numeric">{translate("matchMesh.moonInHouse", p.lang, { from: p.fromName, to: p.toName, house: p.moonHouse })}</span>
          <div className="ty-mm-row ty-numeric">{p.overlays.map((ov) => <span key={`${ov.graha}-${ov.targetHouse}`} className="ty-mm-pill">{`${getGrahaName(ov.graha, p.lang)} → ${translate("mesh.houseChip", p.lang, { house: ov.targetHouse })}`}</span>)}</div></>
      ) : (
        <span className="ty-mm-pill ty-mm-warn" data-mesh-tob-fallback="true">{translate("matchMesh.lagnaUnknownNote", p.lang, { name: p.toName })}</span>
      )}
      <p className="ty-mm-sub ty-numeric">{`${p.fromName} ${translate("mesh.dashaLabel", p.lang)}: ${fmtDasha(p.md, p.ad, p.lang)} · ${translate("mesh.saturnStatusLabel", p.lang, { sign: getRashiName(p.saturnSignIndex, p.lang) })}`}</p>
    </div>
  );
}
function buildCauseItems(r: MatchMeshReport, lang: Language): readonly CauseCard[] {
  const out: CauseCard[] = [];
  if (r.primaryToMatchMoonHouse !== null) out.push({ key: "ov-1", badge: `${r.primaryName} → ${r.matchName}`, tone: "ok", cause: translate("matchMesh.causeOverlay", lang, { from: r.primaryName, to: r.matchName, house: r.primaryToMatchMoonHouse }), effect: translate("matchMesh.effectOverlay", lang, { to: r.matchName, house: r.primaryToMatchMoonHouse }) });
  if (r.matchToPrimaryMoonHouse !== null) out.push({ key: "ov-2", badge: `${r.matchName} → ${r.primaryName}`, tone: "ok", cause: translate("matchMesh.causeOverlay", lang, { from: r.matchName, to: r.primaryName, house: r.matchToPrimaryMoonHouse }), effect: translate("matchMesh.effectOverlay", lang, { to: r.primaryName, house: r.matchToPrimaryMoonHouse }) });
  for (const c of r.tightConjunctions) out.push({ key: `cj-${c.fromGraha}-${c.toGraha}`, badge: translate("mesh.tightOrb", lang), tone: "warn", cause: translate("matchMesh.causeConj", lang, { from: r.primaryName, fromGraha: getGrahaName(c.fromGraha, lang), to: r.matchName, toGraha: getGrahaName(c.toGraha, lang), orb: c.orbDeg.toFixed(1) }), effect: translate("matchMesh.effectConj", lang) });
  for (const [i, d] of r.drishtiLinks.entries()) out.push({ key: `dr-${i}-${d.fromGraha}-${d.toGraha}-${d.aspectHouse}`, badge: `${d.fromName} → ${d.toName}`, tone: "neutral", cause: translate("matchMesh.causeDrishti", lang, { from: d.fromName, fromGraha: getGrahaName(d.fromGraha, lang), to: d.toName, toGraha: getGrahaName(d.toGraha, lang), house: d.aspectHouse }), effect: translate("matchMesh.effectDrishti", lang) });
  out.push({ key: "dasha", badge: translate(r.dashaRipple ? "mesh.dashaRipple" : "mesh.dashaSyncClear", lang), tone: r.dashaRipple ? "ok" : "neutral", cause: translate("matchMesh.causeDasha", lang, { primary: r.primaryName, pDasha: fmtDasha(r.primaryMd, r.primaryAd, lang), match: r.matchName, mDasha: fmtDasha(r.matchMd, r.matchAd, lang) }), effect: translate(r.dashaRipple ? "matchMesh.effectDashaRipple" : "matchMesh.effectDashaDistinct", lang) });
  out.push({ key: "sat-p", badge: r.primaryName, tone: r.primarySaturnPhase !== "None" ? "warn" : "neutral", cause: translate("matchMesh.causeSaturn", lang, { name: r.primaryName, sign: getRashiName(r.saturnSignIndex, lang), phase: translate(PHASE_KEY[r.primarySaturnPhase], lang) }), effect: translate(r.primarySaturnPhase !== "None" ? "matchMesh.effectSaturnActive" : "matchMesh.effectSaturnClear", lang, { name: r.primaryName }) });
  out.push({ key: "sat-m", badge: r.matchName, tone: r.matchSaturnPhase !== "None" ? "warn" : "neutral", cause: translate("matchMesh.causeSaturn", lang, { name: r.matchName, sign: getRashiName(r.saturnSignIndex, lang), phase: translate(PHASE_KEY[r.matchSaturnPhase], lang) }), effect: translate(r.matchSaturnPhase !== "None" ? "matchMesh.effectSaturnActive" : "matchMesh.effectSaturnClear", lang, { name: r.matchName }) });
  return out;
}
/** Bidirectional House Mesh Co-Relation using actual Primary & Match names (zero generic labels). */
export function MatchMeshCorrelation(props: MatchMeshCorrelationProps) {
  const lang: Language = props.language ?? "en"; const dateIso = props.activeDateIso ?? getLocalTodayIso();
  const r = computeMatchMeshReport(props); const items = buildCauseItems(r, lang);
  return (
    <><style>{MM_CSS}</style>
      <section className="ty-mm" lang={lang} role="region" aria-label={translate("matchMesh.title", lang)} data-match-mesh="true">
        <header className="ty-mm-head">
          <div style={{ minWidth: 0 }}><h3 className="ty-mm-h3">{translate("matchMesh.title", lang)}</h3><p className="ty-mm-sub">{translate("matchMesh.desc", lang, { primary: r.primaryName, match: r.matchName })}</p></div>
          <span className="ty-mm-pill ty-numeric">{`${translate("mesh.evalDateLabel", lang)}: ${formatDDMMYYYY(dateIso)}`}</span>
        </header>
        <div className="ty-mm-row ty-numeric">
          <span className={r.tightConjunctions.length > 0 ? "ty-mm-pill ty-mm-warn" : "ty-mm-pill"}>{r.tightConjunctions.length > 0 ? `${translate("mesh.tightOrb", lang)} (${r.tightConjunctions.length})` : translate("matchMesh.noTightOrb", lang)}</span>
          <span className="ty-mm-pill">{r.drishtiLinks.length > 0 ? translate("mesh.drishtiBadge", lang, { count: r.drishtiLinks.length }) : translate("matchMesh.noDrishti", lang)}</span>
        </div>
        <div className="ty-mm-split">
          <DirectionBox fromName={r.primaryName} toName={r.matchName} known={r.matchLagnaKnown} moonHouse={r.primaryToMatchMoonHouse} overlays={r.primaryToMatchOverlays} md={r.primaryMd} ad={r.primaryAd} saturnPhase={r.primarySaturnPhase} saturnSignIndex={r.saturnSignIndex} lang={lang} />
          <DirectionBox fromName={r.matchName} toName={r.primaryName} known={r.primaryLagnaKnown} moonHouse={r.matchToPrimaryMoonHouse} overlays={r.matchToPrimaryOverlays} md={r.matchMd} ad={r.matchAd} saturnPhase={r.matchSaturnPhase} saturnSignIndex={r.saturnSignIndex} lang={lang} />
        </div>
        <div style={{ display: "grid", gap: "var(--space-2)" }} aria-label={translate("mesh.causeEffectTitle", lang)}>
          <strong>{translate("mesh.causeEffectTitle", lang)}</strong>
          <div className="ty-mm-ce-grid">{items.map((it) => <article key={it.key} className="ty-mm-ce" data-mesh-cause={it.key}><div><span className={it.tone === "warn" ? "ty-mm-pill ty-mm-warn" : it.tone === "ok" ? "ty-mm-pill ty-mm-ok" : "ty-mm-pill"}>{it.badge}</span></div><p className="ty-mm-sub ty-numeric"><strong>{`${translate("mesh.causeLabel", lang)}: `}</strong>{it.cause}</p><p className="ty-mm-sub"><strong>{`${translate("mesh.effectLabel", lang)}: `}</strong>{it.effect}</p></article>)}</div>
        </div>
      </section>
    </>
  );
}
