import { useEffect, useState } from "react";
import { translate } from "../../i18n/i18n";
import {
  FOLLOW_UP_TAGS, filterAndSortFollowUps, listFollowUpRecords, openFollowUpDb, removeFollowUpRecord, toggleFollowUpTag,
  type FollowUpPriority, type FollowUpQueueRecord, type FollowUpQueueState, type FollowUpSortBy, type FollowUpTag,
} from "../../storage/followUpQueue";
import type { Language } from "../../types/contracts";
import { formatDDMMYYYY } from "../../utils/dateFormat";

export interface FollowUpQueueSectionProps {
  readonly language: Language;
  readonly activeClientId?: string;
  readonly activeClientLabel?: string;
  readonly defaultDueDateIso?: string;
  readonly idbFactory?: IDBFactory;
  readonly initialRecords?: readonly FollowUpQueueRecord[];
  readonly onSelectClient?: (clientId: string) => void;
}

const TAG_KEY: Readonly<Record<FollowUpTag, string>> = {
  "Dasha Shift Due": "followUp.tagDashaShiftDue",
  "Muhurta Pending": "followUp.tagMuhurtaPending",
  "Remedy Review": "followUp.tagRemedyReview",
};
const PRIO_KEY: Readonly<Record<FollowUpPriority, string>> = {
  high: "followUp.priorityHigh", normal: "followUp.priorityNormal", low: "followUp.priorityLow",
};
const SORTS: ReadonlyArray<readonly [FollowUpSortBy, string]> = [
  ["due_asc", "followUp.sortDueAsc"], ["due_desc", "followUp.sortDueDesc"],
  ["priority", "followUp.sortPriority"], ["updated_desc", "followUp.sortUpdatedDesc"], ["name_asc", "followUp.sortNameAsc"],
];
const BOX_CSS = `.ty-fq{display:grid;gap:var(--space-3);padding:var(--space-4);border:1px solid var(--color-border-standard);border-radius:var(--radius-lg);background:var(--color-surface-elevated);color:var(--color-text-primary);font-family:var(--font-sans);min-width:0}.ty-fq-row{display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-2);min-width:0}.ty-fq-h{margin:0;font-size:var(--text-h3);font-weight:600}.ty-fq-sub{margin:0;font-size:var(--text-caption);color:var(--color-text-muted)}.ty-fq-btn,.ty-fq-sel{display:inline-flex;align-items:center;justify-content:center;padding-inline:var(--space-3);border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-elevated);color:var(--color-text-primary);font-family:inherit;font-size:var(--text-label);font-weight:500;cursor:pointer}.ty-fq-btn[aria-pressed="true"]{border-color:var(--color-border-accent);background:var(--color-surface-muted);color:var(--color-text-accent);font-weight:600}.ty-fq-btn:hover,.ty-fq-sel:hover{border-color:var(--color-border-accent)}.ty-fq-list{display:grid;gap:var(--space-2);margin:0;padding:0;list-style:none}.ty-fq-item{display:grid;gap:var(--space-2);padding:var(--space-3);border:1px solid var(--color-border-subtle);border-radius:var(--radius-md);background:var(--color-surface-base)}.ty-fq-pill{display:inline-flex;align-items:center;padding:var(--space-1) var(--space-2);border:1px solid var(--color-border-standard);border-radius:var(--radius-sm);background:var(--color-surface-elevated);font-size:var(--text-caption);font-weight:600}.ty-fq-hi{border-color:var(--color-error-text);color:var(--color-error-text)}.ty-fq-err{color:var(--color-error-text);font-size:var(--text-caption);margin:0}`;

const countText = (n: number, lang: Language): string =>
  n === 1 ? translate("followUp.countOne", lang) : translate("followUp.countMany", lang, { count: n });

