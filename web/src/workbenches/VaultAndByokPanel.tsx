import { useEffect, useState, useSyncExternalStore, type ChangeEvent } from "react";
import type { SessionStorageLike } from "../ai/aiSummaryCache";
import { runBatchAiSummaries, type BatchItemStatus, type BatchRunState } from "../ai/batchSummaryRunner";
import { LLM_PROVIDERS, validateLlmConfig, type LlmModelMode, type LlmProviderId } from "../ai/llmClient";
import { translate } from "../i18n/i18n";
import { PrintReportSheet, type PrintPresetId } from "../print/PrintReportSheet";
import { downloadReportPdf, shareReportPdfOnWhatsApp, type ChartLayout, type PdfReportPayload, type PdfShareResult } from "../print/pdfExport";
import { getExportPreviewFallback, getExportToastMessage } from "../prompts/buildExportBundle";
import { hydrateVerifiedJyotishPrompt, type JyotishClientJsonInput } from "../prompts/masterJyotishPrompt";
import { getActiveExportFallback } from "../state/consultationStore";
import { detectFileSystemSupport, type FileSystemSupport } from "../storage/fileExplorer";
import { getActiveByokConfig, getByokRevision, getClinicLetterhead, isByokConfigured, maskApiKey, subscribeByokConfig, type ClinicLetterheadPrefs, type StorageLike } from "../storage/localPrefs";
import { findDuplicateClients, type DuplicateMatch, type VaultClientRecord } from "../storage/vaultDb";
import type { Language } from "../types/contracts";
import type { ByokRequestState } from "../types/state";

