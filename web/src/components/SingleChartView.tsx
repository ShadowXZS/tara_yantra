import { GocharaDashaTimeline, type GocharaDashaTimelineProps } from "./GocharaDashaTimeline";
import { NorthIndianChart } from "./NorthIndianChart";
import { SouthIndianChart, type FamilyChartMarker } from "./SouthIndianChart";
import {
  GRAHA_MEANING, HOUSE_INFO, LORDS, NAKSHATRAS, describePlanetInHouse, getDrishtiHouses,
  getPlanetBadges, houseSignIndex, normDeg, rashiPair, resolveKpSubLord,
} from "./inspector/HouseTabContent";
import { RASHI_NAMES } from "../state/timeTravel";
import type { ChartOutput, DecadeTimelineSpan, GrahaId, Language } from "../types/contracts";

export type ChartLayoutStyle = "south" | "north";
export interface SingleChartViewProps {
  readonly chart: ChartOutput; readonly language: Language; readonly layout: ChartLayoutStyle;
  readonly selectedHouseNumber: number | null; readonly selectedGraha?: GrahaId | null;
  readonly detailsExpanded?: boolean; readonly familyMarkers?: readonly FamilyChartMarker[];
  readonly chalitSignByGraha?: Readonly<Partial<Record<GrahaId, number>>>;
  readonly timeline?: GocharaDashaTimelineProps; readonly decadeTimeline?: DecadeTimelineSpan;
  readonly timelineShiftHouses?: readonly number[]; readonly clientName?: string; readonly motionReduced?: boolean;
  readonly onLayoutChange: (next: ChartLayoutStyle) => void;
  readonly onSelectHouse: (houseNumber: number) => void; readonly onSelectGraha?: (graha: GrahaId) => void;
  readonly onToggleDetails?: (expanded: boolean) => void;
}

const VIEW_CSS = `
.ty-scv{box-sizing:border-box;width:100%;min-width:0;background:var(--color-surface-elevated);border:1px solid var(--color-border-standard);border-radius:var(--radius-lg);padding:var(--space-4);display:grid;gap:var(--space-4);box-shadow:var(--shadow-elevation-2);align-items:stretch;justify-items:stretch}
.ty-scv-bar{width:100%;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--space-2)}
.ty-scv-seg{display:inline-flex;padding:var(--space-1);border-radius:var(--radius-md);border:1px solid var(--color-border-subtle);background:var(--color-surface-muted);gap:var(--space-1)}
.ty-scv-opt,.ty-scv-btn{padding:0 var(--space-4);border:1px solid transparent;border-radius:var(--radius-sm);background:transparent;color:var(--color-text-muted);font-size:var(--text-label);font-weight:600;cursor:pointer}
.ty-scv-opt:hover,.ty-scv-btn:hover{border-color:var(--color-border-accent)}
.ty-scv-opt[aria-pressed="true"]{background:var(--color-surface-elevated);border-color:var(--color-border-accent);color:var(--color-text-accent)}
.ty-scv-btn{border-color:var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-elevated);color:var(--color-text-primary)}
.ty-scv-btn[aria-expanded="true"]{border-color:var(--color-border-accent);color:var(--color-text-accent)}
.ty-scv-canvas,.ty-scv-summary{box-sizing:border-box;width:100%;background:var(--color-surface-base);border:1px solid var(--color-border-subtle);border-radius:var(--radius-md);padding:var(--space-3)}
.ty-scv-canvas{display:grid;justify-items:center;align-items:center}
.ty-scv-summary{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:var(--space-2)}
.ty-scv-stat{display:grid;gap:var(--space-1);min-width:0}
.ty-scv-k{font-size:var(--text-caption);color:var(--color-text-muted);font-weight:600}
.ty-scv-v{font-size:var(--text-body-sm);color:var(--color-text-primary);font-weight:600}
.ty-scv-wrap{box-sizing:border-box;width:100%;overflow-x:auto}
.ty-scv-table{width:100%;border-collapse:collapse;font-size:var(--text-caption)}
.ty-scv-table th,.ty-scv-table td{padding:var(--space-2);border-bottom:1px solid var(--color-border-subtle);text-align:left;vertical-align:top;line-height:var(--leading-snug)}
.ty-scv-table tr[data-selected="true"]{background:var(--color-surface-muted)}
.ty-scv-sub{display:block;color:var(--color-text-muted);margin-top:2px}
.ty-scv-tl{width:100%;min-width:0}
`;

