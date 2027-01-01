import { getGrahaName, getRelationLabel, translate } from "../../i18n/i18n";
import type { ClientHouseMeshPair } from "../../state/consultationStore";
import type { GrahaId, Language } from "../../types/contracts";

export interface HouseholdPriorityBandsProps {
  readonly pairs: readonly ClientHouseMeshPair[];
  readonly clientName?: string | undefined;
  readonly language: Language;
}

interface OrbRow { readonly key: string; readonly fromLabel: string; readonly toLabel: string; readonly fromGraha: GrahaId; readonly toGraha: GrahaId; readonly orbDeg: number; }
interface DrishtiGroup { readonly key: string; readonly fromLabel: string; readonly toLabel: string; readonly fromGraha: GrahaId; readonly targets: readonly string[]; }

const PB_CSS = `.ty-pb{display:grid;grid-template-columns:minmax(0,1fr);gap:var(--space-3);min-width:0;color:var(--color-text-primary);font-family:var(--font-sans)}.ty-pb-band{display:grid;gap:var(--space-2);padding:var(--space-4);border:1px solid var(--color-border-subtle);border-radius:var(--radius-md);background:var(--color-surface-muted);min-width:0}.ty-pb-tight{border-inline-start:3px solid var(--color-warning-text)}.ty-pb-overlay{border-inline-start:3px solid var(--color-success-text)}.ty-pb-drishti{border-inline-start:3px solid var(--color-border-accent)}.ty-pb-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--space-2)}.ty-pb-list{display:grid;gap:var(--space-2);min-width:0}.ty-pb-item{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--space-2);padding:var(--space-2) var(--space-3);border:1px solid var(--color-border-subtle);border-radius:var(--radius-sm);background:var(--color-surface-elevated);font-size:var(--text-caption);min-width:0;overflow-wrap:anywhere}.ty-pb-row{display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-2);min-width:0}.ty-pb-pill{display:inline-flex;align-items:center;padding:2px var(--space-2);border-radius:var(--radius-sm);border:1px solid var(--color-border-standard);background:var(--color-surface-base);font-size:var(--text-caption);font-weight:600}.ty-pb-warn{border-color:var(--color-warning-text);color:var(--color-warning-text)}.ty-pb-ok{border-color:var(--color-success-text);color:var(--color-success-text)}.ty-pb-muted{margin:0;font-size:var(--text-caption);color:var(--color-text-muted);line-height:var(--leading-normal)}`;

const fmtMember = (pair: ClientHouseMeshPair, lang: Language): string => {
  const role = getRelationLabel(pair.relation, lang);
  const name = pair.memberName.trim();
  return name ? `${name} (${role})` : role;
};

function collectOrbs(pairs: readonly ClientHouseMeshPair[], clientLabel: string, lang: Language): readonly OrbRow[] {
  const out: OrbRow[] = [];
  for (const pair of pairs) {
    const memberLabel = fmtMember(pair, lang);
    for (const c of pair.tightConjunctions) {
      out.push({ key: `${pair.memberId}-${c.fromGraha}-${c.toGraha}`, fromLabel: clientLabel, toLabel: memberLabel, fromGraha: c.fromGraha, toGraha: c.toGraha, orbDeg: c.orbDeg });
    }
  }
  return out.sort((a, b) => a.orbDeg - b.orbDeg);
}

function groupDrishti(pairs: readonly ClientHouseMeshPair[], clientLabel: string, lang: Language): readonly DrishtiGroup[] {
  const map = new Map<string, { fromLabel: string; toLabel: string; fromGraha: GrahaId; targets: string[] }>();
  for (const pair of pairs) {
    const memberLabel = fmtMember(pair, lang);
    for (const d of pair.drishtiLinks) {
      const fromLabel = d.direction === "A->B" ? clientLabel : memberLabel;
      const toLabel = d.direction === "A->B" ? memberLabel : clientLabel;
      const key = `${pair.memberId}|${d.direction}|${d.fromGraha}`;
      const existing = map.get(key) ?? { fromLabel, toLabel, fromGraha: d.fromGraha, targets: [] };
      const chip = `${translate("kundaliDiag.avHouseCol", lang, { num: d.aspectHouse })} → ${getGrahaName(d.toGraha, lang)}`;
      if (!existing.targets.includes(chip)) existing.targets.push(chip);
      map.set(key, existing);
    }
  }
  return [...map.entries()].map(([key, v]) => ({ key, ...v }));
}

