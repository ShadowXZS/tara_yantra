import { useEffect, useState } from "react";
import { translate } from "../i18n/i18n";
import { saveActiveLanguage, saveReduceMotionPreference, type StorageLike } from "../storage/localPrefs";
import type { Language } from "../types/contracts";
import type { ReduceMotionPreference } from "../types/storage";

export type SidebarPageId = "chart" | "milan" | "kutumba" | "numerology" | "panchang" | "prashna" | "vault";

export const SIDEBAR_PAGES: ReadonlyArray<{ readonly id: SidebarPageId; readonly label: string }> = [
  { id: "chart", label: "Kundali / Chart" },
  { id: "milan", label: "Marriage Match (Vivaha Milan)" },
  { id: "kutumba", label: "Family Reading (Kutumba)" },
  { id: "numerology", label: "Numerology" },
  { id: "panchang", label: "Panchang & Muhurta" },
  { id: "prashna", label: "Prashna & Rectify" },
  { id: "vault", label: "Vault & Export" },
];

export interface SidebarNavProps {
  readonly activePage: SidebarPageId;
  readonly language: Language;
  readonly reduceMotion: ReduceMotionPreference;
  readonly clientName?: string;
  readonly storage?: StorageLike | null;
  readonly onNavigatePage: (page: SidebarPageId) => void;
  readonly onReduceMotionChange: (next: ReduceMotionPreference) => void;
  readonly onLanguageChange?: (next: Language) => void;
  readonly onEditClient?: () => void;
}

const SIDEBAR_CSS = `
.ty-sb{background:var(--color-surface-elevated);border-right:1px solid var(--color-border-standard);color:var(--color-text-primary);font-family:var(--font-sans);display:flex;flex-direction:column;gap:var(--space-4);padding:var(--space-4);box-sizing:border-box}
.ty-sb-brand{display:flex;align-items:center;gap:var(--space-3);min-width:0}
.ty-sb-logo{width:40px;height:40px;display:block;flex-shrink:0}
.ty-sb-title{margin:0;font-size:var(--text-h1);font-weight:700;line-height:var(--leading-tight);letter-spacing:var(--tracking-tight);color:var(--color-text-primary)}
.ty-sb-menu-btn{display:none;margin-left:auto;padding:0 var(--space-3);border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-base);color:var(--color-text-primary);font-size:var(--text-label);font-weight:600;cursor:pointer}
.ty-sb-nav{display:grid;gap:var(--space-1)}
.ty-sb-link{width:100%;text-align:left;padding:0 var(--space-3);border:1px solid transparent;border-radius:var(--radius-md);background:transparent;color:var(--color-text-muted);font-size:var(--text-body-sm);font-weight:500;cursor:pointer;display:flex;align-items:center}
.ty-sb-link:hover{background:var(--color-surface-muted);color:var(--color-text-primary)}
.ty-sb-link[aria-current="page"]{background:var(--color-surface-muted);border-color:var(--color-border-accent);color:var(--color-text-accent);font-weight:600}
.ty-sb-foot{margin-top:auto;display:grid;gap:var(--space-2);padding-top:var(--space-3);border-top:1px solid var(--color-border-subtle)}
.ty-sb-client{margin:0;font-size:var(--text-caption);color:var(--color-text-muted);overflow-wrap:anywhere}
.ty-sb-ctl{width:100%;border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-base);color:var(--color-text-primary);padding:0 var(--space-3);font-size:var(--text-label);font-weight:500;cursor:pointer;text-align:center}
.ty-sb-ctl[aria-pressed="true"]{border-color:var(--color-border-accent);color:var(--color-text-accent)}
@media (min-width:768px){.ty-sb{width:264px;min-width:264px;position:sticky;top:0;height:100dvh;overflow-y:auto}}
@media (max-width:767px){.ty-sb{border-right:0;border-bottom:1px solid var(--color-border-standard);padding:var(--space-3)}.ty-sb-menu-btn{display:inline-flex;align-items:center}.ty-sb[data-mobile-open="false"] .ty-sb-nav,.ty-sb[data-mobile-open="false"] .ty-sb-foot{display:none}}
`;

function syncMotionDataset(isReduced: boolean): void {
  if (typeof document === "undefined") return;
  document.documentElement.dataset["motion"] = isReduced ? "reduce" : "active";
}

function NavItems(p: { readonly activePage: SidebarPageId; readonly onPick: (id: SidebarPageId) => void }) {
  return (
    <nav className="ty-sb-nav no-print" aria-label="Primary navigation">
      {SIDEBAR_PAGES.map((item) => (
        <button
          key={item.id}
          type="button"
          className="ty-touch-target ty-sb-link"
          aria-current={p.activePage === item.id ? "page" : undefined}
          onClick={() => p.onPick(item.id)}
        >
          {item.label}
        </button>
      ))}
    </nav>
  );
}

function SidebarControls(p: { readonly props: SidebarNavProps; readonly isReduced: boolean; readonly onToggleMotion: () => void; readonly onPickLang: (v: string) => void }) {
  return (
    <div className="ty-sb-foot">
      {p.props.clientName ? <p className="ty-sb-client">{`Active: ${p.props.clientName}`}</p> : null}
      {p.props.onEditClient ? <button type="button" className="ty-touch-target ty-sb-ctl" onClick={p.props.onEditClient}>New / Edit Client</button> : null}
      <select className="ty-touch-target ty-sb-ctl" aria-label={translate("app.languageLabel", p.props.language)} value={p.props.language} onChange={(e) => p.onPickLang(e.target.value)}><option value="en">EN</option><option value="kn">ಕನ್ನಡ</option><option value="hi">हिन्दी</option></select>
      <button type="button" className="ty-touch-target ty-sb-ctl" aria-pressed={p.isReduced} onClick={p.onToggleMotion}>{p.isReduced ? "Resume motion" : "Reduce motion"}</button>
    </div>
  );
}

export function SidebarNav(props: SidebarNavProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const isReduced = props.reduceMotion === "reduce";
  const appName = translate("app.name", props.language);
  useEffect(() => { syncMotionDataset(isReduced); }, [isReduced]);
  const onToggleMotion = (): void => { const next: ReduceMotionPreference = isReduced ? "no-preference" : "reduce"; saveReduceMotionPreference(next, props.storage); props.onReduceMotionChange(next); };
  const onPickLang = (val: string): void => { if (val === "en" || val === "kn" || val === "hi") { saveActiveLanguage(val, props.storage); props.onLanguageChange?.(val); } };
  const onPickPage = (page: SidebarPageId): void => { props.onNavigatePage(page); setMobileOpen(false); };
  return (
    <><style>{SIDEBAR_CSS}</style>
      <aside className="ty-sb no-print" data-mobile-open={mobileOpen ? "true" : "false"} aria-label="Tara Yantra navigation">
        <div className="ty-sb-brand">
          <img src="/logo.svg" alt={appName} width="40" height="40" className="ty-sb-logo" />
          <h1 className="ty-sb-title">{appName}</h1>
          <button type="button" className="ty-touch-target ty-sb-menu-btn" aria-expanded={mobileOpen} onClick={() => setMobileOpen((v) => !v)}>{mobileOpen ? "Close" : "Menu"}</button>
        </div>
        <NavItems activePage={props.activePage} onPick={onPickPage} />
        <SidebarControls props={props} isReduced={isReduced} onToggleMotion={onToggleMotion} onPickLang={onPickLang} />
      </aside>
    </>
  );
}
