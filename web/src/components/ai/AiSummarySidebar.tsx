/** Left category selector (desktop 240-260px rail, mobile <768px scrollable pill strip) for the 6 AI Summary categories. */
import type { KeyboardEvent } from "react";
import type { AiPromptModuleKey } from "../../ai-prompt-prefixes";
import { translate } from "../../i18n/i18n";
import type { Language } from "../../types/contracts";

export type AiCategoryStatus = "ready" | "cached" | "generating" | "error";

export interface AiSummaryCategoryItem {
  readonly key: AiPromptModuleKey;
  readonly labelKey: string;
  readonly status: AiCategoryStatus;
  readonly hasCustomPrefix: boolean;
}

export interface AiSummarySidebarProps {
  readonly categories: readonly AiSummaryCategoryItem[];
  readonly activeKey: AiPromptModuleKey;
  readonly language: Language;
  readonly onSelect: (key: AiPromptModuleKey) => void;
}

const SIDEBAR_CSS = `
.ty-ais-nav{display:flex;flex-direction:column;gap:var(--space-1);min-width:0;background:var(--color-surface-elevated);border:1px solid var(--color-border-standard);border-radius:var(--radius-lg);padding:var(--space-3);box-shadow:var(--shadow-elevation-2);box-sizing:border-box}
.ty-ais-nav-hd{margin:0;padding-block:0 var(--space-2);padding-inline:var(--space-2);font-size:var(--text-caption);font-weight:600;text-transform:uppercase;letter-spacing:var(--tracking-label);color:var(--color-text-muted);border-bottom:1px solid var(--color-border-subtle)}
.ty-ais-nav-list{display:flex;flex-direction:column;gap:var(--space-1);min-width:0}
.ty-ais-pill-item{display:flex;align-items:center;justify-content:space-between;gap:var(--space-2);width:100%;min-height:var(--size-touch-min);padding-block:var(--space-2);padding-inline:var(--space-3);border:1px solid transparent;border-radius:var(--radius-md);background:transparent;color:var(--color-text-muted);font-family:var(--font-sans);font-size:var(--text-body-sm);font-weight:500;text-align:start;cursor:pointer;box-sizing:border-box;transition:transform var(--duration-fast) var(--ease-standard),opacity var(--duration-fast) var(--ease-standard)}
.ty-ais-pill-item:hover{background:var(--color-surface-muted);color:var(--color-text-primary)}
.ty-ais-pill-item:focus-visible{outline:2px solid var(--color-border-accent);outline-offset:1px}
.ty-ais-pill-item[aria-selected="true"]{background:var(--color-surface-muted);border-color:var(--color-border-accent);color:var(--color-text-accent);font-weight:600}
.ty-ais-pill-lbl{min-width:0;overflow-wrap:anywhere;line-height:var(--leading-snug)}
.ty-ais-pill-meta{display:inline-flex;align-items:center;gap:var(--space-1);flex-shrink:0}
.ty-ais-dot{width:8px;height:8px;border-radius:var(--radius-full);background:var(--color-border-standard);flex-shrink:0}
.ty-ais-dot-cached{background:var(--color-success)}
.ty-ais-dot-generating{background:var(--color-brand-accent)}
.ty-ais-dot-error{background:var(--color-error)}
.ty-ais-tag{display:inline-flex;align-items:center;padding-block:1px;padding-inline:var(--space-1);border-radius:var(--radius-sm);border:1px solid var(--color-border-accent);color:var(--color-text-accent);font-size:var(--text-caption);font-weight:600;line-height:1.2}
@media (min-width:768px){.ty-ais-nav{width:100%;position:sticky;top:var(--space-4);align-self:start}}
@media (max-width:767px){
  .ty-ais-nav{padding:var(--space-2);border-radius:var(--radius-lg)}
  .ty-ais-nav-hd{display:none}
  .ty-ais-nav-list{flex-direction:row;overflow-x:auto;overscroll-behavior-x:contain;scroll-snap-type:x proximity;-webkit-overflow-scrolling:touch;gap:var(--space-2);padding-bottom:var(--space-1)}
  .ty-ais-pill-item{flex:0 0 auto;width:auto;white-space:nowrap;scroll-snap-align:start;border-color:var(--color-border-standard);background:var(--color-surface-base);border-radius:var(--radius-full);padding-inline:var(--space-4)}
  .ty-ais-pill-lbl{overflow-wrap:normal}
}
`;

