import { useState } from "react";
import { getGrahaName, getRashiName, getRelationLabel, translate } from "../../i18n/i18n";
import type { ClientHouseMeshPair } from "../../state/consultationStore";
import type { GrahaId, Language, MeshGrahaHouse } from "../../types/contracts";
import { formatDDMMYYYY } from "../../utils/dateFormat";

export interface HouseMeshInspectorProps {
  readonly pairs: readonly ClientHouseMeshPair[];
  readonly selectedMemberId?: string | null | undefined;
  readonly cursorDateIso?: string | undefined;
  readonly language: Language;
}

const HM_CSS = `.ty-hm{box-sizing:border-box;max-width:100%;overflow-x:hidden;min-width:0;display:grid;gap:var(--space-4);background:var(--color-surface-elevated);border:1px solid var(--color-border-standard);border-radius:var(--radius-lg);padding:var(--space-5);box-shadow:var(--shadow-elevation-2);color:var(--color-text-primary);font-family:var(--font-sans)}.ty-hm-h3{margin:0;font-size:var(--text-h3);font-weight:600}.ty-hm-muted{margin:0;font-size:var(--text-caption);color:var(--color-text-muted);line-height:var(--leading-normal)}.ty-hm-row{display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-2)}.ty-hm-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--space-2)}.ty-hm-btn{padding:0 var(--space-3);border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-base);color:var(--color-text-primary);font-size:var(--text-caption);font-weight:600;cursor:pointer;display:inline-flex;align-items:center;gap:var(--space-2)}.ty-hm-btn:hover{border-color:var(--color-border-accent)}.ty-hm-btn[aria-pressed="true"]{border-color:var(--color-border-accent);color:var(--color-text-accent);background:var(--color-surface-muted)}.ty-hm-split{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:var(--space-4)}.ty-hm-box{background:var(--color-surface-muted);border:1px solid var(--color-border-subtle);border-radius:var(--radius-md);padding:var(--space-4);display:grid;gap:var(--space-3);align-content:start;min-width:0}.ty-hm-pill{display:inline-flex;align-items:center;padding:2px var(--space-2);border-radius:var(--radius-sm);border:1px solid var(--color-border-standard);background:var(--color-surface-elevated);font-size:var(--text-caption);font-weight:600}.ty-hm-ok{border-color:var(--color-success-text);color:var(--color-success-text)}.ty-hm-warn{border-color:var(--color-warning-text);color:var(--color-warning-text)}.ty-hm-ce-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:var(--space-3)}.ty-hm-ce-card{padding:var(--space-4);border:1px solid var(--color-border-subtle);border-radius:var(--radius-md);background:var(--color-surface-base);display:grid;gap:var(--space-2);align-content:start;min-width:0}`;
const PHASE_KEY: Record<string, string> = { SadeSatiRising: "ui.phaseRising", SadeSatiPeak: "ui.phasePeak", SadeSatiSetting: "ui.phaseSetting", AshtamaShani: "ui.phaseAshtama" };
const fmtDasha = (md: GrahaId | null, ad: GrahaId | null, lang: Language): string => md && ad ? `${getGrahaName(md, lang)} / ${getGrahaName(ad, lang)}` : md ? getGrahaName(md, lang) : "—";
const phaseLabel = (phase: string | undefined, lang: Language): string => phase ? translate(PHASE_KEY[phase] ?? "ui.phaseClear", lang) : translate("ui.phaseClear", lang);

function OverlayChips(p: { readonly overlays: readonly MeshGrahaHouse[]; readonly lang: Language }) {
  return (
    <div className="ty-hm-row ty-numeric">
      {p.overlays.map((ov) => (
        <span key={`${ov.graha}-${ov.targetHouse}`} className="ty-hm-pill">
          {`${getGrahaName(ov.graha, p.lang)} → ${translate("mesh.houseChip", p.lang, { house: ov.targetHouse })}`}
        </span>
      ))}
    </div>
  );
}

