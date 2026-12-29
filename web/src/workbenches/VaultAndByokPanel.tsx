import { useState, type ChangeEvent } from "react";
import { LLM_PROVIDERS, discoverAvailableModels, type LlmModelMode, type LlmProviderId } from "../ai/llmClient";
import { getExportPreviewFallback, getExportToastMessage } from "../prompts/buildExportBundle";
import { hydrateVerifiedJyotishPrompt, type JyotishClientJsonInput } from "../prompts/masterJyotishPrompt";
import { detectFileSystemSupport, type FileSystemSupport } from "../storage/fileExplorer";
import { maskApiKey } from "../storage/localPrefs";
import { findDuplicateClients, type DuplicateMatch, type VaultClientRecord } from "../storage/vaultDb";
import type { Language } from "../types/contracts";
import type { ByokRequestState } from "../types/state";

export type ByokProvider = "Gemini" | "OpenAI" | "Anthropic" | "OpenRouter" | "Ollama";
export interface ByokSaveOptions { readonly modelId?: string; readonly modelMode?: LlmModelMode; readonly endpointUrl?: string; }
export interface SnapshotItem { readonly snapshotId: string; readonly label: string; readonly createdAtIso: string; }
type CopyToastState = { readonly status: "IDLE" } | { readonly status: "SUCCESS"; readonly message: string } | { readonly status: "WARNING"; readonly message: string };
export interface VaultAndByokPanelProps {
  readonly clients: readonly VaultClientRecord[]; readonly searchQuery: string;
  readonly candidateClient?: VaultClientRecord | null; readonly snapshots?: readonly SnapshotItem[];
  readonly fsSupport?: FileSystemSupport; readonly offlineSummary: string;
  readonly byokProvider: ByokProvider; readonly byokModelMode?: LlmModelMode; readonly byokModelId?: string; readonly byokEndpointUrl?: string;
  readonly byokMaskedKey: string; readonly byokState: ByokRequestState;
  readonly clientJson?: JyotishClientJsonInput | null; readonly activeDate?: string; readonly language?: Language;
  readonly onSearchChange: (q: string) => void; readonly onSaveClient: () => void;
  readonly onResolveDuplicate: (mode: "update_existing" | "save_as_new", targetClientId?: string) => void;
  readonly onSaveSnapshot: () => void; readonly onRestoreSnapshot: (snapshotId: string) => void;
  readonly onExportFile: () => void; readonly onImportFile: (file?: File) => void;
  readonly onCopyPrompt: () => void;
  readonly onSaveByok: (provider: ByokProvider, rawApiKey: string, options?: ByokSaveOptions) => void;
  readonly onClearByok: () => void;
}
const PROVIDER_MAP: Record<ByokProvider, LlmProviderId> = { Gemini: "gemini", OpenAI: "openai", Anthropic: "anthropic", OpenRouter: "openrouter", Ollama: "ollama" };
const PROVIDER_LIST: readonly ByokProvider[] = ["Gemini", "OpenAI", "Anthropic", "OpenRouter", "Ollama"];
const AI_STUDIO_STEPS: readonly string[] = ["Open Google AI Studio and sign in with your own account.", "Create a Gemini API key restricted to your browser session.", "Set a monthly billing cap or keep the free-tier quota.", "Paste the key below to store it locally on this device."];
const VP_CSS = `
.ty-vp{display:grid;gap:var(--space-4);font-family:var(--font-sans);color:var(--color-text-primary);min-width:0}
@media (min-width:900px){.ty-vp{grid-template-columns:repeat(2,minmax(0,1fr));align-items:start}}
.ty-vp-card{background:var(--color-surface-elevated);border:1px solid var(--color-border-standard);border-radius:var(--radius-lg);padding:var(--space-4);display:grid;gap:var(--space-3);box-shadow:var(--shadow-elevation-2);min-width:0}
.ty-vp-card:focus-visible{outline:2px solid var(--color-brand-primary);outline-offset:2px}
.ty-vp-title{margin:0;font-size:var(--text-h3);font-weight:600}.ty-vp-row{display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-2)}
.ty-vp-pill{display:inline-flex;align-items:center;padding-block:var(--space-1);padding-inline:var(--space-2);border-radius:var(--radius-sm);border:1px solid var(--color-border-standard);background:var(--color-surface-muted);font-size:var(--text-caption);font-weight:500;max-width:100%;overflow-wrap:anywhere}
.ty-vp-warn{border-color:var(--color-warning-text);color:var(--color-warning-text);background:var(--color-surface-elevated)}.ty-vp-err{border-color:var(--color-error-text);color:var(--color-error-text);background:var(--color-surface-elevated)}.ty-vp-ok{border-color:var(--color-success-text);color:var(--color-success-text);background:var(--color-surface-elevated)}
.ty-vp-btn{display:inline-flex;align-items:center;justify-content:center;padding-block:0;padding-inline:var(--space-3);border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-elevated);color:var(--color-text-primary);font-size:var(--text-label);font-weight:500;cursor:pointer}.ty-vp-btn:hover{border-color:var(--color-border-accent)}
.ty-vp-btn[aria-pressed="true"]{border-color:var(--color-brand-primary);background:var(--color-brand-primary);color:var(--color-brand-on-primary)}
.ty-vp-input{padding-block:0;padding-inline:var(--space-3);border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-elevated);color:var(--color-text-primary);font-size:var(--text-body-sm);min-width:180px;flex:1 1 180px}
.ty-vp-pre{margin:0;padding:var(--space-3);border:1px solid var(--color-border-subtle);border-radius:var(--radius-md);background:var(--color-surface-base);font-size:var(--text-caption);white-space:pre-wrap;overflow-wrap:anywhere;max-height:180px;overflow:auto}
.ty-vp-list{margin:0;padding-inline-start:var(--space-5);display:grid;gap:var(--space-1);font-size:var(--text-caption);color:var(--color-text-muted)}.ty-vp-muted{margin:0;color:var(--color-text-muted);font-size:var(--text-caption)}.ty-vp-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
`;
const formatClientCount = (n: number): string => (n === 1 ? "1 client in local vault." : `${n} clients in local vault.`);
const parseProvider = (val: string): ByokProvider => PROVIDER_LIST.find((p) => p === val) ?? "Gemini";
const buildExportInput = (p: VaultAndByokPanelProps): JyotishClientJsonInput | null => {
  const fb = p.candidateClient ?? p.clients[0] ?? null;
  if (!p.clientJson) return fb ? { client: fb } : null;
  return p.clientJson.client || !fb ? p.clientJson : { ...p.clientJson, client: fb };
};

