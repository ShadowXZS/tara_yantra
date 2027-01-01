import { useState } from "react";
import { getGrahaName, getRashiName, getRelationLabel, translate } from "../../i18n/i18n";
import type { ClientHouseMeshPair } from "../../state/consultationStore";
import type { GrahaId, Language, MeshGrahaHouse } from "../../types/contracts";
import { formatDDMMYYYY } from "../../utils/dateFormat";
import { HouseholdPriorityBands } from "./HouseholdPriorityBands";

export interface HouseMeshInspectorProps {
  readonly pairs: readonly ClientHouseMeshPair[];
  readonly clientName?: string | undefined;
  readonly selectedMemberId?: string | null | undefined;
  readonly cursorDateIso?: string | undefined;
  readonly showPriorityBands?: boolean | undefined;
  readonly language: Language;
}

const HM_CSS = `.ty-hm{box-sizing:border-box;max-width:100%;overflow-x:hidden;min-width:0;display:grid;gap:var(--space-4);background:var(--color-surface-elevated);border:1px solid var(--color-border-standard);border-radius:var(--radius-lg);padding:var(--space-5);box-shadow:var(--shadow-elevation-2);color:var(--color-text-primary);font-family:var(--font-sans)}.ty-hm-h3{margin:0;font-size:var(--text-h3);font-weight:600}.ty-hm-muted{margin:0;font-size:var(--text-caption);color:var(--color-text-muted);line-height:var(--leading-normal)}.ty-hm-row{display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-2)}.ty-hm-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--space-2)}.ty-hm-btn{padding:0 var(--space-3);border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-base);color:var(--color-text-primary);font-size:var(--text-caption);font-weight:600;cursor:pointer;display:inline-flex;align-items:center;gap:var(--space-2)}.ty-hm-btn:hover{border-color:var(--color-border-accent)}.ty-hm-btn[aria-pressed="true"]{border-color:var(--color-border-accent);color:var(--color-text-accent);background:var(--color-surface-muted)}.ty-hm-split{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:var(--space-4)}.ty-hm-box{background:var(--color-surface-muted);border:1px solid var(--color-border-subtle);border-radius:var(--radius-md);padding:var(--space-4);display:grid;gap:var(--space-3);align-content:start;min-width:0}.ty-hm-pill{display:inline-flex;align-items:center;padding:2px var(--space-2);border-radius:var(--radius-sm);border:1px solid var(--color-border-standard);background:var(--color-surface-elevated);font-size:var(--text-caption);font-weight:600}.ty-hm-ok{border-color:var(--color-success-text);color:var(--color-success-text)}.ty-hm-warn{border-color:var(--color-warning-text);color:var(--color-warning-text)}`;
const PHASE_KEY: Record<string, string> = { SadeSatiRising: "ui.phaseRising", SadeSatiPeak: "ui.phasePeak", SadeSatiSetting: "ui.phaseSetting", AshtamaShani: "ui.phaseAshtama" };
const fmtDasha = (md: GrahaId | null, ad: GrahaId | null, lang: Language): string => md && ad ? `${getGrahaName(md, lang)} / ${getGrahaName(ad, lang)}` : md ? getGrahaName(md, lang) : "—";
const phaseLabel = (phase: string | undefined, lang: Language): string => phase ? translate(PHASE_KEY[phase] ?? "ui.phaseClear", lang) : translate("ui.phaseClear", lang);
const memberTitle = (pair: ClientHouseMeshPair, lang: Language): string => {
  const role = getRelationLabel(pair.relation, lang);
  const name = pair.memberName.trim();
  return name ? `${name} (${role})` : role;
};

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
        <span className="ty-hm-pill ty-hm-warn">{translate(p.tobUnknown ? "mesh.tobUnknownBadge" : "chartView.pending", p.lang)}</span>
        <p className="ty-hm-muted">{`${getRashiName(p.fallbackMoonSign, p.lang)} · ${p.unknownMsg}`}</p>
        <p className="ty-hm-muted">{`${translate("mesh.dashaLabel", p.lang)}: ${fmtDasha(p.dashaMd, p.dashaAd, p.lang)}`}</p>
      </>}
      <p className="ty-hm-muted">{`${translate("mesh.saturnStatusLabel", p.lang, { sign: getRashiName(p.saturnSignIndex, p.lang) })}: ${phaseLabel(p.saturnPhase, p.lang)}`}</p>
    </div>
  );
}

