import { useState, type KeyboardEvent } from "react";
import { formatCompactRelationGraha, getAscendantGlyph, getRashiName, translate } from "../i18n/i18n";
import type { ChartOutput, GrahaId, GrahaPosition, Language } from "../types/contracts";
import {
  formatGrahaToken,
  getChartEventFlags,
  isGrahaChalitShifted,
  type ChartCommonProps,
  type ChartEventFlags,
  type FamilyChartMarker,
} from "./SouthIndianChart";

export type NorthIndianChartProps = ChartCommonProps;

interface DiamondSlot {
  readonly house: number; readonly points: string;
  readonly cx: number; readonly cy: number; readonly sx: number; readonly sy: number;
}

const DIAMOND_SLOTS: readonly DiamondSlot[] = [
  { house: 1, points: "200,0 300,100 200,200 100,100", cx: 200, cy: 96, sx: 200, sy: 174 },
  { house: 2, points: "0,0 200,0 100,100", cx: 100, cy: 40, sx: 100, sy: 84 },
  { house: 3, points: "0,0 100,100 0,200", cx: 38, cy: 100, sx: 78, sy: 104 },
  { house: 4, points: "0,200 100,100 200,200 100,300", cx: 100, cy: 200, sx: 172, sy: 204 },
  { house: 5, points: "0,200 100,300 0,400", cx: 38, cy: 300, sx: 78, sy: 304 },
  { house: 6, points: "0,400 100,300 200,400", cx: 100, cy: 362, sx: 100, sy: 324 },
  { house: 7, points: "100,300 200,200 300,300 200,400", cx: 200, cy: 304, sx: 200, sy: 234 },
  { house: 8, points: "200,400 300,300 400,400", cx: 300, cy: 362, sx: 300, sy: 324 },
  { house: 9, points: "400,400 300,300 400,200", cx: 362, cy: 300, sx: 322, sy: 304 },
  { house: 10, points: "200,200 300,100 400,200 300,300", cx: 300, cy: 200, sx: 228, sy: 204 },
  { house: 11, points: "400,0 400,200 300,100", cx: 362, cy: 100, sx: 322, sy: 104 },
  { house: 12, points: "200,0 400,0 300,100", cx: 300, cy: 40, sx: 300, sy: 84 },
];

function diamondLabel(slot: DiamondSlot, signIndex: number, ascGlyph: string | null, ev: ChartEventFlags, chalit: boolean, lang: Language): string {
  const base = `${translate("chart.houseLabel", lang, { house: slot.house })} ${getRashiName(signIndex, lang)}`;
  return `${base}${ascGlyph ? ` ${ascGlyph}` : ""}${ev.conjunction ? " ±5°" : ""}${chalit ? ` ${translate("chartView.chalitShiftCue", lang)}` : ""}${ev.sandhi ? ` ${translate("chartView.sandhiCue", lang)}` : ""}${ev.timelineShift ? ` ${translate("chartView.shiftCue", lang)}` : ""}`;
}