function DirectionCard(p: {
  readonly heading: string; readonly known: boolean; readonly tobUnknown: boolean; readonly moonHouse: number | null;
  readonly fallbackMoonSign: number; readonly overlays: readonly MeshGrahaHouse[]; readonly unknownMsg: string;
  readonly dashaMd: GrahaId | null; readonly dashaAd: GrahaId | null;
  readonly saturnPhase?: string | undefined; readonly saturnSignIndex: number; readonly lang: Language;
}) {
  return (
    <div className="ty-hm-box">
      <div className="ty-hm-head">
        <strong>{p.heading}</strong>
        <span className={p.saturnPhase ? "ty-hm-pill ty-hm-warn" : "ty-hm-pill"}>{phaseLabel(p.saturnPhase, p.lang)}</span>
      </div>
      {p.known && p.moonHouse !== null ? <>
        <div className="ty-hm-row">
          <span className="ty-hm-pill ty-hm-ok ty-numeric">{translate("mesh.moonHouse", p.lang, { house: p.moonHouse })}</span>
          <span className="ty-hm-muted">{`${translate("mesh.dashaLabel", p.lang)}: ${fmtDasha(p.dashaMd, p.dashaAd, p.lang)}`}</span>
        </div>
        <span className="ty-hm-muted">{translate("mesh.keyOverlays", p.lang)}</span>
        <OverlayChips overlays={p.overlays} lang={p.lang} />
      </> : <>
        <span className="ty-hm-pill ty-hm-warn">{translate(p.tobUnknown ? "mesh.rashiFallback" : "chartView.pending", p.lang)}</span>
        <p className="ty-hm-muted">{`${getRashiName(p.fallbackMoonSign, p.lang)} · ${p.unknownMsg}`}</p>
        <p className="ty-hm-muted">{`${translate("mesh.dashaLabel", p.lang)}: ${fmtDasha(p.dashaMd, p.dashaAd, p.lang)}`}</p>
      </>}
      <p className="ty-hm-muted">{`${translate("mesh.saturnStatusLabel", p.lang, { sign: getRashiName(p.saturnSignIndex, p.lang) })}: ${phaseLabel(p.saturnPhase, p.lang)}`}</p>
    </div>
  );
}

interface CauseCardItem { readonly key: string; readonly badge: string; readonly tone?: "ok" | "warn"; readonly cause: string; readonly effect: string; }

