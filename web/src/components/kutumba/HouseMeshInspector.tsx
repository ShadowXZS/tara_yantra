import { useState } from "react";
import { getGrahaName, getRashiName, getRelationLabel, translate } from "../../i18n/i18n";
import type { ClientHouseMeshPair } from "../../state/consultationStore";
import type { CauseEffectEntry, Language, MeshGrahaHouse } from "../../types/contracts";

export interface HouseMeshInspectorProps {
  readonly pairs: readonly ClientHouseMeshPair[];
  readonly selectedMemberId?: string | null | undefined;
  readonly language: Language;
}

const HM_CSS = `.ty-hm{display:grid;gap:var(--space-4);background:var(--color-surface-elevated);border:1px solid var(--color-border-standard);border-radius:var(--radius-lg);padding:var(--space-5);box-shadow:var(--shadow-elevation-2);color:var(--color-text-primary);font-family:var(--font-sans)}.ty-hm-h3{margin:0;font-size:var(--text-h3);font-weight:600}.ty-hm-muted{margin:0;font-size:var(--text-caption);color:var(--color-text-muted);line-height:var(--leading-normal)}.ty-hm-row{display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-2)}.ty-hm-btn{padding:0 var(--space-3);border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-base);color:var(--color-text-primary);font-size:var(--text-caption);font-weight:600;cursor:pointer;display:inline-flex;align-items:center;gap:var(--space-2)}.ty-hm-btn:hover{border-color:var(--color-border-accent)}.ty-hm-btn[aria-pressed="true"]{border-color:var(--color-border-accent);color:var(--color-text-accent);background:var(--color-surface-muted)}.ty-hm-split{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:var(--space-3)}.ty-hm-box{background:var(--color-surface-muted);border:1px solid var(--color-border-subtle);border-radius:var(--radius-md);padding:var(--space-4);display:grid;gap:var(--space-2)}.ty-hm-pill{display:inline-flex;align-items:center;padding:2px var(--space-2);border-radius:var(--radius-sm);border:1px solid var(--color-border-standard);background:var(--color-surface-elevated);font-size:var(--text-caption);font-weight:600}.ty-hm-ok{border-color:var(--color-success-text);color:var(--color-success-text)}.ty-hm-warn{border-color:var(--color-warning-text);color:var(--color-warning-text)}.ty-hm-ce{display:grid;gap:var(--space-2)}.ty-hm-ce-row{padding:var(--space-3);border:1px solid var(--color-border-subtle);border-radius:var(--radius-md);background:var(--color-surface-base);display:grid;gap:var(--space-1)}`;
const PHASE_KEY: Record<string, string> = {
  SadeSatiRising: "ui.phaseRising", SadeSatiPeak: "ui.phasePeak",
  SadeSatiSetting: "ui.phaseSetting", AshtamaShani: "ui.phaseAshtama",
};

function localizedCause(ce: CauseEffectEntry, pair: ClientHouseMeshPair, lang: Language): { readonly cause: string; readonly effect: string } {
  const rel = getRelationLabel(pair.relation, lang);
  if (ce.causeKind === "houseOverlay" && ce.targetHouse !== undefined) {
    return ce.direction === "ClientToMember"
      ? { cause: translate("mesh.causeHouseC2M", lang, { relation: rel, house: ce.targetHouse }), effect: translate("mesh.ceHouseC2M", lang, { relation: rel, house: ce.targetHouse }) }
      : { cause: translate("mesh.causeHouseM2C", lang, { relation: rel, house: ce.targetHouse }), effect: translate("mesh.ceHouseM2C", lang, { relation: rel, house: ce.targetHouse }) };
  }
  if (ce.causeKind === "conjunction") return { cause: translate("mesh.causeConj", lang, { orb: pair.minOrbDeg.toFixed(1) }), effect: translate("mesh.ceConj", lang) };
  if (ce.causeKind === "drishti") return { cause: translate("mesh.causeDrishti", lang, { count: pair.drishtiCount }), effect: translate("mesh.ceDrishti", lang) };
  if (ce.causeKind === "dashaRipple") return { cause: translate("mesh.causeDasha", lang), effect: translate("mesh.ceDasha", lang) };
  const phaseKey = ce.direction === "ClientToMember" ? pair.clientSaturnPhase : pair.memberSaturnPhase;
  const phaseLbl = phaseKey ? translate(PHASE_KEY[phaseKey] ?? "ui.phaseClear", lang) : translate("ui.phaseClear", lang);
  return ce.direction === "ClientToMember"
    ? { cause: translate("mesh.causeSatClient", lang, { phase: phaseLbl }), effect: translate("mesh.ceSatClient", lang) }
    : { cause: translate("mesh.causeSatMember", lang, { relation: rel, phase: phaseLbl }), effect: translate("mesh.ceSatMember", lang, { relation: rel }) };
}

