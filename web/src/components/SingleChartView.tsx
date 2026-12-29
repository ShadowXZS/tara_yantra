import { NorthIndianChart } from "./NorthIndianChart";
import { SouthIndianChart, type FamilyChartMarker } from "./SouthIndianChart";
import type { ChartOutput, GrahaId, Language } from "../types/contracts";

export type ChartLayoutStyle = "south" | "north";
export interface SingleChartViewProps {
  readonly chart: ChartOutput; readonly language: Language; readonly layout: ChartLayoutStyle;
  readonly selectedHouseNumber: number | null; readonly selectedGraha?: GrahaId | null;
  readonly familyMarkers?: readonly FamilyChartMarker[];
  readonly chalitSignByGraha?: Readonly<Partial<Record<GrahaId, number>>>;
  readonly motionReduced?: boolean; readonly onLayoutChange: (next: ChartLayoutStyle) => void;
  readonly onSelectHouse: (houseNumber: number) => void; readonly onSelectGraha?: (graha: GrahaId) => void;
}

const VIEW_CSS = `.ty-scv{background:var(--color-surface-elevated);border:1px solid var(--color-border-standard);border-radius:var(--radius-lg);padding:var(--space-4);display:grid;gap:var(--space-4);box-shadow:var(--shadow-elevation-2);justify-items:center}.ty-scv-bar{width:100%;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--space-2)}.ty-scv-seg{display:inline-flex;padding:var(--space-1);border-radius:var(--radius-md);border:1px solid var(--color-border-subtle);background:var(--color-surface-muted);gap:var(--space-1)}.ty-scv-opt{padding:0 var(--space-4);border:1px solid transparent;border-radius:var(--radius-sm);background:transparent;color:var(--color-text-muted);font-size:var(--text-label);font-weight:600;cursor:pointer}.ty-scv-opt[aria-pressed="true"]{background:var(--color-surface-elevated);border-color:var(--color-border-accent);color:var(--color-text-accent)}.ty-scv-hint{margin:0;font-size:var(--text-caption);color:var(--color-text-muted)}`;

export function SingleChartView(props: SingleChartViewProps) {
  const shared = {
    chart: props.chart, language: props.language, selectedHouseNumber: props.selectedHouseNumber, onSelectHouse: props.onSelectHouse,
    ...(props.selectedGraha !== undefined ? { selectedGraha: props.selectedGraha } : {}),
    ...(props.familyMarkers !== undefined ? { familyMarkers: props.familyMarkers } : {}),
    ...(props.chalitSignByGraha !== undefined ? { chalitSignByGraha: props.chalitSignByGraha } : {}),
    ...(props.motionReduced !== undefined ? { motionReduced: props.motionReduced } : {}),
    ...(props.onSelectGraha !== undefined ? { onSelectGraha: props.onSelectGraha } : {}),
  };
  return (
    <><style>{VIEW_CSS}</style>
      <div className="ty-scv" data-active-layout={props.layout}>
        <div className="ty-scv-bar no-print">
          <div role="group" aria-label="Chart layout style" className="ty-scv-seg">
            <button type="button" className="ty-touch-target ty-scv-opt" aria-pressed={props.layout === "north"} onClick={() => props.onLayoutChange("north")}>North Indian</button>
            <button type="button" className="ty-touch-target ty-scv-opt" aria-pressed={props.layout === "south"} onClick={() => props.onLayoutChange("south")}>South Indian</button>
          </div>
          <p className="ty-scv-hint">Select any house (1–12) to inspect full details</p>
        </div>
        {props.layout === "north" ? <NorthIndianChart {...shared} /> : <SouthIndianChart {...shared} />}
      </div>
    </>
  );
}