function TightOrbsBand(p: { readonly orbs: readonly OrbRow[]; readonly lang: Language }) {
  return (
    <div className="ty-pb-band ty-pb-tight" data-priority-band="tight-orbs">
      <div className="ty-pb-head">
        <strong>{translate("familyUi.tierTightOrbs", p.lang)}</strong>
        <span className={p.orbs.length > 0 ? "ty-pb-pill ty-pb-warn ty-numeric" : "ty-pb-pill ty-numeric"}>{p.orbs.length}</span>
      </div>
      <p className="ty-pb-muted">{translate("familyUi.tierTightOrbsDesc", p.lang)}</p>
      {p.orbs.length === 0 ? <p className="ty-pb-muted">{translate("familyUi.tierEmptyOrbs", p.lang)}</p> : (
        <div className="ty-pb-list">
          {p.orbs.map((o) => (
            <div key={o.key} className="ty-pb-item ty-numeric">
              <span><strong>{`${o.fromLabel} ${getGrahaName(o.fromGraha, p.lang)}`}</strong>{` ↔ `}<strong>{`${o.toLabel} ${getGrahaName(o.toGraha, p.lang)}`}</strong></span>
              <span className="ty-pb-pill ty-pb-warn">{`${o.orbDeg.toFixed(1)}°`}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function HouseOverlaysBand(p: { readonly pairs: readonly ClientHouseMeshPair[]; readonly clientLabel: string; readonly lang: Language }) {
  const { lang } = p;
  return (
    <div className="ty-pb-band ty-pb-overlay" data-priority-band="house-overlays">
      <div className="ty-pb-head">
        <strong>{translate("familyUi.tierOverlays", lang)}</strong>
        <span className="ty-pb-pill ty-pb-ok ty-numeric">{p.pairs.length}</span>
      </div>
      <p className="ty-pb-muted">{translate("familyUi.tierOverlaysDesc", lang)}</p>
      <div className="ty-pb-list">
        {p.pairs.map((pair) => {
          const memberLabel = fmtMember(pair, lang);
          const moon = getGrahaName("Moon", lang);
          return (
            <div key={pair.memberId} className="ty-pb-item ty-numeric">
              <strong>{memberLabel}</strong>
              <div className="ty-pb-row">
                {pair.clientToMemberMoonHouse !== null
                  ? <span className="ty-pb-pill ty-pb-ok">{`${p.clientLabel} ${moon} → ${memberLabel} ${translate("mesh.houseChip", lang, { house: pair.clientToMemberMoonHouse })}`}</span>
                  : <span className="ty-pb-pill ty-pb-warn">{translate("mesh.tobUnknownBadge", lang)}</span>}
                {pair.memberToClientMoonHouse !== null
                  ? <span className="ty-pb-pill ty-pb-ok">{`${memberLabel} ${moon} → ${p.clientLabel} ${translate("mesh.houseChip", lang, { house: pair.memberToClientMoonHouse })}`}</span>
                  : <span className="ty-pb-pill ty-pb-warn">{translate("mesh.tobUnknownBadge", lang)}</span>}
                {pair.relation === "Husband" ? <span className="ty-pb-pill">{`${translate("mesh.kalatraBadge", lang)}${pair.husbandHouse7Lord ? ` · ${getGrahaName(pair.husbandHouse7Lord, lang)}` : ""}`}</span> : null}
                {pair.relation === "Brother" ? <span className="ty-pb-pill">{translate("mesh.bhratruBadge", lang)}</span> : null}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function DrishtiBand(p: { readonly groups: readonly DrishtiGroup[]; readonly lang: Language }) {
  return (
    <div className="ty-pb-band ty-pb-drishti" data-priority-band="parashari-drishti">
      <div className="ty-pb-head">
        <strong>{translate("familyUi.tierDrishti", p.lang)}</strong>
        <span className="ty-pb-pill ty-numeric">{translate("familyUi.aspectCount", p.lang, { count: p.groups.reduce((s, g) => s + g.targets.length, 0) })}</span>
      </div>
      <p className="ty-pb-muted">{translate("familyUi.tierDrishtiDesc", p.lang)}</p>
      {p.groups.length === 0 ? <p className="ty-pb-muted">{translate("familyUi.tierEmptyDrishti", p.lang)}</p> : (
        <div className="ty-pb-list">
          {p.groups.map((g) => (
            <div key={g.key} className="ty-pb-item ty-numeric">
              <span><strong>{`${g.fromLabel} ${getGrahaName(g.fromGraha, p.lang)}`}</strong>{` → ${g.toLabel}`}</span>
              <div className="ty-pb-row">{g.targets.map((t) => <span key={t} className="ty-pb-pill">{t}</span>)}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** Tiered priority bands replacing the flat 5-column card wall in Household Analysis. */
export function HouseholdPriorityBands(props: HouseholdPriorityBandsProps) {
  const { pairs, language: lang } = props;
  const clientLabel = props.clientName?.trim() || translate("mesh.activeClient", lang);
  const orbs = collectOrbs(pairs, clientLabel, lang);
  const drishti = groupDrishti(pairs, clientLabel, lang);
  if (pairs.length === 0) return null;
  return (
    <><style>{PB_CSS}</style>
      <div className="ty-pb" lang={lang} data-priority-bands="true" aria-label={translate("familyUi.priorityTitle", lang)}>
        <TightOrbsBand orbs={orbs} lang={lang} />
        <HouseOverlaysBand pairs={pairs} clientLabel={clientLabel} lang={lang} />
        <DrishtiBand groups={drishti} lang={lang} />
      </div>
    </>
  );
}
