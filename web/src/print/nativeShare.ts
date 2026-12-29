/** Runtime Capacitor Android PDF share bridge with Web Share File API and download fallbacks. */

export type PdfShareMode = "shared" | "downloaded" | "cancelled" | "failed";
export interface PdfShareOutcome {
  readonly mode: PdfShareMode; readonly filename: string;
  readonly file: File | null; readonly messageKey: string;
}
export interface CapacitorFilesystemPlugin {
  writeFile(options: { path: string; data: string; directory: "CACHE" }): Promise<{ uri: string }>;
}
export interface CapacitorSharePlugin {
  share(options: { title: string; files?: string[]; url?: string; dialogTitle?: string }): Promise<unknown>;
}
export interface CapacitorBridge {
  readonly isNativePlatform?: () => boolean;
  readonly getPlatform?: () => string;
  readonly Plugins?: { readonly Filesystem?: CapacitorFilesystemPlugin; readonly Share?: CapacitorSharePlugin };
}
export type WebShareNavigator = Pick<Navigator, "canShare" | "share">;
export interface SharePdfOptions {
  readonly file: File; readonly title: string; readonly bytes?: Uint8Array;
  readonly capacitor?: CapacitorBridge | null; readonly nav?: WebShareNavigator;
  readonly download?: (blob: Blob, filename: string) => boolean;
}

const BASE64_CHUNK_SIZE = 0x8000;
const CANCEL_MSG_RE = /\b(?:share\s+cancell?ed|user\s+cancell?ed)\b/i;

export function bytesToBase64(bytes: Uint8Array): string {
  const chunks: string[] = [];
  for (let i = 0; i < bytes.byteLength; i += BASE64_CHUNK_SIZE) {
    const slice = bytes.subarray(i, Math.min(i + BASE64_CHUNK_SIZE, bytes.byteLength));
    let bin = "";
    for (let j = 0; j < slice.length; j += 1) bin += String.fromCharCode(slice[j] ?? 0);
    chunks.push(bin);
  }
  return btoa(chunks.join(""));
}

export function getCapacitorBridge(override?: CapacitorBridge | null): CapacitorBridge | null {
  if (override !== undefined) return override;
  if (typeof globalThis === "undefined") return null;
  const candidate = (globalThis as { Capacitor?: unknown }).Capacitor;
  return typeof candidate === "object" && candidate !== null ? (candidate as CapacitorBridge) : null;
}

export function isNativeCapacitorAndroid(bridge?: CapacitorBridge | null): boolean {
  const resolved = getCapacitorBridge(bridge);
  return resolved?.isNativePlatform?.() === true && resolved.getPlatform?.() === "android";
}

function isShareCancelled(err: unknown): boolean {
  return err instanceof Error && (err.name === "AbortError" || CANCEL_MSG_RE.test(err.message));
}

export function triggerBlobDownload(blob: Blob, filename: string): boolean {
  if (typeof document === "undefined" || typeof URL === "undefined" || typeof URL.createObjectURL !== "function") return false;
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = filename;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  return true;
}

async function tryNativeAndroidShare(options: SharePdfOptions, bridge: CapacitorBridge): Promise<PdfShareOutcome | null> {
  if (!isNativeCapacitorAndroid(bridge)) return null;
  const fs = bridge.Plugins?.Filesystem;
  const share = bridge.Plugins?.Share;
  if (typeof fs?.writeFile !== "function" || typeof share?.share !== "function") return null;
  try {
    const raw = options.bytes ?? new Uint8Array(await options.file.arrayBuffer());
    const written = await fs.writeFile({ path: options.file.name, data: bytesToBase64(raw), directory: "CACHE" });
    await share.share({ title: options.title, files: [written.uri], dialogTitle: options.title });
    return { mode: "shared", filename: options.file.name, file: options.file, messageKey: "print.whatsappSharedPdf" };
  } catch (err) {
    return isShareCancelled(err)
      ? { mode: "cancelled", filename: options.file.name, file: options.file, messageKey: "print.whatsappShareCancelled" }
      : null;
  }
}

async function tryWebFileShare(file: File, title: string, nav?: WebShareNavigator): Promise<PdfShareOutcome | null> {
  if (!nav || typeof nav.canShare !== "function" || typeof nav.share !== "function") return null;
  if (!nav.canShare({ files: [file] })) return null;
  try {
    await nav.share({ files: [file], title });
    return { mode: "shared", filename: file.name, file, messageKey: "print.whatsappSharedPdf" };
  } catch (err) {
    return isShareCancelled(err)
      ? { mode: "cancelled", filename: file.name, file, messageKey: "print.whatsappShareCancelled" }
      : null;
  }
}

export async function sharePdfFileWithFallback(options: SharePdfOptions): Promise<PdfShareOutcome> {
  const bridge = getCapacitorBridge(options.capacitor);
  if (bridge) {
    const nativeRes = await tryNativeAndroidShare(options, bridge);
    if (nativeRes) return nativeRes;
  }
  const webRes = await tryWebFileShare(options.file, options.title, options.nav);
  if (webRes) return webRes;
  const ok = (options.download ?? triggerBlobDownload)(options.file, options.file.name);
  return { mode: ok ? "downloaded" : "failed", filename: options.file.name, file: options.file, messageKey: ok ? "print.whatsappAttachFallback" : "print.actionFailed" };
}