function buildCauseCards(a: ClientHouseMeshPair, lang: Language): readonly CauseCardItem[] {
  const rel = getRelationLabel(a.relation, lang); const out: CauseCardItem[] = [];
  if (a.relation === "Husband") { const h7 = a.clientLagnaKnown && a.husbandHouse7Lord ? getGrahaName(a.husbandHouse7Lord, lang) : null; out.push(h7 ? { key: "kalatra", badge: translate("mesh.kalatraBadge", lang), tone: "ok", cause: translate("mesh.causeKalatra", lang, { relation: rel, lord: h7, karaka: getGrahaName("Jupiter", lang) }), effect: translate("mesh.ceKalatra", lang, { relation: rel, lord: h7, karaka: getGrahaName("Jupiter", lang) }) } : { key: "kalatra", badge: translate("mesh.kalatraBadge", lang), tone: "warn", cause: translate("mesh.causeKalatraFallback", lang, { relation: rel, karaka: getGrahaName("Jupiter", lang) }), effect: translate("mesh.ceKalatraFallback", lang, { relation: rel, karaka: getGrahaName("Jupiter", lang) }) }); }
  if (a.relation === "Brother") out.push({ key: "bhratru", badge: translate("mesh.bhratruBadge", lang), tone: "ok", cause: translate("mesh.causeBhratru", lang, { relation: rel, mars: getGrahaName("Mars", lang), mercury: getGrahaName("Mercury", lang) }), effect: translate("mesh.ceBhratru", lang, { relation: rel, mars: getGrahaName("Mars", lang), mercury: getGrahaName("Mercury", lang) }) });
  if (a.clientToMemberMoonHouse !== null) out.push({ key: "ov-c2m", badge: translate("mesh.clientToMember", lang), tone: "ok", cause: translate("mesh.causeHouseC2M", lang, { relation: rel, house: a.clientToMemberMoonHouse }), effect: translate("mesh.ceHouseC2M", lang, { relation: rel, house: a.clientToMemberMoonHouse }) });
  if (a.memberToClientMoonHouse !== null) out.push({ key: "ov-m2c", badge: translate("mesh.memberToClient", lang), tone: "ok", cause: translate("mesh.causeHouseM2C", lang, { relation: rel, house: a.memberToClientMoonHouse }), effect: translate("mesh.ceHouseM2C", lang, { relation: rel, house: a.memberToClientMoonHouse }) });
  for (const c of a.tightConjunctions) out.push({ key: `cj-${c.fromGraha}-${c.toGraha}`, badge: translate("mesh.tightOrb", lang), tone: "warn", cause: translate("mesh.causeConjPair", lang, { from: getGrahaName(c.fromGraha, lang), to: getGrahaName(c.toGraha, lang), relation: rel, orb: c.orbDeg.toFixed(1) }), effect: translate("mesh.ceConj", lang) });
  for (const [i, d] of a.drishtiLinks.entries()) out.push({ key: `dr-${i}-${d.fromGraha}-${d.toGraha}-${d.aspectHouse}`, badge: translate(d.direction === "A->B" ? "mesh.clientToMember" : "mesh.memberToClient", lang), cause: translate("mesh.causeDrishtiPair", lang, { from: getGrahaName(d.fromGraha, lang), to: getGrahaName(d.toGraha, lang), house: d.aspectHouse }), effect: translate("mesh.ceDrishtiPair", lang, { from: getGrahaName(d.fromGraha, lang), to: getGrahaName(d.toGraha, lang), house: d.aspectHouse }) });
  out.push({ key: "dasha", badge: translate(a.activeDashaRipple ? "mesh.dashaRipple" : "mesh.dashaSyncClear", lang), ...(a.activeDashaRipple ? { tone: "ok" as const } : {}), cause: translate("mesh.causeDashaPair", lang, { cDasha: fmtDasha(a.clientActiveMd, a.clientActiveAd, lang), mDasha: fmtDasha(a.memberActiveMd, a.memberActiveAd, lang), relation: rel }), effect: translate("mesh.ceDasha", lang) });
  out.push({ key: "sat-c", badge: translate("mesh.clientToMember", lang), ...(a.clientSaturnPhase ? { tone: "warn" as const } : {}), cause: translate("mesh.causeSatClient", lang, { phase: phaseLabel(a.clientSaturnPhase, lang) }), effect: translate(a.clientSaturnPhase ? "mesh.ceSatClient" : "mesh.ceSatClear", lang) });
  out.push({ key: "sat-m", badge: translate("mesh.memberToClient", lang), ...(a.memberSaturnPhase ? { tone: "warn" as const } : {}), cause: translate("mesh.causeSatMember", lang, { relation: rel, phase: phaseLabel(a.memberSaturnPhase, lang) }), effect: translate(a.memberSaturnPhase ? "mesh.ceSatMember" : "mesh.ceSatClear", lang, { relation: rel }) });
  return out;
}

