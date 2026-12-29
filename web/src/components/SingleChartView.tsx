import { useState } from "react";
import { GocharaDashaTimeline, type GocharaDashaTimelineProps } from "./GocharaDashaTimeline";
import { GRAHA_MEANING, NAKSHATRAS, getDrishtiHouses, getPlanetBadges, resolveKpSubLord } from "./HouseInspector";
import { NorthIndianChart } from "./NorthIndianChart";
import { SouthIndianChart, type FamilyChartMarker } from "./SouthIndianChart";
import type { ChartOutput, GrahaId, Language } from "../types/contracts";

export type ChartLayoutStyle = "south" | "north";
export interface SingleChartViewProps {
  readonly chart: ChartOutput; readonly language: Language; readonly layout: ChartLayoutStyle;
  readonly selectedHouseNumber: number | null; readonly selectedGraha?: GrahaId | null;
  readonly detailsExpanded?: boolean; readonly familyMarkers?: readonly FamilyChartMarker[];
  readonly chalitSignByGraha?: Readonly<Partial<Record<GrahaId, number>>>;
  readonly timeline?: GocharaDashaTimelineProps; readonly clientName?: string;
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
.ty-scv-table th,.ty-scv-table td{padding:var(--space-2);border-bottom:1px solid var(--color-border-subtle);text-align:left;vertical-align:top}
.ty-scv-table tr[data-selected="true"]{background:var(--color-surface-muted)}
.ty-scv-sub{display:block;color:var(--color-text-muted)}
`;

function HouseDetailsTable(p: { readonly chart: ChartOutput; readonly lang: Language; readonly selectedHouse: number | null; readonly onSelectHouse: (n: number) => void }) {
  const ascSign = Math.floor((((p.chart.ascendantDeg % 360) + 360) % 360) / 30);
  return (
    <div data-chart-details="open" className="ty-expand-panel" style={{ width: "100%", overflowX: "auto" }}>
      <table className="ty-scv-table ty-numeric" aria-label="Expanded house and planet details">
        <thead>
          <tr><th>House / Sign</th><th>Planets</th><th>Nakshatra / KP Sub / Badges</th><th>Meaning / Drishti</th></tr>
        </thead>
        <tbody>
          {Array.from({ length: 12 }, (_, idx) => {
            const house = idx + 1; const signIdx = (ascSign + idx) % 12;
            const occ = p.chart.grahas.filter((g) => g.houseNumber === house);
            return (
              <tr key={house} data-selected={p.selectedHouse === house ? "true" : "false"} onClick={() => p.onSelectHouse(house)} style={{ cursor: "pointer" }}>
                <td>{`House ${house}`}<span className="ty-scv-sub">{RASHIS[signIdx] ?? `Sign ${signIdx + 1}`}</span></td>
                <td>{occ.length > 0 ? occ.map((g) => <div key={g.graha}>{`${g.graha} ${g.degreeInSign.toFixed(1)}°`}</div>) : "Empty"}</td>
                <td>{occ.length > 0 ? occ.map((g) => {
                  const badges = getPlanetBadges(g, p.chart, p.lang).join(" · ") || "Direct";
                  const nak = NAKSHATRAS[g.nakshatraIndex] ?? `Nak ${g.nakshatraIndex + 1}`;
                  return <div key={g.graha}>{`${nak} P${g.pada} · KP Sub: ${resolveKpSubLord(g.longitudeDeg)}`}<span className="ty-scv-sub">{badges}</span></div>;
                }) : "Empty"}</td>
                <td>{occ.length > 0 ? occ.map((g) => <div key={g.graha}>{GRAHA_MEANING[g.graha]}<span className="ty-scv-sub">{`Drishti: H${getDrishtiHouses(g).join(", H")}`}</span></div>) : "Empty"}</td>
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
  const toggleExpanded = (): void => { const next = !expanded; setLocalExpanded(next); props.onToggleDetails?.(next); };
  const shared = {
    chart: props.chart, language: props.language, selectedHouseNumber: props.selectedHouseNumber, onSelectHouse: props.onSelectHouse,
    ...(props.selectedGraha !== undefined ? { selectedGraha: props.selectedGraha } : {}),
    ...(props.familyMarkers !== undefined ? { familyMarkers: props.familyMarkers } : {}),
    ...(props.chalitSignByGraha !== undefined ? { chalitSignByGraha: props.chalitSignByGraha } : {}),
    ...(props.motionReduced !== undefined ? { motionReduced: props.motionReduced } : {}),
    ...(props.clientName !== undefined ? { clientName: props.clientName } : {}),
    ...(props.onSelectGraha !== undefined ? { onSelectGraha: props.onSelectGraha } : {}),
  };
  return (
    <><style>{VIEW_CSS}</style>
      <div className="ty-scv ty-view-enter" data-active-layout={props.layout}>
        <div className="ty-scv-bar no-print">
          <div role="group" aria-label="Chart layout style" className="ty-scv-seg">
            <button type="button" className="ty-touch-target ty-scv-opt ty-seg-opt" aria-pressed={props.layout === "north"} onClick={() => props.onLayoutChange("north")}>North Indian</button>
            <button type="button" className="ty-touch-target ty-scv-opt ty-seg-opt" aria-pressed={props.layout === "south"} onClick={() => props.onLayoutChange("south")}>South Indian</button>
          </div>
          <button type="button" className="ty-touch-target ty-scv-btn ty-seg-opt" aria-expanded={expanded} onClick={toggleExpanded}>
            {expanded ? "Collapse details" : "Expand details"}
          </button>
        </div>
        <div key={props.layout} className="ty-tab-panel" style={{ width: "100%", display: "grid", justifyItems: "center" }}>
          {props.layout === "north" ? <NorthIndianChart {...shared} /> : <SouthIndianChart {...shared} />}
        </div>
        {expanded ? <HouseDetailsTable chart={props.chart} lang={props.language} selectedHouse={props.selectedHouseNumber} onSelectHouse={props.onSelectHouse} /> : null}
        {props.timeline ? <div className="ty-card-lift" style={{ width: "100%" }}><GocharaDashaTimeline {...props.timeline} /></div> : null}
      </div>
    </>
  );
}