function MemberSelector(p: { readonly pairs: readonly ClientHouseMeshPair[]; readonly activeId: string | undefined; readonly lang: Language; readonly onSelect: (id: string) => void }) {
  return (
    <div className="ty-hm-row" role="group" aria-label={translate("mesh.title", p.lang)}>
      {p.pairs.map((pair) => {
        const c2mTag = pair.clientToMemberMoonHouse !== null ? translate("mesh.houseChip", p.lang, { house: pair.clientToMemberMoonHouse }) : translate(pair.memberTobUnknown ? "mesh.rashiFallback" : "chartView.pending", p.lang);
        const m2cTag = pair.memberToClientMoonHouse !== null ? translate("mesh.houseChip", p.lang, { house: pair.memberToClientMoonHouse }) : translate(pair.clientLagnaKnown ? "chartView.pending" : "mesh.rashiFallback", p.lang);
        return (
          <button key={pair.memberId} type="button" className="ty-touch-target ty-hm-btn ty-numeric" aria-pressed={p.activeId === pair.memberId} onClick={() => p.onSelect(pair.memberId)}>
            <span>{memberTitle(pair, p.lang)}</span>
            <span className="ty-hm-pill">{`${c2mTag} / ${m2cTag}`}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Directional House Mesh Co-Relation using exact family role labels and actual names. */
export function HouseMeshInspector(props: HouseMeshInspectorProps) {
  const { language: lang, pairs } = props;
  const [selected, setSelected] = useState<string | null>(props.selectedMemberId ?? null);
  const active = pairs.find((p) => p.memberId === (selected ?? props.selectedMemberId)) ?? pairs[0] ?? null;
  const clientLabel = props.clientName?.trim() || translate("mesh.activeClient", lang);
  const activeMemberLabel = active ? memberTitle(active, lang) : "";
  const showBands = props.showPriorityBands ?? true;

  return (
    <><style>{HM_CSS}</style><section className="ty-hm" lang={lang} aria-label={translate("mesh.title", lang)}>
      <div className="ty-hm-head">
        <div><h3 className="ty-hm-h3">{translate("mesh.title", lang)}</h3><p className="ty-hm-muted">{translate("mesh.desc", lang)}</p></div>
        {props.cursorDateIso ? <span className="ty-hm-pill ty-numeric">{`${translate("mesh.evalDateLabel", lang)}: ${formatDDMMYYYY(props.cursorDateIso)}`}</span> : null}
      </div>
      {pairs.length === 0 ? <p className="ty-hm-muted">{translate("mesh.empty", lang)}</p> : <>
        <MemberSelector pairs={pairs} activeId={active?.memberId} lang={lang} onSelect={setSelected} />
        {active ? <>
          <div className="ty-hm-row ty-numeric">
            <span className={active.isTightConjunction ? "ty-hm-pill ty-hm-warn" : "ty-hm-pill"}>{`${active.isTightConjunction ? `${translate("mesh.tightOrb", lang)} · ` : ""}${translate("mesh.orbBadge", lang, { orb: active.minOrbDeg.toFixed(1) })}`}</span>
            <span className="ty-hm-pill">{translate("mesh.drishtiBadge", lang, { count: active.drishtiCount })}</span>
            {active.relation === "Husband" ? <span className="ty-hm-pill ty-hm-ok">{`${translate("mesh.kalatraBadge", lang)}${active.husbandHouse7Lord ? ` · ${getGrahaName(active.husbandHouse7Lord, lang)}` : ""}`}</span> : null}
            {active.relation === "Brother" ? <span className="ty-hm-pill ty-hm-ok">{translate("mesh.bhratruBadge", lang)}</span> : null}
            <span className={active.activeDashaRipple ? "ty-hm-pill ty-hm-ok" : "ty-hm-pill"}>{`${translate("mesh.dashaSyncClear", lang)}: ${fmtDasha(active.clientActiveMd, active.clientActiveAd, lang)} ↔ ${fmtDasha(active.memberActiveMd, active.memberActiveAd, lang)}`}</span>
          </div>
          <div className="ty-hm-split">
            <DirectionCard heading={translate("mesh.clientToMember", lang, { from: clientLabel, to: activeMemberLabel })} known={active.memberLagnaKnown} tobUnknown={active.memberTobUnknown} moonHouse={active.clientToMemberMoonHouse} fallbackMoonSign={active.clientMoonSignIndex} overlays={active.clientToMemberOverlays} unknownMsg={translate("mesh.memberLagnaUnknown", lang, { name: activeMemberLabel })} dashaMd={active.clientActiveMd} dashaAd={active.clientActiveAd} saturnPhase={active.clientSaturnPhase} saturnSignIndex={active.saturnSignIndex} lang={lang} />
            <DirectionCard heading={translate("mesh.memberToClient", lang, { from: activeMemberLabel, to: clientLabel })} known={active.clientLagnaKnown} tobUnknown={!active.clientLagnaKnown} moonHouse={active.memberToClientMoonHouse} fallbackMoonSign={active.memberMoonSignIndex} overlays={active.memberToClientOverlays} unknownMsg={translate("mesh.clientLagnaUnknown", lang, { name: clientLabel })} dashaMd={active.memberActiveMd} dashaAd={active.memberActiveAd} saturnPhase={active.memberSaturnPhase} saturnSignIndex={active.saturnSignIndex} lang={lang} />
          </div>
          {showBands ? <HouseholdPriorityBands pairs={[active]} clientName={clientLabel} language={lang} /> : null}
        </> : null}
      </>}
    </section></>
  );
}