async function loadQueueFromIdb(factory?: IDBFactory): Promise<FollowUpQueueState> {
  const opened = await openFollowUpDb(factory);
  if (!opened.ok) return { status: "FAILURE", message: opened.error.message };
  const listed = await listFollowUpRecords(opened.value);
  opened.value.close();
  return listed.ok ? { status: "SUCCESS", records: listed.value } : { status: "FAILURE", message: listed.error.message };
}

function FollowUpRow(p: { readonly rec: FollowUpQueueRecord; readonly lang: Language; readonly onSelect?: (id: string) => void; readonly onRemove: (id: string) => void }) {
  const { rec, lang } = p;
  return (
    <li className="ty-fq-item ty-numeric" data-followup-item={rec.clientId}>
      <div className="ty-fq-row" style={{ justifyContent: "space-between" }}>
        {p.onSelect ? <button type="button" className="ty-touch-target ty-fq-btn" onClick={() => p.onSelect?.(rec.clientId)}>{rec.clientLabel}</button> : <strong>{rec.clientLabel}</strong>}
        <span className={rec.priority === "high" ? "ty-fq-pill ty-fq-hi" : "ty-fq-pill"}>{translate(PRIO_KEY[rec.priority], lang)}</span>
      </div>
      <div className="ty-fq-row">
        {rec.tags.map((tag) => <span key={tag} className="ty-fq-pill">{translate(TAG_KEY[tag], lang)}</span>)}
        <span className="ty-fq-sub">{`${translate("followUp.dueDate", lang)}: ${formatDDMMYYYY(rec.dueDateIso)}`}</span>
        <button type="button" className="ty-touch-target ty-fq-btn" onClick={() => p.onRemove(rec.clientId)}>{translate("followUp.remove", lang)}</button>
      </div>
      {rec.note ? <p className="ty-fq-sub">{rec.note}</p> : null}
    </li>
  );
}

function FollowUpControls(p: {
  readonly lang: Language; readonly tagFilter: FollowUpTag | "ALL"; readonly sortBy: FollowUpSortBy;
  readonly activeClientId?: string; readonly activeClientLabel?: string; readonly activeTags: readonly FollowUpTag[];
  readonly onFilter: (t: FollowUpTag | "ALL") => void; readonly onSort: (s: FollowUpSortBy) => void;
  readonly onToggleTag: (t: FollowUpTag) => void;
}) {
  return (
    <>
      <div className="ty-fq-row" role="group" aria-label={translate("followUp.filterAria", p.lang)}>
        <button type="button" className="ty-touch-target ty-fq-btn" aria-pressed={p.tagFilter === "ALL"} onClick={() => p.onFilter("ALL")}>{translate("followUp.filterAll", p.lang)}</button>
        {FOLLOW_UP_TAGS.map((tag) => <button key={tag} type="button" className="ty-touch-target ty-fq-btn" aria-pressed={p.tagFilter === tag} onClick={() => p.onFilter(tag)}>{translate(TAG_KEY[tag], p.lang)}</button>)}
        <select className="ty-touch-target ty-fq-sel" aria-label={translate("followUp.sortLabel", p.lang)} value={p.sortBy} onChange={(e) => { const f = SORTS.find(([id]) => id === e.target.value); if (f) p.onSort(f[0]); }}>{SORTS.map(([id, key]) => <option key={id} value={id}>{translate(key, p.lang)}</option>)}</select>
      </div>
      {p.activeClientId && p.activeClientLabel ? (
        <div className="ty-fq-row" role="group" aria-label={translate("followUp.addClientLabel", p.lang)}>
          <span className="ty-fq-sub">{`${translate("followUp.addClientLabel", p.lang)}:`}</span>
          {FOLLOW_UP_TAGS.map((tag) => <button key={tag} type="button" className="ty-touch-target ty-fq-btn" aria-pressed={p.activeTags.includes(tag)} onClick={() => p.onToggleTag(tag)}>{translate(TAG_KEY[tag], p.lang)}</button>)}
        </div>
      ) : null}
    </>
  );
}

