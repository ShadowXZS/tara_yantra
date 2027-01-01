/** Right workspace pane: depth toggle, Custom Prefix editor, Generate/Regenerate/Copy/Clear toolbar, and name-free payload preview. */
import { useEffect, useState } from "react";
import type { AiPromptModuleKey } from "../../ai-prompt-prefixes";
import type { AiSummaryCacheEntry } from "../../ai/aiSummaryCache";
import { resolveByokErrorKey, sanitizeAiSummaryOutput } from "../../ai/llmClient";
import { translate } from "../../i18n/i18n";
import type { Language } from "../../types/contracts";
import type { ByokRequestState } from "../../types/state";
import { formatDDMMYYYY } from "../../utils/dateFormat";

export type AiSummaryDepth = "concise" | "detailed";
export interface AiSummaryDetailPaneProps {
  readonly categoryKey: AiPromptModuleKey; readonly title: string; readonly scopeNote: string;
  readonly language: Language; readonly depth: AiSummaryDepth; readonly configured: boolean;
  readonly providerLabel: string; readonly modelId: string; readonly savedPrefix: string;
  readonly cacheKey: string; readonly evaluationDateIso: string; readonly payloadPreviewJson: string;
  readonly state: ByokRequestState; readonly cachedEntry: AiSummaryCacheEntry | null;
  readonly onDepthChange: (depth: AiSummaryDepth) => void;
  readonly onSavePrefix: (prefix: string) => void; readonly onResetPrefix: () => void;
  readonly onGenerate: () => void; readonly onClear: () => void;
}
const PANE_CSS = `.ty-aid{display:grid;gap:var(--space-4);min-width:0;background:var(--color-surface-elevated);border:1px solid var(--color-border-standard);border-radius:var(--radius-lg);padding:var(--space-4);box-shadow:var(--shadow-elevation-2);font-family:var(--font-sans);color:var(--color-text-primary);box-sizing:border-box}.ty-aid-hd{display:flex;flex-wrap:wrap;align-items:flex-start;justify-content:space-between;gap:var(--space-3);padding-bottom:var(--space-3);border-bottom:1px solid var(--color-border-subtle)}.ty-aid-title{margin:0;font-size:var(--text-h2);font-weight:700;line-height:var(--leading-tight)}.ty-aid-sub{margin:var(--space-1) 0 0;font-size:var(--text-body-sm);color:var(--color-text-muted);line-height:var(--leading-normal);overflow-wrap:anywhere}.ty-aid-row{display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-2);min-width:0}.ty-aid-seg{display:inline-flex;padding:2px;border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-muted);gap:2px}.ty-aid-btn{display:inline-flex;align-items:center;justify-content:center;min-height:var(--size-touch-min);padding-block:0;padding-inline:var(--space-3);border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-elevated);color:var(--color-text-primary);font-family:var(--font-sans);font-size:var(--text-label);font-weight:600;cursor:pointer}.ty-aid-btn:hover:not(:disabled){border-color:var(--color-border-accent)}.ty-aid-btn:focus-visible{outline:2px solid var(--color-border-accent);outline-offset:1px}.ty-aid-btn:disabled{opacity:0.5;cursor:not-allowed}.ty-aid-pri{background:var(--color-brand-primary);border-color:var(--color-brand-primary);color:var(--color-brand-on-primary)}.ty-aid-pri:hover:not(:disabled){background:var(--color-brand-primary-hover);border-color:var(--color-brand-primary-hover)}.ty-aid-seg-btn{border-color:transparent;background:transparent;color:var(--color-text-muted)}.ty-aid-seg-btn[aria-pressed="true"]{background:var(--color-surface-elevated);border-color:var(--color-border-accent);color:var(--color-text-accent)}.ty-aid-pill{display:inline-flex;align-items:center;padding-block:var(--space-1);padding-inline:var(--space-2);border-radius:var(--radius-sm);border:1px solid var(--color-border-standard);background:var(--color-surface-muted);font-size:var(--text-caption);font-weight:600;max-width:100%;overflow-wrap:anywhere}.ty-aid-ok{border-color:var(--color-success-text);color:var(--color-success-text);background:var(--color-surface-elevated)}.ty-aid-warn{border-color:var(--color-warning-text);color:var(--color-warning-text);background:var(--color-surface-elevated)}.ty-aid-err{border-color:var(--color-error-text);color:var(--color-error-text);background:var(--color-surface-elevated)}.ty-aid-out{display:grid;gap:var(--space-2);padding:var(--space-4);border:1px solid var(--color-border-subtle);border-radius:var(--radius-md);background:var(--color-surface-base);min-width:0}.ty-aid-prose{margin:0;font-size:var(--text-body);line-height:var(--leading-normal);white-space:pre-wrap;overflow-wrap:anywhere}.ty-aid-muted{margin:0;font-size:var(--text-caption);color:var(--color-text-muted);line-height:var(--leading-normal)}.ty-aid-box{display:grid;gap:var(--space-2);padding-top:var(--space-3);border-top:1px solid var(--color-border-subtle)}.ty-aid-lbl{font-size:var(--text-caption);font-weight:600;color:var(--color-text-secondary)}.ty-aid-ta{width:100%;min-height:4.5rem;resize:vertical;padding:var(--space-2) var(--space-3);border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-base);color:var(--color-text-primary);font-family:var(--font-sans);font-size:var(--text-body-sm);line-height:var(--leading-normal);box-sizing:border-box}.ty-aid-pre{margin:var(--space-2) 0 0;padding:var(--space-3);border:1px solid var(--color-border-subtle);border-radius:var(--radius-md);background:var(--color-surface-base);font-size:var(--text-caption);white-space:pre-wrap;overflow-wrap:anywhere;max-height:220px;overflow:auto}`;