function OverlayChips(p: { readonly overlays: readonly MeshGrahaHouse[]; readonly lang: Language }) {
  return (
    <div className="ty-hm-row ty-numeric">
      {p.overlays.slice(0, 6).map((ov) => (
        <span key={`${ov.graha}-${ov.targetHouse}`} className="ty-hm-pill">
          {`${getGrahaName(ov.graha, p.lang)} → ${translate("mesh.houseChip", p.lang, { house: ov.targetHouse })}`}
        </span>
      ))}
    </div>
  );
}

function DirectionCard(p: {
  readonly heading: string; readonly known: boolean; readonly tobUnknown: boolean; readonly moonHouse: number | null;
  readonly fallbackMoonSign: number; readonly overlays: readonly MeshGrahaHouse[];
  readonly unknownMsg: string; readonly saturnPhase?: string | undefined; readonly lang: Language;
}) {
  return (
    <div className="ty-hm-box">
      <strong>{p.heading}</strong>
      {p.known && p.moonHouse !== null ? <>
        <span className="ty-hm-pill ty-hm-ok ty-numeric">{translate("mesh.moonHouse", p.lang, { house: p.moonHouse })}</span>
        <span className="ty-hm-muted">{translate("mesh.keyOverlays", p.lang)}</span>
        <OverlayChips overlays={p.overlays} lang={p.lang} />
      </> : <>
        <span className="ty-hm-pill ty-hm-warn">{translate(p.tobUnknown ? "mesh.rashiFallback" : "chartView.pending", p.lang)}</span>
        <p className="ty-hm-muted">{`${getRashiName(p.fallbackMoonSign, p.lang)} · ${p.unknownMsg}`}</p>
      </>}
      {p.saturnPhase ? <span className="ty-hm-pill ty-hm-warn">{translate(PHASE_KEY[p.saturnPhase] ?? "ui.phaseClear", p.lang)}</span> : null}
    </div>
  );
}

function CauseEffectList(p: { readonly active: ClientHouseMeshPair; readonly lang: Language }) {
  return (
    <div className="ty-hm-ce" aria-label={translate("mesh.causeEffectTitle", p.lang)}>
      <strong>{translate("mesh.causeEffectTitle", p.lang)}</strong>
      {p.active.causeEffects.length === 0 ? <p className="ty-hm-muted">{translate("mesh.noCauses", p.lang)}</p> : p.active.causeEffects.map((ce, idx) => {
        const txt = localizedCause(ce, p.active, p.lang);
        return (
          <div key={`${ce.direction}-${ce.causeKind}-${idx}`} className="ty-hm-ce-row">
            <div className="ty-hm-row">
              <span className="ty-hm-pill">{translate(ce.direction === "ClientToMember" ? "mesh.clientToMember" : "mesh.memberToClient", p.lang)}</span>
              {ce.targetHouse !== undefined ? <span className="ty-hm-pill ty-numeric">{translate("mesh.houseChip", p.lang, { house: ce.targetHouse })}</span> : null}
            </div>
            <p className="ty-hm-muted"><strong>{`${translate("mesh.causeLabel", p.lang)}: `}</strong>{txt.cause}</p>
            <p className="ty-hm-muted"><strong>{`${translate("mesh.effectLabel", p.lang)}: `}</strong>{txt.effect}</p>
          </div>
        );
      })}
    </div>
  );
}

export function HouseMeshInspector(props: HouseMeshInspectorProps) {
  const { language: lang, pairs } = props;
  const [selected, setSelected] = useState<string | null>(props.selectedMemberId ?? null);
  const active = pairs.find((p) => p.memberId === (selected ?? props.selectedMemberId)) ?? pairs[0] ?? null;

  return (
    <><style>{HM_CSS}</style><section className="ty-hm" lang={lang} aria-label={translate("mesh.title", lang)}>
      <div><h3 className="ty-hm-h3">{translate("mesh.title", lang)}</h3><p className="ty-hm-muted">{translate("mesh.desc", lang)}</p></div>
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
            {active.activeDashaRipple ? <span className="ty-hm-pill ty-hm-ok">{translate("mesh.dashaRipple", lang)}</span> : null}
          </div>
          <div className="ty-hm-split">
            <DirectionCard heading={translate("mesh.clientToMember", lang)} known={active.memberLagnaKnown} tobUnknown={active.memberTobUnknown} moonHouse={active.clientToMemberMoonHouse} fallbackMoonSign={active.clientMoonSignIndex} overlays={active.clientToMemberOverlays} unknownMsg={translate("mesh.memberLagnaUnknown", lang)} saturnPhase={active.clientSaturnPhase} lang={lang} />
            <DirectionCard heading={translate("mesh.memberToClient", lang)} known={active.clientLagnaKnown} tobUnknown={!active.clientLagnaKnown} moonHouse={active.memberToClientMoonHouse} fallbackMoonSign={active.memberMoonSignIndex} overlays={active.memberToClientOverlays} unknownMsg={translate("mesh.clientLagnaUnknown", lang)} saturnPhase={active.memberSaturnPhase} lang={lang} />
          </div>
          <CauseEffectList active={active} lang={lang} />
        </> : null}
      </>}
    </section></>
  );
}
