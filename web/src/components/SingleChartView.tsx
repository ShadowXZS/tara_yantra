import { useState } from "react";
import { NorthIndianChart } from "./NorthIndianChart";
import { SouthIndianChart, type FamilyChartMarker } from "./SouthIndianChart";
import type { ChartOutput, GrahaId, Language } from "../types/contracts";

export type ChartLayoutStyle = "south" | "north";
export interface SingleChartViewProps {
  readonly chart: ChartOutput; readonly language: Language; readonly layout: ChartLayoutStyle;
  readonly selectedHouseNumber: number | null; readonly selectedGraha?: GrahaId | null;
  readonly detailsExpanded?: boolean; readonly familyMarkers?: readonly FamilyChartMarker[];
  readonly chalitSignByGraha?: Readonly<Partial<Record<GrahaId, number>>>;
  readonly motionReduced?: boolean; readonly onLayoutChange: (next: ChartLayoutStyle) => void;
  readonly onSelectHouse: (houseNumber: number) => void; readonly onSelectGraha?: (graha: GrahaId) => void;
  readonly onToggleDetails?: (expanded: boolean) => void;
}

const RASHIS = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"] as const;
const VIEW_CSS = `
.ty-scv{background:var(--color-surface-elevated);border:1px solid var(--color-border-standard);border-radius:var(--radius-lg);padding:var(--space-4);display:grid;gap:var(--space-4);box-shadow:var(--shadow-elevation-2);justify-items:center}
.ty-scv-bar{width:100%;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--space-2)}
.ty-scv-seg{display:inline-flex;padding:var(--space-1);border-radius:var(--radius-md);border:1px solid var(--color-border-subtle);background:var(--color-surface-muted);gap:var(--space-1)}
.ty-scv-opt,.ty-scv-btn{padding:0 var(--space-4);border:1px solid transparent;border-radius:var(--radius-sm);background:transparent;color:var(--color-text-muted);font-size:var(--text-label);font-weight:600;cursor:pointer}
.ty-scv-opt[aria-pressed="true"]{background:var(--color-surface-elevated);border-color:var(--color-border-accent);color:var(--color-text-accent)}
.ty-scv-btn{border-color:var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-elevated);color:var(--color-text-primary)}
.ty-scv-btn[aria-expanded="true"]{border-color:var(--color-border-accent);color:var(--color-text-accent)}
.ty-scv-table{width:100%;border-collapse:collapse;font-size:var(--text-caption)}
.ty-scv-table th,.ty-scv-table td{padding:var(--space-2);border-bottom:1px solid var(--color-border-subtle);text-align:left}
.ty-scv-table tr[data-selected="true"]{background:var(--color-surface-muted)}
`;

function HouseDetailsTable(p: { readonly chart: ChartOutput; readonly selectedHouse: number | null; readonly onSelectHouse: (n: number) => void }) {
  const ascSign = Math.floor((((p.chart.ascendantDeg % 360) + 360) % 360) / 30);
  return (
    <div data-chart-details="open" style={{ width: "100%", overflowX: "auto" }}>
      <table className="ty-scv-table ty-numeric" aria-label="Expanded house and planet details">
        <thead>
          <tr><th>House</th><th>Sign</th><th>Planets</th><th>Degrees / Status</th></tr>
        </thead>
        <tbody>
          {Array.from({ length: 12 }, (_, idx) => {
            const house = idx + 1;
            const signIdx = (ascSign + idx) % 12;
            const occ = p.chart.grahas.filter((g) => g.houseNumber === house);
            return (
              <tr key={house} data-selected={p.selectedHouse === house ? "true" : "false"} onClick={() => p.onSelectHouse(house)} style={{ cursor: "pointer" }}>
                <td>{`House ${house}`}</td>
                <td>{RASHIS[signIdx] ?? `Sign ${signIdx + 1}`}</td>
                <td>{occ.length > 0 ? occ.map((g) => g.graha).join(", ") : "—"}</td>
                <td>{occ.length > 0 ? occ.map((g) => `${g.degreeInSign.toFixed(1)}°${g.isRetrograde ? " R" : ""}${g.isCombust ? " C" : ""}`).join(" · ") : "Empty"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function SingleChartView(props: SingleChartViewProps) {
  const [localExpanded, setLocalExpanded] = useState(false);
  const expanded = props.detailsExpanded ?? localExpanded;
  const toggleExpanded = (): void => {
    const next = !expanded;
    setLocalExpanded(next);
    props.onToggleDetails?.(next);
  };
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
          <button type="button" className="ty-touch-target ty-scv-btn" aria-expanded={expanded} onClick={toggleExpanded}>
            {expanded ? "Collapse details" : "Expand details"}
          </button>
        </div>
        {props.layout === "north" ? <NorthIndianChart {...shared} /> : <SouthIndianChart {...shared} />}
        {expanded ? <HouseDetailsTable chart={props.chart} selectedHouse={props.selectedHouseNumber} onSelectHouse={props.onSelectHouse} /> : null}
      </div>
    </>
  );
}
