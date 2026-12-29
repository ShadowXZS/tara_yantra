/// <reference types="vite/client" />
import { initSync } from "../wasm/pkg/jyotish_core";

let initialized = false;

/** Loads `jyotish_core_bg.wasm` inside Vitest without relying on `@types/node`. */
export async function loadWasmForTest(): Promise<void> {
  if (initialized) return;
  const fsModuleId = "node:fs";
  const mod: unknown = await import(/* @vite-ignore */ fsModuleId);
  if (
    typeof mod === "object" &&
    mod !== null &&
    "readFileSync" in mod &&
    typeof mod.readFileSync === "function"
  ) {
    const wasmBytes: unknown = mod.readFileSync(
      new URL("../wasm/pkg/jyotish_core_bg.wasm", import.meta.url),
    );
    if (wasmBytes instanceof Uint8Array) {
      initSync({ module: wasmBytes });
      initialized = true;
      return;
    }
  }
  throw new Error("Unable to load jyotish_core_bg.wasm for test execution.");
}

/** Reads a text file relative to `src/__tests__/` in Vitest without `@types/node`. */
export async function readTextForTest(relativePath: string): Promise<string> {
  const fsModuleId = "node:fs";
  const mod: unknown = await import(/* @vite-ignore */ fsModuleId);
  if (
    typeof mod === "object" &&
    mod !== null &&
    "readFileSync" in mod &&
    typeof mod.readFileSync === "function"
  ) {
    const out: unknown = mod.readFileSync(new URL(relativePath, import.meta.url), "utf8");
    if (typeof out === "string") return out;
  }
  throw new Error(`Unable to read test file: ${relativePath}`);
}