function CauseEffectList(p: { readonly active: ClientHouseMeshPair; readonly lang: Language }) {
  const cards = buildCauseCards(p.active, p.lang);
  return (
    <div style={{ display: "grid", gap: "var(--space-3)" }} aria-label={translate("mesh.causeEffectTitle", p.lang)}>
      <strong>{translate("mesh.causeEffectTitle", p.lang)}</strong>
      <div className="ty-hm-ce-grid">
        {cards.map((it) => (
          <div key={it.key} className="ty-hm-ce-card">
            <div><span className={it.tone === "warn" ? "ty-hm-pill ty-hm-warn" : it.tone === "ok" ? "ty-hm-pill ty-hm-ok" : "ty-hm-pill"}>{it.badge}</span></div>
            <p className="ty-hm-muted ty-numeric"><strong>{`${translate("mesh.causeLabel", p.lang)}: `}</strong>{it.cause}</p>
            <p className="ty-hm-muted"><strong>{`${translate("mesh.effectLabel", p.lang)}: `}</strong>{it.effect}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

export function HouseMeshInspector(props: HouseMeshInspectorProps) {
  const { language: lang, pairs } = props;
  const [selected, setSelected] = useState<string | null>(props.selectedMemberId ?? null);
  const active = pairs.find((p) => p.memberId === (selected ?? props.selectedMemberId)) ?? pairs[0] ?? null;

  return (
    <><style>{HM_CSS}</style><section className="ty-hm" lang={lang} aria-label={translate("mesh.title", lang)}>
      <div className="ty-hm-head">
        <div><h3 className="ty-hm-h3">{translate("mesh.title", lang)}</h3><p className="ty-hm-muted">{translate("mesh.desc", lang)}</p></div>
        {props.cursorDateIso ? <span className="ty-hm-pill ty-numeric">{`${translate("mesh.evalDateLabel", lang)}: ${formatDDMMYYYY(props.cursorDateIso)}`}</span> : null}
      </div>
      {pairs.length === 0 ? <p className="ty-hm-muted">{translate("mesh.empty", lang)}</p> : <>
        <div className="ty-hm-row" role="group" aria-label={translate("mesh.title", lang)}>
          {pairs.map((p) => {
            const c2mTag = p.clientToMemberMoonHouse !== null ? translate("mesh.houseChip", lang, { house: p.clientToMemberMoonHouse }) : translate(p.memberTobUnknown ? "mesh.rashiFallback" : "chartView.pending", lang);
            const m2cTag = p.memberToClientMoonHouse !== null ? translate("mesh.houseChip", lang, { house: p.memberToClientMoonHouse }) : translate(p.clientLagnaKnown ? "chartView.pending" : "mesh.rashiFallback", lang);
            return (<button key={p.memberId} type="button" className="ty-touch-target ty-hm-btn ty-numeric" aria-pressed={active?.memberId === p.memberId} onClick={() => setSelected(p.memberId)}><span>{`${p.memberName} (${getRelationLabel(p.relation, lang)})`}</span><span className="ty-hm-pill">{`${c2mTag} / ${m2cTag}`}</span></button>);
          })}
        </div>
        {active ? <>
          <div className="ty-hm-row ty-numeric">
            <span className={active.isTightConjunction ? "ty-hm-pill ty-hm-warn" : "ty-hm-pill"}>{`${active.isTightConjunction ? `${translate("mesh.tightOrb", lang)} · ` : ""}${translate("mesh.orbBadge", lang, { orb: active.minOrbDeg.toFixed(1) })}`}</span>
            <span className="ty-hm-pill">{translate("mesh.drishtiBadge", lang, { count: active.drishtiCount })}</span>
            <span className={active.activeDashaRipple ? "ty-hm-pill ty-hm-ok" : "ty-hm-pill"}>{`${translate("mesh.dashaSyncClear", lang)}: ${fmtDasha(active.clientActiveMd, active.clientActiveAd, lang)} ↔ ${fmtDasha(active.memberActiveMd, active.memberActiveAd, lang)}`}</span>
            <span className="ty-hm-pill">{translate("mesh.saturnStatusLabel", lang, { sign: getRashiName(active.saturnSignIndex, lang) })}</span>
          </div>
          <div className="ty-hm-split">
            <DirectionCard heading={translate("mesh.clientToMember", lang)} known={active.memberLagnaKnown} tobUnknown={active.memberTobUnknown} moonHouse={active.clientToMemberMoonHouse} fallbackMoonSign={active.clientMoonSignIndex} overlays={active.clientToMemberOverlays} unknownMsg={translate("mesh.memberLagnaUnknown", lang)} dashaMd={active.clientActiveMd} dashaAd={active.clientActiveAd} saturnPhase={active.clientSaturnPhase} saturnSignIndex={active.saturnSignIndex} lang={lang} />
            <DirectionCard heading={translate("mesh.memberToClient", lang)} known={active.clientLagnaKnown} tobUnknown={!active.clientLagnaKnown} moonHouse={active.memberToClientMoonHouse} fallbackMoonSign={active.memberMoonSignIndex} overlays={active.memberToClientOverlays} unknownMsg={translate("mesh.clientLagnaUnknown", lang)} dashaMd={active.memberActiveMd} dashaAd={active.memberActiveAd} saturnPhase={active.memberSaturnPhase} saturnSignIndex={active.saturnSignIndex} lang={lang} />
          </div>
          <CauseEffectList active={active} lang={lang} />
        </> : null}
      </>}
    </section></>
  );
}