function DuplicatePrompt(p: { readonly matches: readonly DuplicateMatch[]; readonly onResolve: VaultAndByokPanelProps["onResolveDuplicate"] }) {
  const first = p.matches[0];
  if (!first) return null;
  return (
    <div className="ty-vp-card" role="alert" aria-label="Duplicate client prompt">
      <p className="ty-vp-pill ty-vp-warn">Matching record found ({first.reason}): {first.client.displayName} · {first.client.birthDateIso}</p>
      <div className="ty-vp-row">
        <button type="button" className="ty-touch-target ty-vp-btn" onClick={() => p.onResolve("update_existing", first.client.clientId)}>Update Existing</button>
        <button type="button" className="ty-touch-target ty-vp-btn" onClick={() => p.onResolve("save_as_new")}>Save as New</button>
      </div>
    </div>
  );
}
function ByokStatusBanner(p: { readonly state: ByokRequestState }) {
  const { state } = p;
  if (state.status === "IDLE") return <p className="ty-vp-muted">Optional. Validation runs only when you click Validate &amp; Save.</p>;
  if (state.status === "INITIALIZING" || state.status === "PROCESSING") return <p className="ty-vp-pill" role="status">Checking provider endpoint…</p>;
  if (state.status === "SUCCESS") return <p className="ty-vp-pill ty-vp-ok" role="status">Validated · {state.data.modelId}</p>;
  const is429 = state.error.code === "RateLimited" || state.error.message.includes("429");
  return <p className="ty-vp-pill ty-vp-err" role="alert">{is429 ? "HTTP 429 rate limit reached — wait 60 seconds, lower request frequency, or review quota. " : `${state.error.message} `}{state.recoveryHint}</p>;
}
function VaultSection(props: VaultAndByokPanelProps) {
  const query = props.searchQuery.trim().toLowerCase();
  const filtered = query ? props.clients.filter((c) => `${c.displayName} ${c.birthDateIso} ${c.phone ?? ""}`.toLowerCase().includes(query)) : props.clients;
  const duplicates = props.candidateClient ? findDuplicateClients(props.candidateClient, props.clients) : [];
  const fs = props.fsSupport ?? detectFileSystemSupport();
  const onFilePicked = (e: ChangeEvent<HTMLInputElement>): void => { const file = e.target.files?.[0]; if (file) props.onImportFile(file); };
  return (
    <section className="ty-vp-card" aria-label="Client Vault and File Explorer">
      <h2 className="ty-vp-title">Client Vault &amp; Snapshots</h2>
      <div className="ty-vp-row"><input className="ty-touch-target ty-vp-input" type="search" aria-label="Search saved clients" placeholder="Search by name, birth date, or phone" value={props.searchQuery} onChange={(e) => props.onSearchChange(e.target.value)} /></div>
      <div className="ty-vp-row"><button type="button" className="ty-touch-target ty-vp-btn" onClick={props.onSaveClient}>Save Client</button><button type="button" className="ty-touch-target ty-vp-btn" onClick={props.onSaveSnapshot}>Save Snapshot</button><button type="button" className="ty-touch-target ty-vp-btn" onClick={props.onExportFile}>{fs.supportsFileSystemAccess ? "Export .tarayantra.json" : "Download JSON"}</button><label className="ty-touch-target ty-vp-btn">Import JSON<input className="ty-vp-sr" type="file" accept=".json,application/json" onChange={onFilePicked} /></label></div>
      <DuplicatePrompt matches={duplicates} onResolve={props.onResolveDuplicate} />
      <p className="ty-vp-muted ty-numeric">{formatClientCount(filtered.length)}</p>
      {(props.snapshots ?? []).map((s) => <div key={s.snapshotId} className="ty-vp-row"><span className="ty-vp-pill ty-numeric">{s.label} · {s.createdAtIso}</span><button type="button" className="ty-touch-target ty-vp-btn" onClick={() => props.onRestoreSnapshot(s.snapshotId)}>Restore</button></div>)}
    </section>
  );
}
function ByokFormFields(p: {
  readonly provider: ByokProvider; readonly modelMode: LlmModelMode; readonly modelId: string; readonly endpointUrl: string;
  readonly draftKey: string; readonly masked: string; readonly detectNote: string;
  readonly onProvider: (e: ChangeEvent<HTMLSelectElement>) => void; readonly onToggleMode: () => void;
  readonly onModel: (v: string) => void; readonly onEndpoint: (v: string) => void; readonly onDraftKey: (v: string) => void;
  readonly onDetect: () => void; readonly onSave: () => void; readonly onClear: () => void;
}) {
  const meta = LLM_PROVIDERS[PROVIDER_MAP[p.provider]];
  return (
    <>
      <div className="ty-vp-row"><select className="ty-touch-target ty-vp-input" style={{ flex: "0 0 190px", minWidth: 160 }} aria-label="BYOK provider" value={p.provider} onChange={p.onProvider}>{PROVIDER_LIST.map((x) => <option key={x} value={x}>{LLM_PROVIDERS[PROVIDER_MAP[x]].label}</option>)}</select><button type="button" className="ty-touch-target ty-vp-btn" aria-pressed={p.modelMode === "auto"} onClick={p.onToggleMode}>Model-Agnostic (Auto)</button><button type="button" className="ty-touch-target ty-vp-btn" onClick={p.onDetect}>Auto-Detect</button></div>
      <div className="ty-vp-row"><input className="ty-touch-target ty-vp-input" type="text" aria-label="BYOK model" placeholder={p.modelMode === "auto" ? `Optional override (auto: ${meta.defaultModel})` : meta.defaultModel} value={p.modelId} onChange={(e) => p.onModel(e.target.value)} /><input className="ty-touch-target ty-vp-input" type="url" aria-label="BYOK endpoint URL" placeholder={meta.defaultEndpoint} value={p.endpointUrl} onChange={(e) => p.onEndpoint(e.target.value)} /><input className="ty-touch-target ty-vp-input" type="password" autoComplete="off" aria-label="BYOK API key" placeholder={meta.requiresApiKey ? "Paste API key" : "Optional key / proxy token"} value={p.draftKey} onChange={(e) => p.onDraftKey(e.target.value)} /></div>
      <div className="ty-vp-row"><button type="button" className="ty-touch-target ty-vp-btn" onClick={p.onSave}>Validate &amp; Save</button><button type="button" className="ty-touch-target ty-vp-btn" onClick={p.onClear}>Clear Key</button>{p.masked ? <span className="ty-vp-pill ty-numeric" aria-label="Masked API key">Active key: {p.masked}</span> : null}</div>
      {p.detectNote ? <p className="ty-vp-pill ty-vp-ok" role="status">{p.detectNote}</p> : null}
    </>
  );
}
// Uses hydrateVerifiedJyotishPrompt (backed by buildExportBundle & hydrateJyotishPrompt) for zero-leak exports.
function ByokSection(props: VaultAndByokPanelProps) {
  const [provider, setProvider] = useState<ByokProvider>(props.byokProvider);
  const [modelMode, setModelMode] = useState<LlmModelMode>(props.byokModelMode ?? "auto");
  const meta = LLM_PROVIDERS[PROVIDER_MAP[provider]];
  const [draftKey, setDraftKey] = useState("");
  const [modelId, setModelId] = useState(props.byokModelId ?? (props.byokModelMode === "manual" ? meta.defaultModel : ""));
  const [endpointUrl, setEndpointUrl] = useState(props.byokEndpointUrl ?? meta.defaultEndpoint);
  const [detectNote, setDetectNote] = useState("");
  const [toast, setToast] = useState<CopyToastState>({ status: "IDLE" });
  const lang: Language = props.language ?? props.clientJson?.language ?? props.clientJson?.chart?.input?.language ?? "en";
  const exportInput = buildExportInput(props);
  const preview = hydrateVerifiedJyotishPrompt(exportInput, props.activeDate, lang);
  const previewText = preview.ok ? preview.prompt : getExportPreviewFallback(preview, lang);
  const onProvider = (e: ChangeEvent<HTMLSelectElement>): void => { const next = parseProvider(e.target.value); const nextMeta = LLM_PROVIDERS[PROVIDER_MAP[next]]; setProvider(next); setModelId(modelMode === "manual" ? nextMeta.defaultModel : ""); setEndpointUrl(nextMeta.defaultEndpoint); setDetectNote(""); };
  const onDetect = (): void => { void discoverAvailableModels({ provider: PROVIDER_MAP[provider], endpointUrl: endpointUrl.trim(), apiKey: draftKey.trim(), modelMode: "auto" }).then((r) => { setModelId(r.selectedModel); setDetectNote(r.source === "discovered" ? `Detected: ${r.selectedModel} (${r.models.length} model(s))` : `Using fallback: ${r.selectedModel}`); }); };
  const onCopy = (): void => {
    const check = hydrateVerifiedJyotishPrompt(exportInput, props.activeDate, lang);
    if (!check.ok) { setToast({ status: "WARNING", message: getExportToastMessage(check, lang) }); return; }
    props.onCopyPrompt(); void navigator?.clipboard?.writeText(check.prompt);
    setToast({ status: "SUCCESS", message: getExportToastMessage({ ok: true, bundle: check.bundle, json: check.json, warnings: check.warnings }, lang) });
  };
  const onSave = (): void => { props.onSaveByok(provider, draftKey, { modelId: modelId.trim(), modelMode, endpointUrl: endpointUrl.trim() }); setDraftKey(""); };
  return (
    <section id="byok-settings-panel" tabIndex={-1} className="ty-vp-card" aria-label="Interpretation and Optional AI Key">
      <h2 className="ty-vp-title">Interpretation &amp; Optional AI Key</h2>
      {props.offlineSummary ? <p className="ty-vp-pill ty-vp-ok">Local Rule Summary: {props.offlineSummary}</p> : null}
      <div className="ty-vp-row"><button type="button" className="ty-touch-target ty-vp-btn" onClick={onCopy}>Copy JSON + Prompt</button><span className="ty-vp-muted">{toast.status === "IDLE" ? "Excludes API keys and backups." : ""}</span></div>
      {toast.status !== "IDLE" ? <p className={`ty-vp-pill ${toast.status === "WARNING" ? "ty-vp-warn" : "ty-vp-ok"}`} data-export-toast={toast.status} role={toast.status === "WARNING" ? "alert" : "status"} aria-live={toast.status === "WARNING" ? "assertive" : "polite"}>{toast.message}</p> : null}
      <details><summary className="ty-vp-muted" style={{ cursor: "pointer" }}>Master Analytical Jyotish &amp; Numerology Engine</summary><pre className="ty-vp-pre">{previewText}</pre></details>
      <ol className="ty-vp-list" aria-label="Google AI Studio setup guide">{AI_STUDIO_STEPS.map((s) => <li key={s}>{s}</li>)}</ol>
      <p className="ty-vp-pill ty-vp-warn">Set a monthly billing cap in your provider console before using a cloud API key.</p>
      <ByokFormFields provider={provider} modelMode={modelMode} modelId={modelId} endpointUrl={endpointUrl} draftKey={draftKey} masked={maskApiKey(props.byokMaskedKey)} detectNote={detectNote} onProvider={onProvider} onToggleMode={() => setModelMode((m) => (m === "auto" ? "manual" : "auto"))} onModel={setModelId} onEndpoint={setEndpointUrl} onDraftKey={setDraftKey} onDetect={onDetect} onSave={onSave} onClear={props.onClearByok} />
      <ByokStatusBanner state={props.byokState} />
    </section>
  );
}
export function VaultAndByokPanel(props: VaultAndByokPanelProps) {
  return <><style>{VP_CSS}</style><div className="ty-vp"><VaultSection {...props} /><ByokSection {...props} /></div></>;
}