const LANG_BADGE: Readonly<Record<Language, string>> = { en: "EN", kn: "ಕನ್ನಡ", hi: "हिन्दी" };
const resolveActiveText = (state: ByokRequestState, cached: AiSummaryCacheEntry | null): string =>
  state.status === "SUCCESS" ? sanitizeAiSummaryOutput(state.data.content) : cached ? sanitizeAiSummaryOutput(cached.content) : "";

function DepthToggle(p: { readonly depth: AiSummaryDepth; readonly lang: Language; readonly onChange: (d: AiSummaryDepth) => void }) {
  return (
    <div className="ty-aid-seg" role="group" aria-label={translate("ai.hub.depthAria", p.lang)} data-depth-toggle="true">
      {(["concise", "detailed"] as const).map((d) => (
        <button key={d} type="button" data-depth-option={d} aria-pressed={p.depth === d} className="ty-touch-target ty-aid-btn ty-aid-seg-btn" onClick={() => p.onChange(d)}>
          {translate(d === "concise" ? "ai.hub.depthConcise" : "ai.hub.depthDetailed", p.lang)}
        </button>
      ))}
    </div>
  );
}
function WorkspaceToolbar(p: { readonly lang: Language; readonly configured: boolean; readonly busy: boolean; readonly hasResult: boolean; readonly onGenerate: () => void; readonly onCopy: () => void; readonly onClear: () => void }) {
  const genLabel = translate(p.hasResult ? "ai.hub.regenerate" : "ai.hub.generate", p.lang);
  return (
    <div className="ty-aid-row" data-workspace-toolbar="true">
      <button type="button" data-action="hub-generate" className="ty-touch-target ty-aid-btn ty-aid-pri" disabled={!p.configured || p.busy} onClick={p.onGenerate}>{genLabel}</button>
      <button type="button" data-action="hub-copy" className="ty-touch-target ty-aid-btn" disabled={!p.hasResult || p.busy} onClick={p.onCopy}>{translate("ai.hub.copy", p.lang)}</button>
      <button type="button" data-action="hub-clear" className="ty-touch-target ty-aid-btn" disabled={!p.hasResult || p.busy} onClick={p.onClear}>{translate("ai.hub.clear", p.lang)}</button>
    </div>
  );
}
function PrefixEditor(p: { readonly categoryKey: AiPromptModuleKey; readonly lang: Language; readonly savedPrefix: string; readonly onSave: (v: string) => void; readonly onReset: () => void }) {
  const [draft, setDraft] = useState(p.savedPrefix);
  const [notice, setNotice] = useState("");
  useEffect(() => { setDraft(p.savedPrefix); setNotice(""); }, [p.categoryKey, p.savedPrefix]);
  const save = (): void => { p.onSave(draft); setNotice(translate("ai.customPrefix.savedNotice", p.lang)); };
  const reset = (): void => { setDraft(""); p.onReset(); setNotice(translate("ai.customPrefix.clearedNotice", p.lang)); };
  return (
    <div className="ty-aid-box" data-custom-prefix={p.categoryKey}>
      <div className="ty-aid-row" style={{ justifyContent: "space-between" }}>
        <label className="ty-aid-lbl" htmlFor={`ty-hub-cp-${p.categoryKey}`}>{translate("ai.customPrefix.title", p.lang)}</label>
        {p.savedPrefix ? <span className="ty-aid-pill ty-aid-ok">{translate("ai.customPrefix.active", p.lang)}</span> : null}
      </div>
      <textarea id={`ty-hub-cp-${p.categoryKey}`} className="ty-aid-ta" rows={3} value={draft} aria-label={translate("ai.customPrefix.personalPrompt", p.lang)} placeholder={translate("ai.customPrefix.placeholder", p.lang)} onChange={(e) => setDraft(e.target.value)} />
      <div className="ty-aid-row">
        <button type="button" data-action="save-custom-prefix" className="ty-touch-target ty-aid-btn ty-aid-pri" onClick={save}>{translate("ai.customPrefix.save", p.lang)}</button>
        <button type="button" data-action="reset-custom-prefix" className="ty-touch-target ty-aid-btn" onClick={reset}>{translate("ai.customPrefix.reset", p.lang)}</button>
      </div>
      {notice ? <p className="ty-aid-muted" role="status">{notice}</p> : null}
    </div>
  );
}
function ResultSurface(p: { readonly lang: Language; readonly configured: boolean; readonly state: ByokRequestState; readonly cached: AiSummaryCacheEntry | null }) {
  const { state, cached, lang } = p;
  if (state.status === "INITIALIZING" || state.status === "PROCESSING") {
    return <div className="ty-aid-out" role="status" aria-live="polite"><span className="ty-aid-pill">{translate("ai.generating", lang)}</span></div>;
  }
  if (state.status === "FAILURE") {
    if (state.error.code === "NotConfigured") return <div className="ty-aid-out" role="note"><p className="ty-aid-pill ty-aid-warn">{translate("ai.apiKeyNotConfigured", lang)}</p><p className="ty-aid-muted">{translate("ai.unconfiguredBody", lang)}</p></div>;
    const errKey = resolveByokErrorKey(state);
    return <div className="ty-aid-out" role="alert"><p className="ty-aid-pill ty-aid-err">{errKey ? `${translate(errKey, lang)} ` : ""}{state.error.message}</p><p className="ty-aid-muted">{state.recoveryHint}</p></div>;
  }
  if (state.status === "SUCCESS") {
    return <div className="ty-aid-out" data-result-status="SUCCESS"><div className="ty-aid-row"><span className="ty-aid-pill ty-aid-ok">{translate("ai.liveInsight", lang)}</span><span className="ty-aid-pill ty-numeric">{state.data.modelId}</span><span className="ty-aid-muted ty-numeric">{formatDDMMYYYY(state.data.receivedAtIso)}</span></div><p className="ty-aid-prose">{sanitizeAiSummaryOutput(state.data.content)}</p></div>;
  }
  if (cached) {
    return <div className="ty-aid-out" data-result-status="CACHED"><div className="ty-aid-row"><span className="ty-aid-pill ty-aid-ok">{translate("ai.cached", lang)}</span><span className="ty-aid-pill ty-numeric">{cached.model}</span><span className="ty-aid-muted ty-numeric">{formatDDMMYYYY(cached.cachedAtIso)}</span></div><p className="ty-aid-prose">{sanitizeAiSummaryOutput(cached.content)}</p></div>;
  }
  return <div className="ty-aid-out" data-result-status="IDLE"><p className={p.configured ? "ty-aid-muted" : "ty-aid-pill ty-aid-warn"}>{translate(p.configured ? "ai.hub.emptyState" : "ai.unconfiguredBody", lang)}</p></div>;
}
export function AiSummaryDetailPane(props: AiSummaryDetailPaneProps) {
  const { language: lang, state, cachedEntry } = props;
  const [copyMsg, setCopyMsg] = useState("");
  useEffect(() => { setCopyMsg(""); }, [props.categoryKey, props.depth]);
  const text = resolveActiveText(state, cachedEntry);
  const busy = state.status === "INITIALIZING" || state.status === "PROCESSING";
  const onCopy = (): void => {
    if (!text) return;
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(text).then(() => setCopyMsg(translate("ai.hub.copied", lang)), () => setCopyMsg(translate("ai.hub.copyFailed", lang)));
      return;
    }
    setCopyMsg(translate("ai.hub.copyFailed", lang));
  };
  return (
    <><style>{PANE_CSS}</style>
      <section id="ty-ais-detail-panel" role="tabpanel" aria-labelledby={`ty-ais-tab-${props.categoryKey}`} lang={lang} className="ty-aid" data-ai-detail-pane={props.categoryKey} data-ai-cache-key={props.cacheKey} data-ai-depth={props.depth} data-state-status={state.status}>
        <header className="ty-aid-hd">
          <div style={{ minWidth: 0 }}><h3 className="ty-aid-title">{props.title}</h3><p className="ty-aid-sub">{props.scopeNote}</p></div>
          <div className="ty-aid-row">
            <span className="ty-aid-pill ty-numeric">{`${translate("ai.hub.languageLock", lang)}: ${LANG_BADGE[lang]}`}</span>
            <span className="ty-aid-pill ty-numeric">{formatDDMMYYYY(props.evaluationDateIso)}</span>
          </div>
        </header>
        <div className="ty-aid-row" style={{ justifyContent: "space-between" }}>
          <DepthToggle depth={props.depth} lang={lang} onChange={props.onDepthChange} />
          <WorkspaceToolbar lang={lang} configured={props.configured} busy={busy} hasResult={text.length > 0} onGenerate={props.onGenerate} onCopy={onCopy} onClear={props.onClear} />
        </div>
        {copyMsg ? <p className="ty-aid-muted" role="status">{copyMsg}</p> : null}
        <ResultSurface lang={lang} configured={props.configured} state={state} cached={cachedEntry} />
        <PrefixEditor categoryKey={props.categoryKey} lang={lang} savedPrefix={props.savedPrefix} onSave={props.onSavePrefix} onReset={props.onResetPrefix} />
        <details className="ty-aid-box" data-payload-preview="true">
          <summary className="ty-aid-lbl ty-touch-target" style={{ cursor: "pointer" }}>{translate("ai.hub.payloadPreview", lang)}</summary>
          <pre className="ty-aid-pre ty-numeric">{props.payloadPreviewJson}</pre>
        </details>
      </section>
    </>
  );
}