function NorthCell(props: {
  readonly slot: DiamondSlot; readonly signIndex: number; readonly isSelected: boolean; readonly isFocused: boolean;
  readonly timelineShift: boolean; readonly grahas: readonly GrahaPosition[]; readonly markers: readonly FamilyChartMarker[];
  readonly chart: ChartOutput; readonly language: Language;
  readonly chalitMap: Readonly<Partial<Record<GrahaId, number>>>;
  readonly onSelect: () => void; readonly onKeyDown: (e: KeyboardEvent<SVGGElement>) => void;
}) {
  const ev = getChartEventFlags(props.grahas, props.chart, props.isSelected, props.timelineShift);
  const chalit = props.grahas.some((g) => isGrahaChalitShifted(g, props.chart, props.chalitMap));
  const ascGlyph = props.slot.house === 1 ? getAscendantGlyph(props.language) : null;
  const fill = props.isSelected ? "var(--color-surface-muted)" : "var(--color-surface-elevated)";
  const stroke = props.isSelected ? "var(--color-border-accent)" : "var(--color-border-standard)";
  return (
    <g role="button" tabIndex={props.isFocused ? 0 : -1} aria-label={diamondLabel(props.slot, props.signIndex, ascGlyph, ev, chalit, props.language)} aria-pressed={props.isSelected}
      data-house={props.slot.house} data-sign-index={props.signIndex} data-conjunction={ev.conjunction ? "true" : "false"}
      data-chalit-shift={chalit ? "true" : "false"} data-sandhi={ev.sandhi ? "true" : "false"}
      data-edge-light={ev.edgeLight} data-event-types={ev.eventTypes.join(",")}
      onClick={props.onSelect} onKeyDown={props.onKeyDown} style={{ cursor: "pointer" }}>
      <polygon points={props.slot.points} fill={fill} stroke={stroke} strokeWidth={props.isSelected ? 1.5 : 1} />
      {ev.conjunction ? <polygon points={props.slot.points} className="ty-edge-pulse" /> : null}
      {ev.sandhi ? <polygon points={props.slot.points} className="ty-edge-pulse-warn" /> : null}
      {ev.station ? <polygon points={props.slot.points} className="ty-edge-pulse-station" /> : null}
      {ev.timelineShift ? <polygon points={props.slot.points} className="ty-edge-pulse-shift" /> : null}
      {props.isSelected ? <><polygon points={props.slot.points} className="ty-edge-beam-track" /><polygon points={props.slot.points} pathLength={100} className="ty-edge-beam" /></> : null}
      {!props.isSelected && props.isFocused ? <polygon points={props.slot.points} className="ty-edge-focus" /> : null}
      <text x={props.slot.sx} y={props.slot.sy} textAnchor="middle" fontSize="10" fontWeight="600" fill="var(--color-text-muted)" className="ty-numeric">{props.signIndex + 1}</text>
      {ascGlyph ? <text x={props.slot.cx} y={props.slot.cy - 28} textAnchor="middle" fontSize="12" fontWeight="700" fill="var(--color-text-accent)">{ascGlyph}</text> : null}
      {props.grahas.slice(0, 4).map((g, i) => <text key={g.graha} x={props.slot.cx} y={props.slot.cy - 10 + i * 12} textAnchor="middle" fontSize="10" fontWeight="500" fill={props.chart.sandhiAlerts.some((a) => a.graha === g.graha) ? "var(--color-warning-text)" : "var(--color-text-primary)"} className="ty-numeric">{formatGrahaToken(g, props.chart, props.language, isGrahaChalitShifted(g, props.chart, props.chalitMap))}</text>)}
      {props.markers.slice(0, 2).map((m, i) => <text key={`${m.relation}-${m.graha}`} x={props.slot.cx} y={props.slot.cy + 30 + i * 11} textAnchor="middle" fontSize="9.5" fill="var(--color-text-accent)">{formatCompactRelationGraha(m.relation, m.graha, props.language)}</text>)}
      {ev.conjunction ? <text x={props.slot.cx} y={props.slot.cy + 46} textAnchor="middle" fontSize="9" fontWeight="600" fill="var(--color-text-accent)">±5°</text> : null}
      {ev.sandhi ? <text x={props.slot.cx + 22} y={props.slot.cy - 18} textAnchor="middle" fontSize="9" fontWeight="600" fill="var(--color-warning-text)">S</text> : null}
    </g>
  );
}

export function NorthIndianChart(props: NorthIndianChartProps) {
  const ascSign = Math.floor((((props.chart.ascendantDeg % 360) + 360) % 360) / 30);
  const [focusHouse, setFocusHouse] = useState(1);
  const heading = props.title ?? translate("chart.northIndian", props.language);
  const handleKey = (house: number, e: KeyboardEvent<SVGGElement>): void => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); props.onSelectHouse(house); return; }
    if (e.key === "ArrowRight" || e.key === "ArrowDown") { e.preventDefault(); setFocusHouse((house % 12) + 1); }
    if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); setFocusHouse(((house + 10) % 12) + 1); }
  };
  return (
    <section role="grid" aria-label={heading} data-motion={props.motionReduced ? "reduce" : "active"} className="ty-print-avoid-break" style={{ width: "100%", maxWidth: 520 }}>
      <svg viewBox="0 0 400 400" width="100%" role="presentation" style={{ display: "block", borderRadius: "var(--radius-md)", border: "1px solid var(--color-border-standard)", background: "var(--color-surface-elevated)" }}>
        {DIAMOND_SLOTS.map((slot) => {
          const signIndex = (ascSign + slot.house - 1) % 12;
          return (
            <NorthCell
              key={slot.house} slot={slot} signIndex={signIndex}
              isSelected={props.selectedHouseNumber === slot.house} isFocused={focusHouse === slot.house}
              timelineShift={Boolean(props.timelineShiftHouses?.includes(slot.house))}
              grahas={props.chart.grahas.filter((g) => g.signIndex === signIndex)}
              markers={(props.familyMarkers ?? []).filter((m) => m.signIndex === signIndex)}
              chart={props.chart} language={props.language} chalitMap={props.chalitSignByGraha ?? {}}
              onSelect={() => { setFocusHouse(slot.house); props.onSelectHouse(slot.house); }}
              onKeyDown={(e) => handleKey(slot.house, e)}
            />
          );
        })}
      </svg>
    </section>
  );
}