export type ByokProvider = "Gemini" | "OpenAI" | "Anthropic" | "OpenRouter" | "Ollama";
export interface ByokSaveOptions { readonly modelId?: string; readonly discoveredModel?: string; readonly isValidated?: boolean; readonly modelMode?: LlmModelMode; readonly endpointUrl?: string; }
export interface SnapshotItem { readonly snapshotId: string; readonly label: string; readonly createdAtIso: string; }
type CopyToastState = { readonly status: "IDLE" } | { readonly status: "SUCCESS"; readonly message: string } | { readonly status: "WARNING"; readonly message: string };
type ShareToastState = { readonly mode: "IDLE" } | { readonly mode: PdfShareResult["mode"]; readonly message: string };
export interface VaultAndByokPanelProps {
  readonly clients: readonly VaultClientRecord[]; readonly searchQuery: string;
  readonly candidateClient?: VaultClientRecord | null; readonly snapshots?: readonly SnapshotItem[];
  readonly fsSupport?: FileSystemSupport; readonly offlineSummary: string;
  readonly byokProvider: ByokProvider; readonly byokModelMode?: LlmModelMode; readonly byokModelId?: string; readonly byokEndpointUrl?: string;
  readonly byokMaskedKey: string; readonly byokState: ByokRequestState; readonly aiConfigured?: boolean;
  readonly batchState?: BatchRunState | null; readonly storage?: StorageLike | null; readonly sessionStorage?: SessionStorageLike | null;
  readonly clientJson?: JyotishClientJsonInput | null; readonly activeDate?: string; readonly language?: Language;
  readonly letterhead?: ClinicLetterheadPrefs; readonly chartLayout?: ChartLayout; readonly preset?: PrintPresetId;
  readonly verificationUrl?: string; readonly aiSummary?: string | null;
  readonly onSearchChange: (q: string) => void; readonly onSaveClient: () => void;
  readonly onResolveDuplicate: (mode: "update_existing" | "save_as_new", targetClientId?: string) => void;
  readonly onSaveSnapshot: () => void; readonly onRestoreSnapshot: (snapshotId: string) => void;
  readonly onExportFile: () => void; readonly onImportFile: (file?: File) => void; readonly onCopyPrompt: () => void;
  readonly onSaveByok: (provider: ByokProvider, rawApiKey: string, options?: ByokSaveOptions) => void;
  readonly onClearByok: () => void; readonly onGenerateAll?: () => void; readonly onSharePdfWhatsApp?: (result: PdfShareResult) => void;
}
const PROVIDER_MAP: Record<ByokProvider, LlmProviderId> = { Gemini: "gemini", OpenAI: "openai", Anthropic: "anthropic", OpenRouter: "openrouter", Ollama: "ollama" };
const PROVIDER_LIST: readonly ByokProvider[] = ["Gemini", "OpenAI", "Anthropic", "OpenRouter", "Ollama"];
const AI_STUDIO_STEPS: readonly string[] = ["Create an API key in your provider console (e.g., Google AI Studio) and set a billing cap.", "Paste your key or local Ollama endpoint below and click Validate & Save."];
const STATUS_CLASS: Record<BatchItemStatus, string> = { Queued: "ty-vp-pill", Generating: "ty-vp-pill ty-vp-warn", Done: "ty-vp-pill ty-vp-ok", Skipped: "ty-vp-pill ty-vp-muted", Error: "ty-vp-pill ty-vp-err" };
const VP_CSS = `.ty-vp{display:grid;gap:var(--space-4);font-family:var(--font-sans);color:var(--color-text-primary);min-width:0}@media (min-width:900px){.ty-vp{grid-template-columns:repeat(2,minmax(0,1fr));align-items:start}.ty-vp-full{grid-column:1 / -1}}.ty-vp-card{background:var(--color-surface-elevated);border:1px solid var(--color-border-standard);border-radius:var(--radius-lg);padding:var(--space-4);display:grid;gap:var(--space-3);box-shadow:var(--shadow-elevation-2);min-width:0}.ty-vp-card:focus-visible{outline:2px solid var(--color-brand-primary);outline-offset:2px}.ty-vp-title{margin:0;font-size:var(--text-h3);font-weight:600}.ty-vp-row{display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-2)}.ty-vp-pill{display:inline-flex;align-items:center;padding-block:var(--space-1);padding-inline:var(--space-2);border-radius:var(--radius-sm);border:1px solid var(--color-border-standard);background:var(--color-surface-muted);font-size:var(--text-caption);font-weight:500;max-width:100%;overflow-wrap:anywhere}.ty-vp-warn{border-color:var(--color-warning-text);color:var(--color-warning-text);background:var(--color-surface-elevated)}.ty-vp-err{border-color:var(--color-error-text);color:var(--color-error-text);background:var(--color-surface-elevated)}.ty-vp-ok{border-color:var(--color-success-text);color:var(--color-success-text);background:var(--color-surface-elevated)}.ty-vp-btn{display:inline-flex;align-items:center;justify-content:center;padding-block:0;padding-inline:var(--space-3);border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-elevated);color:var(--color-text-primary);font-size:var(--text-label);font-weight:500;cursor:pointer}.ty-vp-btn:hover:not(:disabled){border-color:var(--color-border-accent)}.ty-vp-btn:disabled{opacity:0.55;cursor:not-allowed}.ty-vp-btn-primary{border-color:var(--color-brand-primary);background:var(--color-brand-primary);color:var(--color-brand-on-primary);font-weight:600}.ty-vp-btn-primary:hover:not(:disabled){background:var(--color-brand-primary-hover);border-color:var(--color-brand-primary-hover)}.ty-vp-input{padding-block:0;padding-inline:var(--space-3);border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-elevated);color:var(--color-text-primary);font-size:var(--text-body-sm);min-width:180px;flex:1 1 180px}.ty-vp-pre{margin:0;padding:var(--space-3);border:1px solid var(--color-border-subtle);border-radius:var(--radius-md);background:var(--color-surface-base);font-size:var(--text-caption);white-space:pre-wrap;overflow-wrap:anywhere;max-height:180px;overflow:auto}.ty-vp-list{margin:0;padding-inline-start:var(--space-5);display:grid;gap:var(--space-1);font-size:var(--text-caption);color:var(--color-text-muted)}.ty-vp-batch{list-style:none;margin:0;padding:0;display:grid;gap:var(--space-1)}.ty-vp-batch-item{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--space-2);font-size:var(--text-caption)}.ty-vp-muted{margin:0;color:var(--color-text-muted);font-size:var(--text-caption)}.ty-vp-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}`;
const formatClientCount = (n: number, lang: Language): string => (n === 1 ? translate("ui.clientCountOne", lang) : translate("ui.clientCountMany", lang, { count: n }));
const parseProvider = (val: string): ByokProvider => PROVIDER_LIST.find((p) => p === val) ?? "Gemini";
const resolveLang = (p: VaultAndByokPanelProps): Language => p.language ?? p.clientJson?.language ?? p.clientJson?.chart?.input?.language ?? "en";
const buildExportInput = (p: VaultAndByokPanelProps): JyotishClientJsonInput | null => {
  const fb = p.candidateClient ?? p.clients[0] ?? null;
  if (!p.clientJson) return fb ? { client: fb } : (getActiveExportFallback() as JyotishClientJsonInput | null);
  const merged = p.clientJson.client ? (fb ? { ...fb, ...p.clientJson.client } : p.clientJson.client) : (p.clientJson.activeClient ?? fb ?? null);
  return merged ? { ...p.clientJson, client: merged } : p.clientJson;
};
function DuplicatePrompt(p: { readonly lang: Language; readonly matches: readonly DuplicateMatch[]; readonly onResolve: VaultAndByokPanelProps["onResolveDuplicate"] }) {
  const first = p.matches[0]; if (!first) return null;
  return <div className="ty-vp-card" role="alert" aria-label={translate("ui.updateExisting", p.lang)}><p className="ty-vp-pill ty-vp-warn">{translate("ui.duplicateFound", p.lang, { reason: first.reason, name: first.client.displayName, dob: first.client.birthDateIso })}</p><div className="ty-vp-row"><button type="button" className="ty-touch-target ty-vp-btn" onClick={() => p.onResolve("update_existing", first.client.clientId)}>{translate("ui.updateExisting", p.lang)}</button><button type="button" className="ty-touch-target ty-vp-btn" onClick={() => p.onResolve("save_as_new")}>{translate("ui.saveAsNew", p.lang)}</button></div></div>;
}
function ByokStatusBanner(p: { readonly state: ByokRequestState; readonly lang: Language }) {
  const { state, lang } = p;
  if (state.status === "IDLE") return <p className="ty-vp-muted">{translate("ui.byokIdle", lang)}</p>;
  if (state.status === "INITIALIZING" || state.status === "PROCESSING") return <p className="ty-vp-pill" role="status">{translate("ui.byokLoading", lang)}</p>;
  if (state.status === "SUCCESS") return <p className="ty-vp-pill ty-vp-ok" role="status">{translate("ui.byokValid", lang, { model: state.data.modelId })}</p>;
  const is429 = state.error.code === "RateLimited" || state.error.message.includes("429");
  return <p className="ty-vp-pill ty-vp-err" role="alert">{is429 ? `${translate("ui.byok429", lang)} ` : `${state.error.message} `}{state.recoveryHint}</p>;
}
function BatchSummarySection(p: { readonly lang: Language; readonly configured: boolean; readonly state: BatchRunState | null; readonly onRun: () => void }) {
  const busy = p.state?.status === "PROCESSING";
  return <div style={{ display: "grid", gap: "var(--space-2)" }}><div className="ty-vp-row"><button type="button" data-action="generate-all-ai-summaries" className="ty-touch-target ty-vp-btn ty-vp-btn-primary" disabled={!p.configured || busy} onClick={p.onRun}>{translate("ai.generateAllSummaries", p.lang)}</button>{!p.configured ? <span className="ty-vp-muted" role="note">{translate("ai.updateKeyToGenerateAll", p.lang)}</span> : null}</div>{p.state?.items.length ? <ul className="ty-vp-batch" data-batch-status-list="true" role="status" aria-live="polite" aria-label={translate("ai.batchStatusAria", p.lang)}>{p.state.items.map((it) => <li key={it.moduleId} className="ty-vp-batch-item" data-batch-module={it.moduleId} data-batch-status={it.status}><span>{translate(`ai.batchModules.${it.moduleId}`, p.lang)}</span><span className="ty-vp-row"><span className={STATUS_CLASS[it.status]}>{translate(`ai.batchStatus.${it.status}`, p.lang)}</span>{it.message ? <span className="ty-vp-muted">{it.message}</span> : null}</span></li>)}</ul> : null}</div>;
}
function VaultSection(props: VaultAndByokPanelProps) {
  const lang = resolveLang(props); const query = props.searchQuery.trim().toLowerCase();
  const filtered = query ? props.clients.filter((c) => `${c.displayName} ${c.birthDateIso} ${c.phone ?? ""}`.toLowerCase().includes(query)) : props.clients;
  const duplicates = props.candidateClient ? findDuplicateClients(props.candidateClient, props.clients) : [];
  const fs = props.fsSupport ?? detectFileSystemSupport();
  const onFilePicked = (e: ChangeEvent<HTMLInputElement>): void => { const file = e.target.files?.[0]; if (file) props.onImportFile(file); };
  const activeLabel = (props.clientJson?.client?.fullName ?? props.clientJson?.client?.displayName ?? "").trim();
  return (
    <section className="ty-vp-card" lang={lang} aria-label={translate("ui.vaultTitle", lang)}>
      <div className="ty-vp-row" style={{ justifyContent: "space-between" }}><h2 className="ty-vp-title">{translate("ui.vaultTitle", lang)}</h2>{activeLabel ? <span className="ty-vp-pill">{activeLabel}</span> : null}</div>
      <div className="ty-vp-row"><input className="ty-touch-target ty-vp-input" type="search" aria-label={translate("ui.searchClients", lang)} placeholder={translate("ui.searchClients", lang)} value={props.searchQuery} onChange={(e) => props.onSearchChange(e.target.value)} /></div>
      <div className="ty-vp-row"><button type="button" className="ty-touch-target ty-vp-btn" onClick={props.onSaveClient}>{translate("ui.saveClient", lang)}</button><button type="button" className="ty-touch-target ty-vp-btn" onClick={props.onSaveSnapshot}>{translate("ui.saveSnapshot", lang)}</button><button type="button" className="ty-touch-target ty-vp-btn" onClick={props.onExportFile}>{fs.supportsFileSystemAccess ? "Export .tarayantra.json" : translate("ui.exportJson", lang)}</button><label className="ty-touch-target ty-vp-btn">{translate("ui.importJson", lang)}<input className="ty-vp-sr" type="file" accept=".json,application/json" onChange={onFilePicked} /></label></div>
      <DuplicatePrompt lang={lang} matches={duplicates} onResolve={props.onResolveDuplicate} />
      <p className="ty-vp-muted ty-numeric">{formatClientCount(filtered.length, lang)}</p>
      {(props.snapshots ?? []).map((s) => <div key={s.snapshotId} className="ty-vp-row"><span className="ty-vp-pill ty-numeric">{s.label} · {s.createdAtIso}</span><button type="button" className="ty-touch-target ty-vp-btn" onClick={() => props.onRestoreSnapshot(s.snapshotId)}>{translate("ui.restore", lang)}</button></div>)}
    </section>
  );
}
function ByokFormFields(p: { readonly lang: Language; readonly provider: ByokProvider; readonly endpointUrl: string; readonly draftKey: string; readonly masked: string; readonly onProvider: (e: ChangeEvent<HTMLSelectElement>) => void; readonly onEndpoint: (v: string) => void; readonly onDraftKey: (v: string) => void; readonly onSave: () => void; readonly onClear: () => void }) {
  const meta = LLM_PROVIDERS[PROVIDER_MAP[p.provider]];
  return <><div className="ty-vp-row"><select className="ty-touch-target ty-vp-input" style={{ flex: "0 0 190px", minWidth: 160 }} aria-label="BYOK provider" value={p.provider} onChange={p.onProvider}>{PROVIDER_LIST.map((x) => <option key={x} value={x}>{LLM_PROVIDERS[PROVIDER_MAP[x]].label}</option>)}</select><input className="ty-touch-target ty-vp-input" type="url" aria-label="BYOK endpoint URL" placeholder={meta.defaultEndpoint} value={p.endpointUrl} onChange={(e) => p.onEndpoint(e.target.value)} /></div><div className="ty-vp-row"><input className="ty-touch-target ty-vp-input" type="password" autoComplete="off" aria-label="BYOK API key" placeholder={translate(meta.requiresApiKey ? "ui.pasteKey" : "ui.optionalKey", p.lang)} value={p.draftKey} onChange={(e) => p.onDraftKey(e.target.value)} /></div><div className="ty-vp-row"><button type="button" className="ty-touch-target ty-vp-btn ty-vp-btn-primary" onClick={p.onSave}>{translate("ui.validateSave", p.lang)}</button><button type="button" className="ty-touch-target ty-vp-btn" onClick={p.onClear}>{translate("ui.clearKey", p.lang)}</button>{p.masked ? <span className="ty-vp-pill ty-numeric" aria-label="Masked API key">{translate("ui.activeKey", p.lang, { masked: p.masked })}</span> : null}</div></>;
}
function ByokSection(props: VaultAndByokPanelProps) {
  useSyncExternalStore(subscribeByokConfig, getByokRevision, getByokRevision);
  const [provider, setProvider] = useState<ByokProvider>(props.byokProvider);
  const [endpointUrl, setEndpointUrl] = useState(props.byokEndpointUrl ?? LLM_PROVIDERS[PROVIDER_MAP[provider]].defaultEndpoint);
  const [draftKey, setDraftKey] = useState(""); const [localState, setLocalState] = useState<ByokRequestState | null>(null);
  const [localBatch, setLocalBatch] = useState<BatchRunState | null>(null); const [toast, setToast] = useState<CopyToastState>({ status: "IDLE" });
  useEffect(() => { setProvider(props.byokProvider); setEndpointUrl(props.byokEndpointUrl ?? LLM_PROVIDERS[PROVIDER_MAP[props.byokProvider]].defaultEndpoint); }, [props.byokProvider, props.byokEndpointUrl]);
  const lang = resolveLang(props); const exportInput = buildExportInput(props);
  const preview = hydrateVerifiedJyotishPrompt(exportInput, props.activeDate, lang);
  const previewText = preview.ok ? preview.prompt : getExportPreviewFallback(preview, lang);
  const configured = props.aiConfigured ?? (isByokConfigured(getActiveByokConfig(props.storage)) || (localState ?? props.byokState).status === "SUCCESS" || Boolean(maskApiKey(props.byokMaskedKey)));
  const onProvider = (e: ChangeEvent<HTMLSelectElement>): void => { const next = parseProvider(e.target.value); setProvider(next); setEndpointUrl(LLM_PROVIDERS[PROVIDER_MAP[next]].defaultEndpoint); setLocalState(null); };
  const onCopy = (): void => { const check = hydrateVerifiedJyotishPrompt(exportInput, props.activeDate, lang); if (!check.ok) { setToast({ status: "WARNING", message: getExportToastMessage(check, lang) }); return; } props.onCopyPrompt(); void Promise.resolve(navigator?.clipboard?.writeText(check.prompt)).catch(() => undefined); setToast({ status: "SUCCESS", message: getExportToastMessage({ ok: true, bundle: check.bundle, json: check.json, warnings: check.warnings }, lang) }); };
  const onSave = (): void => { const key = draftKey.trim(); const ep = endpointUrl.trim(); setLocalState({ status: "PROCESSING", progress: "Validating…", startedAtMs: Date.now() }); void validateLlmConfig({ provider: PROVIDER_MAP[provider], endpointUrl: ep, apiKey: key }).then((res) => { setLocalState(res); if (res.status === "SUCCESS") { props.onSaveByok(provider, key, { modelId: res.data.modelId, discoveredModel: res.data.modelId, isValidated: true, endpointUrl: ep }); setDraftKey(""); } }); };
  const onClear = (): void => { setLocalState(null); setLocalBatch(null); setDraftKey(""); setEndpointUrl(LLM_PROVIDERS[PROVIDER_MAP[provider]].defaultEndpoint); props.onClearByok(); };
  const onRunAll = (): void => { if (!configured) return; if (props.onGenerateAll) { props.onGenerateAll(); return; } void runBatchAiSummaries({ clientJson: exportInput, ...(props.activeDate ? { activeDate: props.activeDate } : {}), language: lang, ...(props.storage !== undefined ? { storage: props.storage } : {}), ...(props.sessionStorage !== undefined ? { sessionStorage: props.sessionStorage } : {}), onProgress: setLocalBatch }); };
  return (
    <section id="byok-settings-panel" tabIndex={-1} className="ty-vp-card" lang={lang} aria-label={translate("ui.byokTitle", lang)}>
      <h2 className="ty-vp-title">{translate("ui.byokTitle", lang)}</h2>
      {props.offlineSummary ? <p className="ty-vp-pill ty-vp-ok">{props.offlineSummary}</p> : null}
      <div className="ty-vp-row"><button type="button" className="ty-touch-target ty-vp-btn" onClick={onCopy}>{translate("ui.copyJsonPrompt", lang)}</button><span className="ty-vp-muted">{toast.status === "IDLE" ? translate("ui.excludeSecrets", lang) : ""}</span></div>
      {toast.status !== "IDLE" ? <p className={`ty-vp-pill ${toast.status === "WARNING" ? "ty-vp-warn" : "ty-vp-ok"}`} data-export-toast={toast.status} role={toast.status === "WARNING" ? "alert" : "status"} aria-live={toast.status === "WARNING" ? "assertive" : "polite"}>{toast.message}</p> : null}
      <details><summary className="ty-vp-muted" style={{ cursor: "pointer" }}>{translate("ui.promptTitle", lang)}</summary><pre className="ty-vp-pre">{previewText}</pre></details>
      {lang === "en" ? <ol className="ty-vp-list" aria-label="BYOK setup guide">{AI_STUDIO_STEPS.map((s) => <li key={s}>{s}</li>)}</ol> : null}
      <ByokFormFields lang={lang} provider={provider} endpointUrl={endpointUrl} draftKey={draftKey} masked={maskApiKey(props.byokMaskedKey)} onProvider={onProvider} onEndpoint={setEndpointUrl} onDraftKey={setDraftKey} onSave={onSave} onClear={onClear} />
      <ByokStatusBanner lang={lang} state={localState ?? props.byokState} />
      <BatchSummarySection lang={lang} configured={configured} state={props.batchState ?? localBatch} onRun={onRunAll} />
    </section>
  );
}
function ExportPreviewSection(props: VaultAndByokPanelProps) {
  const [shareToast, setShareToast] = useState<ShareToastState>({ mode: "IDLE" });
  const lang = resolveLang(props); const exportInput = buildExportInput(props);
  const lh = props.letterhead ?? getClinicLetterhead(props.storage);
  const preset: PrintPresetId = props.preset ?? "single_kundali";
  const layout: ChartLayout = props.chartLayout ?? "south";
  const rawChart = exportInput?.chart ?? undefined;
  const chart = rawChart ? { ...rawChart, input: { ...rawChart.input, clientId: translate("app.name", lang) } } : undefined;
  const activeCfg = getActiveByokConfig(props.storage);
  const aiConf = props.aiConfigured ?? (isByokConfigured(activeCfg) || props.byokState.status === "SUCCESS" || Boolean(maskApiKey(props.byokMaskedKey)));
  const title = lh.clinicName || translate("app.name", lang);
  const presetLbl = translate(preset === "single_kundali" ? "ui.pdfPresetClinic" : preset === "vivaha_milan" ? "ui.pdfPresetMatch" : preset === "kutumba_summary" ? "ui.pdfPresetKutumba" : "ui.pdfPresetMuhurta", lang);
  const pdfPayload: PdfReportPayload = { title, subtitle: presetLbl, language: lang, preset, clinicLine: lh.clinicName || translate("app.name", lang), chartLayout: layout, aiConfigured: aiConf, aiSummary: props.aiSummary ?? null, lines: [], ...(chart ? { chart } : {}) };
  const onDownload = (): void => { const ok = downloadReportPdf(pdfPayload); setShareToast({ mode: ok ? "downloaded" : "failed", message: translate(ok ? "print.pdfDownloaded" : "print.actionFailed", lang) }); };
  const onWhatsApp = (): void => { void shareReportPdfOnWhatsApp(pdfPayload).then((res) => { setShareToast({ mode: res.mode, message: translate(res.messageKey, lang) }); props.onSharePdfWhatsApp?.(res); }); };
  return (
    <section className="ty-vp-card ty-vp-full" lang={lang} aria-label={translate("print.a4PreviewTitle", lang)}>
      <div className="ty-vp-row" style={{ justifyContent: "space-between" }}><h2 className="ty-vp-title">{translate("print.a4PreviewTitle", lang)}</h2><div className="ty-vp-row"><button type="button" data-action="download-pdf-report" className="ty-touch-target ty-vp-btn ty-vp-btn-primary" onClick={onDownload}>{translate("print.downloadPdf", lang)}</button><button type="button" data-action="share-pdf-whatsapp" className="ty-touch-target ty-vp-btn" onClick={onWhatsApp}>{translate("print.shareWhatsapp", lang)}</button></div></div>
      {shareToast.mode !== "IDLE" ? <p className={`ty-vp-pill ${shareToast.mode === "failed" ? "ty-vp-err" : shareToast.mode === "downloaded" ? "ty-vp-warn" : "ty-vp-ok"}`} data-whatsapp-share-toast={shareToast.mode} role="status" aria-live="polite">{shareToast.message}</p> : null}
      <PrintReportSheet preset={preset} language={lang} title={title} letterhead={lh} showLetterhead fitToContainer verificationUrl={props.verificationUrl ?? "https://tarayantra.local"} chartLayout={layout} aiConfigured={aiConf} aiSummary={props.aiSummary ?? null} {...(props.storage !== undefined ? { storage: props.storage } : {})} {...(chart ? { chart } : {})} />
    </section>
  );
}
export function VaultAndByokPanel(props: VaultAndByokPanelProps) {
  return <><style>{VP_CSS}</style><div className="ty-vp"><VaultSection {...props} /><ByokSection {...props} /><ExportPreviewSection {...props} /></div></>;
}