const STATUS_DOT_CLASS: Readonly<Record<AiCategoryStatus, string>> = {
  ready: "ty-ais-dot",
  cached: "ty-ais-dot ty-ais-dot-cached",
  generating: "ty-ais-dot ty-ais-dot-generating",
  error: "ty-ais-dot ty-ais-dot-error",
};

const STATUS_KEY: Readonly<Record<AiCategoryStatus, string>> = {
  ready: "ai.hub.statusReady",
  cached: "ai.hub.statusCached",
  generating: "ai.hub.statusGenerating",
  error: "ai.hub.statusError",
};

function handleTabKeyDown(
  e: KeyboardEvent<HTMLButtonElement>,
  idx: number,
  categories: readonly AiSummaryCategoryItem[],
  onSelect: (key: AiPromptModuleKey) => void,
): void {
  const len = categories.length;
  if (len === 0) return;
  let nextIdx = -1;
  if (e.key === "ArrowDown" || e.key === "ArrowRight") nextIdx = (idx + 1) % len;
  else if (e.key === "ArrowUp" || e.key === "ArrowLeft") nextIdx = (idx + len - 1) % len;
  else if (e.key === "Home") nextIdx = 0;
  else if (e.key === "End") nextIdx = len - 1;
  if (nextIdx >= 0) {
    e.preventDefault();
    const target = categories[nextIdx];
    if (target) onSelect(target.key);
  }
}

function CategoryTabButton(p: {
  readonly cat: AiSummaryCategoryItem; readonly idx: number; readonly selected: boolean;
  readonly language: Language; readonly customTag: string;
  readonly categories: readonly AiSummaryCategoryItem[]; readonly onSelect: (key: AiPromptModuleKey) => void;
}) {
  const statusText = translate(STATUS_KEY[p.cat.status], p.language);
  return (
    <button
      type="button" role="tab" id={`ty-ais-tab-${p.cat.key}`} aria-selected={p.selected}
      aria-controls="ty-ais-detail-panel" tabIndex={p.selected ? 0 : -1}
      data-ai-category-tab={p.cat.key} data-category-status={p.cat.status}
      className="ty-touch-target ty-ais-pill-item"
      onClick={() => p.onSelect(p.cat.key)}
      onKeyDown={(e) => handleTabKeyDown(e, p.idx, p.categories, p.onSelect)}
    >
      <span className="ty-ais-pill-lbl">{translate(p.cat.labelKey, p.language)}</span>
      <span className="ty-ais-pill-meta">
        {p.cat.hasCustomPrefix ? <span className="ty-ais-tag">{p.customTag}</span> : null}
        <span className={STATUS_DOT_CLASS[p.cat.status]} title={statusText} aria-label={statusText} />
      </span>
    </button>
  );
}

export function AiSummarySidebar(props: AiSummarySidebarProps) {
  const { categories, activeKey, language, onSelect } = props;
  const navAria = translate("ai.hub.sidebarAria", language);
  const customTag = translate("ai.customPrefix.active", language);
  return (
    <>
      <style>{SIDEBAR_CSS}</style>
      <nav className="ty-ais-nav" data-ai-sidebar="true" lang={language} aria-label={navAria}>
        <p className="ty-ais-nav-hd">{navAria}</p>
        <div className="ty-ais-nav-list" role="tablist" aria-label={navAria} data-mobile-pill-scroll="true">
          {categories.map((cat, idx) => (
            <CategoryTabButton key={cat.key} cat={cat} idx={idx} selected={cat.key === activeKey} language={language} customTag={customTag} categories={categories} onSelect={onSelect} />
          ))}
        </div>
      </nav>
    </>
  );
}
