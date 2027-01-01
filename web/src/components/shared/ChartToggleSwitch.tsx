import type { KeyboardEvent } from "react";

export interface ChartToggleSwitchProps {
  readonly id?: string;
  readonly checked: boolean;
  readonly offLabel: string;
  readonly onLabel: string;
  readonly ariaLabel: string;
  readonly title?: string;
  readonly disabled?: boolean;
  readonly testId?: string;
  readonly onChange: (checked: boolean) => void;
}

const SWITCH_CSS = `
.ty-sw{display:inline-flex;align-items:center;gap:var(--space-2);min-height:var(--size-touch-min);padding:0 var(--space-2);border:1px solid var(--color-border-standard);border-radius:var(--radius-full);background:var(--color-surface-muted);color:var(--color-text-primary);font-family:var(--font-sans);font-size:var(--text-label);font-weight:600;cursor:pointer;line-height:var(--leading-tight);transition:opacity var(--duration-fast) var(--ease-standard)}
.ty-sw:hover:not(:disabled){border-color:var(--color-border-accent)}
.ty-sw:focus-visible{outline:var(--focus-ring-width) solid var(--color-border-accent);outline-offset:var(--focus-ring-offset)}
.ty-sw:disabled{opacity:0.5;cursor:not-allowed}
.ty-sw-lbl{white-space:nowrap;color:var(--color-text-muted);font-size:var(--text-caption);font-weight:600;transition:color var(--duration-fast) var(--ease-standard)}
.ty-sw-lbl[data-active="true"]{color:var(--color-text-accent)}
.ty-sw-track{position:relative;display:inline-flex;align-items:center;width:44px;height:24px;flex-shrink:0;border-radius:var(--radius-full);background:var(--color-surface-elevated);border:1px solid var(--color-border-standard);padding:2px;box-sizing:border-box}
.ty-sw[aria-checked="true"] .ty-sw-track{background:var(--color-brand-primary);border-color:var(--color-brand-primary)}
.ty-sw-thumb{display:block;width:18px;height:18px;border-radius:var(--radius-full);background:var(--color-text-primary);transform:translateX(0);transition:transform var(--duration-fast) var(--ease-standard);will-change:transform}
.ty-sw[aria-checked="true"] .ty-sw-thumb{background:var(--color-brand-on-primary);transform:translateX(20px)}
@media (prefers-reduced-motion:reduce){.ty-sw,.ty-sw-lbl,.ty-sw-thumb{transition:none !important}}
@media print{.ty-sw{display:none !important}}
`;

/** Tactile pill switch (>= 44px touch target, role="switch", aria-checked, OS reduced-motion safe). */
export function ChartToggleSwitch(props: ChartToggleSwitchProps) {
  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>): void => {
    if (props.disabled) return;
    if (e.key === "ArrowLeft" && props.checked) {
      e.preventDefault();
      props.onChange(false);
    } else if (e.key === "ArrowRight" && !props.checked) {
      e.preventDefault();
      props.onChange(true);
    }
  };
  return (
    <>
      <style>{SWITCH_CSS}</style>
      <button
        id={props.id}
        type="button"
        role="switch"
        aria-checked={props.checked}
        aria-label={props.ariaLabel}
        title={props.title}
        disabled={props.disabled}
        data-switch-id={props.testId}
        data-checked={props.checked ? "true" : "false"}
        className="ty-touch-target ty-sw ty-seg-opt"
        onClick={() => props.onChange(!props.checked)}
        onKeyDown={onKeyDown}
      >
        <span className="ty-sw-lbl" data-active={props.checked ? "false" : "true"}>{props.offLabel}</span>
        <span className="ty-sw-track" aria-hidden="true">
          <span className="ty-sw-thumb" />
        </span>
        <span className="ty-sw-lbl" data-active={props.checked ? "true" : "false"}>{props.onLabel}</span>
      </button>
    </>
  );
}
