import { useId, useState, type KeyboardEvent } from "react";
import { translate } from "../../i18n/i18n";
import type { Language } from "../../types/contracts";

export const SHASTRIC_TERM_KEYS = [
  "lagna",
  "rashi",
  "nakshatra",
  "mahadasha",
  "antardasha",
  "mahadashaAntardasha",
  "gochara",
  "sadeSati",
  "rajju",
  "kujaDosha",
  "mulank",
  "bhagyank",
  "mulankBhagyank",
] as const;

export type ShastricTermKey = (typeof SHASTRIC_TERM_KEYS)[number];

export interface ShastricTermHintProps {
  readonly term: ShastricTermKey;
  readonly language: Language;
  readonly mode?: "tooltip" | "inline";
  readonly showPlain?: boolean;
  readonly defaultOpen?: boolean;
}

const HINT_CSS = `
.ty-hint{position:relative;display:inline-flex;align-items:center;gap:var(--space-1);flex-wrap:wrap;font-size:var(--text-caption);color:var(--color-text-muted);line-height:var(--leading-snug)}
.ty-hint-label{color:var(--color-text-primary);font-weight:600}
.ty-hint-plain{color:var(--color-text-muted);font-weight:400}
.ty-hint-btn{display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;padding:0;border-radius:var(--radius-full);border:1px solid var(--color-border-standard);background:var(--color-surface-elevated);color:var(--color-text-accent);font-size:var(--text-caption);font-weight:600;line-height:1;cursor:pointer}
.ty-hint-btn:hover,.ty-hint-btn[aria-expanded="true"]{border-color:var(--color-border-accent);background:var(--color-surface-muted)}
.ty-hint-tip{position:absolute;inset-block-start:calc(100% + var(--space-1));inset-inline-start:0;z-index:var(--z-modal);min-width:210px;max-width:280px;padding:var(--space-2) var(--space-3);border-radius:var(--radius-md);border:1px solid var(--color-border-standard);background:var(--color-surface-elevated);color:var(--color-text-primary);box-shadow:var(--shadow-elevation-3);font-size:var(--text-caption);line-height:var(--leading-normal)}
.ty-hint-inline{margin:0;color:var(--color-text-muted);font-size:var(--text-caption);line-height:var(--leading-snug)}
.ty-hint-lead{color:var(--color-text-primary);font-weight:600}
`;

interface HintViewProps {
  readonly term: ShastricTermKey; readonly label: string; readonly plain: string;
  readonly meaning: string; readonly heading: string; readonly showPlain: boolean;
}

function InlineHint(p: HintViewProps) {
  return (
    <div className="ty-hint" data-term-hint={p.term} data-hint-mode="inline">
      <span className="ty-hint-label">{p.label}</span>
      {p.showPlain ? <span className="ty-hint-plain">({p.plain})</span> : null}
      <p className="ty-hint-inline"><span className="ty-hint-lead">{p.heading}:</span> {p.meaning}</p>
    </div>
  );
}

function TooltipHint(p: HintViewProps & { readonly open: boolean; readonly tooltipId: string; readonly onToggle: () => void; readonly onKeyDown: (e: KeyboardEvent<HTMLSpanElement>) => void }) {
  return (
    <span className="ty-hint" data-term-hint={p.term} data-hint-mode="tooltip" title={`${p.label} (${p.plain}). ${p.heading}: ${p.meaning}`} onKeyDown={p.onKeyDown}>
      <span className="ty-hint-label">{p.label}</span>
      {p.showPlain ? <span className="ty-hint-plain">({p.plain})</span> : null}
      <button type="button" className="ty-hint-btn no-print" aria-label={`${p.heading}: ${p.label}`} aria-expanded={p.open} aria-controls={p.tooltipId} onClick={p.onToggle}>?</button>
      {p.open ? <span id={p.tooltipId} role="tooltip" className="ty-hint-tip"><strong className="ty-hint-lead">{p.heading}:</strong> {p.meaning}</span> : null}
    </span>
  );
}

export function ShastricTermHint(props: ShastricTermHintProps) {
  const tooltipId = useId();
  const [open, setOpen] = useState<boolean>(props.defaultOpen ?? false);
  const view: HintViewProps = {
    term: props.term,
    label: translate(`glossary.${props.term}.label`, props.language),
    plain: translate(`glossary.${props.term}.plain`, props.language),
    meaning: translate(`glossary.${props.term}.meaning`, props.language),
    heading: translate("glossary.whatThisMeans", props.language),
    showPlain: props.showPlain ?? true,
  };
  const onKeyDown = (event: KeyboardEvent<HTMLSpanElement>): void => {
    if (event.key === "Escape" && open) setOpen(false);
  };
  return (
    <><style>{HINT_CSS}</style>
      {props.mode === "inline"
        ? <InlineHint {...view} />
        : <TooltipHint {...view} open={open} tooltipId={tooltipId} onToggle={() => setOpen((prev) => !prev)} onKeyDown={onKeyDown} />}
    </>
  );
}