/** Local-only IndexedDB follow-up queue UI with tag filtering, sorting, and >= 44px targets. */
export function FollowUpQueueSection(props: FollowUpQueueSectionProps) {
  const lang = props.language;
  const [state, setState] = useState<FollowUpQueueState>(() => props.initialRecords !== undefined ? { status: "SUCCESS", records: props.initialRecords } : { status: "IDLE" });
  const [tagFilter, setTagFilter] = useState<FollowUpTag | "ALL">("ALL"); const [sortBy, setSortBy] = useState<FollowUpSortBy>("due_asc");
  useEffect(() => {
    if (props.initialRecords !== undefined) return; let active = true; setState({ status: "INITIALIZING" });
    void loadQueueFromIdb(props.idbFactory).then((next) => { if (active) setState(next); });
    return () => { active = false; };
  }, [props.idbFactory, props.initialRecords]);
  const mutate = (work: (db: IDBDatabase) => Promise<{ readonly ok: boolean }>): void => {
    setState({ status: "PROCESSING" });
    void openFollowUpDb(props.idbFactory).then(async (opened) => {
      if (!opened.ok) { setState({ status: "FAILURE", message: translate("followUp.error", lang) }); return; }
      const res = await work(opened.value); const listed = await listFollowUpRecords(opened.value); opened.value.close();
      setState(res.ok && listed.ok ? { status: "SUCCESS", records: listed.value } : { status: "FAILURE", message: translate("followUp.error", lang) });
    });
  };
  const activeTags = state.status === "SUCCESS" && props.activeClientId ? (state.records.find((r) => r.clientId === props.activeClientId)?.tags ?? []) : [];
  const visible = state.status === "SUCCESS" ? filterAndSortFollowUps(state.records, { tag: tagFilter, sortBy }) : [];
  return (
    <><style>{BOX_CSS}</style>
      <section className="ty-fq ty-numeric" data-followup-queue="true" data-status={state.status} lang={lang} aria-label={translate("followUp.title", lang)}>
        <div className="ty-fq-row" style={{ justifyContent: "space-between" }}><div><h3 className="ty-fq-h">{translate("followUp.title", lang)}</h3><p className="ty-fq-sub">{translate("followUp.subtitle", lang)}</p></div><span className="ty-fq-pill">{countText(visible.length, lang)}</span></div>
        <FollowUpControls lang={lang} tagFilter={tagFilter} sortBy={sortBy} activeTags={activeTags} {...(props.activeClientId ? { activeClientId: props.activeClientId } : {})} {...(props.activeClientLabel ? { activeClientLabel: props.activeClientLabel } : {})} onFilter={setTagFilter} onSort={setSortBy} onToggleTag={(tag) => { if (props.activeClientId && props.activeClientLabel) mutate((db) => toggleFollowUpTag(db, props.activeClientId ?? "", props.activeClientLabel ?? "", tag, props.defaultDueDateIso)); }} />
        {state.status === "INITIALIZING" || state.status === "PROCESSING" ? <p className="ty-fq-sub" role="status">{translate("followUp.loading", lang)}</p> : null}
        {state.status === "FAILURE" ? <p className="ty-fq-err" role="alert">{state.message || translate("followUp.error", lang)}</p> : null}
        {state.status === "SUCCESS" && visible.length === 0 ? <p className="ty-fq-sub" role="status">{translate("followUp.empty", lang)}</p> : null}
        {state.status === "SUCCESS" && visible.length > 0 ? <ul className="ty-fq-list">{visible.map((rec) => <FollowUpRow key={rec.clientId} rec={rec} lang={lang} {...(props.onSelectClient ? { onSelect: props.onSelectClient } : {})} onRemove={(id) => mutate((db) => removeFollowUpRecord(db, id))} />)}</ul> : null}
        <p className="ty-fq-sub">{translate("followUp.localOnlyNote", lang)}</p>
      </section>
    </>
  );
}
