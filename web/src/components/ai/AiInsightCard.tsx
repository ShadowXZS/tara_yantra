/** Reusable opt-in AI Insight card with explicit unconfigured CTA and cached/live states. */
import type { AiSummaryCacheEntry } from "../../ai/aiSummaryCache";
import type { ByokRequestState } from "../../types/state";

export interface AiInsightCardProps {
  readonly title?: string; readonly providerLabel?: string; readonly modelId?: string;
  readonly configured: boolean; readonly state: ByokRequestState; readonly cachedEntry?: AiSummaryCacheEntry | null;
  readonly onGenerate?: () => void; readonly onOpenSettings: () => void; readonly onRefresh?: () => void;
}

const CARD_CSS = `
.ty-ai-card{background:var(--color-surface-elevated);border:1px solid var(--color-border-standard);border-radius:var(--radius-lg);padding:var(--space-4);display:grid;gap:var(--space-3);font-family:var(--font-sans);color:var(--color-text-primary);box-shadow:var(--shadow-elevation-2);min-width:0}
.ty-ai-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--space-2)}
.ty-ai-title{margin:0;font-size:var(--text-h3);font-weight:600}
.ty-ai-row{display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-2)}
.ty-ai-pill{display:inline-flex;align-items:center;padding-block:var(--space-1);padding-inline:var(--space-2);border-radius:var(--radius-sm);border:1px solid var(--color-border-standard);background:var(--color-surface-muted);font-size:var(--text-caption);font-weight:500}
.ty-ai-ok{border-color:var(--color-success-text);color:var(--color-success-text);background:var(--color-surface-elevated)}
.ty-ai-err{border-color:var(--color-error-text);color:var(--color-error-text);background:var(--color-surface-elevated)}
.ty-ai-body{margin:0;font-size:var(--text-body-sm);line-height:var(--leading-normal);white-space:pre-wrap;overflow-wrap:anywhere}
.ty-ai-muted{margin:0;font-size:var(--text-caption);color:var(--color-text-muted)}
.ty-ai-btn{display:inline-flex;align-items:center;justify-content:center;padding-block:0;padding-inline:var(--space-3);border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-elevated);color:var(--color-text-primary);font-size:var(--text-label);font-weight:500;cursor:pointer}
.ty-ai-btn-primary{border-color:var(--color-brand-primary);background:var(--color-brand-primary);color:var(--color-brand-on-primary)}
.ty-ai-btn:hover{border-color:var(--color-border-accent)}
`;

function UnconfiguredBody(props: { readonly onOpenSettings: () => void }) {
  return (
    <div className="ty-ai-row" role="note" aria-label="AI provider not configured">
      <p className="ty-ai-body">Optional AI interpretation is not active yet. Update your API key or local Ollama endpoint to generate tailored insights.</p>
      <button type="button" className="ty-touch-target ty-ai-btn ty-ai-btn-primary" onClick={props.onOpenSettings}>Open BYOK Settings</button>
    </div>
  );
}

function IdleBody(props: AiInsightCardProps) {
  if (props.cachedEntry) {
    return (
      <>
        <div className="ty-ai-row">
          <span className="ty-ai-pill ty-ai-ok">Cached</span>
          <span className="ty-ai-pill ty-numeric">{props.cachedEntry.model}</span>
          <span className="ty-ai-muted ty-numeric">{props.cachedEntry.cachedAtIso.slice(0, 16).replace("T", " ")}</span>
        </div>
        <p className="ty-ai-body">{props.cachedEntry.content}</p>
        <div className="ty-ai-row">
          {props.onRefresh ? <button type="button" className="ty-touch-target ty-ai-btn" onClick={props.onRefresh}>Refresh Insight</button> : null}
          <button type="button" className="ty-touch-target ty-ai-btn" onClick={props.onOpenSettings}>BYOK Settings</button>
        </div>
      </>
    );
  }
  return (
    <div className="ty-ai-row">
      <p className="ty-ai-muted">Ready to generate an opt-in summary using your configured provider.</p>
      {props.onGenerate ? <button type="button" className="ty-touch-target ty-ai-btn ty-ai-btn-primary" onClick={props.onGenerate}>Generate AI Insight</button> : null}
    </div>
  );
}

function FailureBody(props: { readonly state: Extract<ByokRequestState, { readonly status: "FAILURE" }>; readonly onOpenSettings: () => void; readonly onGenerate?: () => void }) {
  const { state } = props;
  const isRate = state.error.code === "RateLimited" || state.error.message.includes("429");
  return (
    <>
      <p className="ty-ai-pill ty-ai-err" role="alert">{isRate ? "HTTP 429 rate limit reached. " : ""}{state.error.message}</p>
      <p className="ty-ai-muted">{state.recoveryHint}</p>
      <div className="ty-ai-row">
        {props.onGenerate ? <button type="button" className="ty-touch-target ty-ai-btn" onClick={props.onGenerate}>Retry</button> : null}
        <button type="button" className="ty-touch-target ty-ai-btn ty-ai-btn-primary" onClick={props.onOpenSettings}>Update API Key / Endpoint</button>
      </div>
    </>
  );
}

function SuccessBody(props: { readonly state: Extract<ByokRequestState, { readonly status: "SUCCESS" }>; readonly onRefresh?: () => void }) {
  const { data } = props.state;
  return (
    <>
      <div className="ty-ai-row">
        <span className="ty-ai-pill ty-ai-ok">Live Insight</span>
        <span className="ty-ai-pill ty-numeric">{data.modelId}</span>
        <span className="ty-ai-muted ty-numeric">{data.receivedAtIso.slice(0, 16).replace("T", " ")}</span>
      </div>
      <p className="ty-ai-body">{data.content}</p>
      {props.onRefresh ? <div className="ty-ai-row"><button type="button" className="ty-touch-target ty-ai-btn" onClick={props.onRefresh}>Refresh Insight</button></div> : null}
    </>
  );
}

export function AiInsightCard(props: AiInsightCardProps) {
  const { configured, state, providerLabel, modelId } = props;
  const heading = props.title ?? "AI Insight";
  return (
    <>
      <style>{CARD_CSS}</style>
      <section className="ty-ai-card" aria-label={heading}>
        <header className="ty-ai-head">
          <h3 className="ty-ai-title">{heading}</h3>
          <div className="ty-ai-row">
            {providerLabel ? <span className="ty-ai-pill">{providerLabel}</span> : null}
            {modelId ? <span className="ty-ai-pill ty-numeric">{modelId}</span> : null}
          </div>
        </header>
        {!configured ? <UnconfiguredBody onOpenSettings={props.onOpenSettings} /> : null}
        {configured && state.status === "IDLE" ? <IdleBody {...props} /> : null}
        {configured && (state.status === "INITIALIZING" || state.status === "PROCESSING") ? <p className="ty-ai-pill" role="status">Generating insight with your configured provider…</p> : null}
        {configured && state.status === "SUCCESS" ? <SuccessBody state={state} {...(props.onRefresh ? { onRefresh: props.onRefresh } : {})} /> : null}
        {configured && state.status === "FAILURE" ? <FailureBody state={state} onOpenSettings={props.onOpenSettings} {...(props.onGenerate ? { onGenerate: props.onGenerate } : {})} /> : null}
      </section>
    </>
  );
}