function deriveTimelineShiftHouses(props: SingleChartViewProps): readonly number[] {
  if (props.timelineShiftHouses && props.timelineShiftHouses.length > 0) return props.timelineShiftHouses;
  const cursor = props.timeline?.cursorDateIso;
  if (!cursor || !props.decadeTimeline) return [];
  const active = props.decadeTimeline.events.filter((e) => e.isoDate === cursor);
  if (active.length === 0) return [];
  const houses = new Set<number>();
  for (const ev of active) {
    for (const g of props.chart.grahas) {
      if (ev.label.toLowerCase().includes(g.graha.toLowerCase())) houses.add(g.houseNumber);
    }
  }
  return [...houses];
}

function ChartSummaryStrip(p: { readonly chart: ChartOutput; readonly selectedHouse: number | null; readonly clientName?: string | undefined }) {
  const ascIdx = Math.floor(normDeg(p.chart.ascendantDeg) / 30);
  const lagnaDeg = normDeg(p.chart.ascendantDeg % 30).toFixed(1);
  const moon = p.chart.grahas.find((g) => g.graha === "Moon");
  const house = p.selectedHouse ?? 1;
  const hLord = LORDS[houseSignIndex(p.chart, house)] ?? "Sun";
  const lPos = p.chart.grahas.find((g) => g.graha === hLord);
  const nakText = moon ? `${NAKSHATRAS[moon.nakshatraIndex] ?? "Ashwini"} P${moon.pada}` : "Pending";
  return (
    <div className="ty-scv-summary ty-numeric" aria-label="Chart summary">
      <div className="ty-scv-stat"><span className="ty-scv-k">Chart</span><span className="ty-scv-v">{p.clientName?.trim() || "Natal Chart"}</span></div>
      <div className="ty-scv-stat"><span className="ty-scv-k">Lagna</span><span className="ty-scv-v">{`${RASHI_NAMES[ascIdx] ?? "Aries"} ${lagnaDeg}°`}</span></div>
      <div className="ty-scv-stat"><span className="ty-scv-k">Moon Sign</span><span className="ty-scv-v">{moon ? RASHI_NAMES[moon.signIndex] ?? "Aries" : "Pending"}</span></div>
      <div className="ty-scv-stat"><span className="ty-scv-k">Nakshatra</span><span className="ty-scv-v">{nakText}</span></div>
      <div className="ty-scv-stat"><span className="ty-scv-k">{`House ${house} Lord`}</span><span className="ty-scv-v">{`${hLord}${lPos ? ` in H${lPos.houseNumber}` : ""}`}</span></div>
    </div>
  );
}

function DecadeSummaryStrip(p: { readonly span: DecadeTimelineSpan }) {
  const { span } = p;
  return (
    <div className="ty-scv-summary ty-numeric" aria-label="10-year timeline span">
      <div className="ty-scv-stat"><span className="ty-scv-k">10-Year Span</span><span className="ty-scv-v">{`${span.anchorDisplayDate} to ${span.endDisplayDate}`}</span></div>
      <div className="ty-scv-stat"><span className="ty-scv-k">Events</span><span className="ty-scv-v">{`${span.events.length}${span.cappedAtMax ? " (Capped 31/12/2040)" : ""}`}</span></div>
      <div className="ty-scv-stat"><span className="ty-scv-k">Steps</span><span className="ty-scv-v">{span.stepLabels.join(" / ")}</span></div>
    </div>
  );
}

function HouseDetailsRow(p: { readonly house: number; readonly chart: ChartOutput; readonly lang: Language; readonly selected: boolean; readonly onSelectHouse: (n: number) => void }) {
  const sIdx = houseSignIndex(p.chart, p.house); const lord = LORDS[sIdx] ?? "Sun";
  const lPos = p.chart.grahas.find((g) => g.graha === lord); const info = HOUSE_INFO[p.house] ?? HOUSE_INFO[1]!;
  const occ = p.chart.grahas.filter((g) => g.houseNumber === p.house);
  return (
    <tr data-selected={p.selected ? "true" : "false"} onClick={() => p.onSelectHouse(p.house)} style={{ cursor: "pointer" }}>
      <td><strong>{`House ${p.house}`}</strong><span className="ty-scv-sub">{rashiPair(sIdx)}</span><span className="ty-scv-sub">{info.theme}</span><span className="ty-scv-sub">{`Lord: ${lord}${lPos ? ` (H${lPos.houseNumber})` : ""} · Karaka: ${info.karaka}`}</span></td>
      <td>{occ.length > 0 ? occ.map((g) => <div key={g.graha}>{`${g.graha} ${g.degreeInSign.toFixed(1)}°`}</div>) : <span className="ty-scv-sub">Empty</span>}</td>
      <td>{occ.length > 0 ? occ.map((g) => <div key={g.graha}>{`${NAKSHATRAS[g.nakshatraIndex] ?? `Nak ${g.nakshatraIndex + 1}`} P${g.pada} · KP Sub: ${resolveKpSubLord(g.longitudeDeg)}`}<span className="ty-scv-sub">{getPlanetBadges(g, p.chart, p.lang).join(" · ") || "Direct"}</span></div>) : <span className="ty-scv-sub">{info.theme}</span>}</td>
      <td>{occ.length > 0 ? occ.map((g) => <div key={g.graha}><span>{`Classical: ${GRAHA_MEANING[g.graha]} · Drishti: H${getDrishtiHouses(g).join(", H")}`}</span><span className="ty-scv-sub">{`Note: ${describePlanetInHouse(g.graha, p.house, lord, lPos?.houseNumber)}`}</span></div>) : <div><span>{`Classical: ${info.theme}`}</span><span className="ty-scv-sub">{`Note: ${info.plain} Managed through ${lord}${lPos ? ` in H${lPos.houseNumber}` : ""}.`}</span></div>}</td>
    </tr>
  );
}

function HouseDetailsTable(p: { readonly chart: ChartOutput; readonly lang: Language; readonly selectedHouse: number | null; readonly onSelectHouse: (n: number) => void }) {
  return (
    <div data-chart-details="open" className="ty-scv-wrap">
      <table className="ty-scv-table ty-numeric" aria-label="House and planet details">
        <thead><tr><th>House / Sign / Lord</th><th>Planets</th><th>Nakshatra / KP Sub / Badges</th><th>Classical &amp; Note</th></tr></thead>
        <tbody>{Array.from({ length: 12 }, (_, idx) => <HouseDetailsRow key={idx + 1} house={idx + 1} chart={p.chart} lang={p.lang} selected={p.selectedHouse === idx + 1} onSelectHouse={p.onSelectHouse} />)}</tbody>
      </table>
    </div>
  );
}

export function SingleChartView(props: SingleChartViewProps) {
  const shiftHouses = deriveTimelineShiftHouses(props);
  const shared = {
    chart: props.chart, language: props.language, selectedHouseNumber: props.selectedHouseNumber, onSelectHouse: props.onSelectHouse,
    ...(shiftHouses.length > 0 ? { timelineShiftHouses: shiftHouses } : {}),
    ...(props.selectedGraha !== undefined ? { selectedGraha: props.selectedGraha } : {}),
    ...(props.familyMarkers !== undefined ? { familyMarkers: props.familyMarkers } : {}),
    ...(props.chalitSignByGraha !== undefined ? { chalitSignByGraha: props.chalitSignByGraha } : {}),
    ...(props.motionReduced !== undefined ? { motionReduced: props.motionReduced } : {}),
    ...(props.clientName !== undefined ? { clientName: props.clientName } : {}),
    ...(props.onSelectGraha !== undefined ? { onSelectGraha: props.onSelectGraha } : {}),
  };
  return (
    <><style>{VIEW_CSS}</style>
      <div className="ty-scv" data-active-layout={props.layout}>
        <div className="ty-scv-bar no-print">
          <div role="group" aria-label="Chart layout style" className="ty-scv-seg">
            <button type="button" className="ty-touch-target ty-scv-opt ty-seg-opt" aria-pressed={props.layout === "north"} onClick={() => props.onLayoutChange("north")}>North Indian</button>
            <button type="button" className="ty-touch-target ty-scv-opt ty-seg-opt" aria-pressed={props.layout === "south"} onClick={() => props.onLayoutChange("south")}>South Indian</button>
          </div>
        </div>
        <div key={props.layout} className="ty-scv-canvas">
          {props.layout === "north" ? <NorthIndianChart {...shared} /> : <SouthIndianChart {...shared} />}
        </div>
        <ChartSummaryStrip chart={props.chart} selectedHouse={props.selectedHouseNumber} clientName={props.clientName} />
        {props.decadeTimeline ? <DecadeSummaryStrip span={props.decadeTimeline} /> : null}
        {props.detailsExpanded ? <HouseDetailsTable chart={props.chart} lang={props.language} selectedHouse={props.selectedHouseNumber} onSelectHouse={props.onSelectHouse} /> : null}
        {props.timeline ? <div className="ty-scv-tl"><GocharaDashaTimeline {...props.timeline} /></div> : null}
      </div>
    </>
  );
}
