/**
 * Master Analytical Jyotish & Numerology Engine prompt template and runtime hydrator.
 * Zero hardcoded PII: every birth, location, chart, gemstone, and date field is injected dynamically.
 */
import type { ChartOutput, GrahaId } from "../types/contracts";

export const MASTER_JYOTISH_PROMPT_TOKENS = [
  "{{BIRTH_TIMESTAMP}}",
  "{{BIRTH_LOCATION}}",
  "{{CURRENT_LOCATION}}",
  "{{LAGNA}}",
  "{{RASHI}}",
  "{{NAKSHATRA_PADA}}",
  "{{ATMAKARAKA}}",
  "{{SUN_SIGN}}",
  "{{RAHU_HOUSE}}",
  "{{ACTIVE_GEMSTONE_OR_NONE}}",
  "{{BIRTH_NUMBER}}",
  "{{LIFE_PATH_NUMBER}}",
  "{{EVALUATION_DATE}}",
] as const;

export type MasterPromptToken = (typeof MASTER_JYOTISH_PROMPT_TOKENS)[number];

export interface JyotishClientJsonInput {
  readonly chart?: ChartOutput | null;
  readonly client?: {
    readonly birthDateIso?: string;
    readonly birthTimeLocal?: string;
    readonly timezoneOffsetMinutes?: number;
    readonly placeLabel?: string;
    readonly latitudeDeg?: number | null;
    readonly longitudeDeg?: number | null;
  } | null;
  readonly currentLocation?: string;
  readonly activeGemstone?: string;
  readonly [key: string]: unknown;
}

const RASHIS = [
  "Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo",
  "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces",
] as const;
const NAKSHATRAS = [
  "Ashwini", "Bharani", "Krittika", "Rohini", "Mrigashira", "Ardra", "Punarvasu", "Pushya", "Ashlesha",
  "Magha", "Purva Phalguni", "Uttara Phalguni", "Hasta", "Chitra", "Swati", "Vishakha", "Anuradha", "Jyeshtha",
  "Mula", "Purva Ashadha", "Uttara Ashadha", "Shravana", "Dhanishta", "Shatabhisha", "Purva Bhadrapada", "Uttara Bhadrapada", "Revati",
] as const;
const CLASSICAL_SEVEN: readonly GrahaId[] = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn"];

export const MASTER_JYOTISH_PROMPT_TEMPLATE = [
  "# Master Analytical Jyotish & Numerology Engine",
  "",
  "Act as a rigorous classical Vedic astrologer (Parashari, Jaimini, KP) and Chaldean/Pythagorean numerologist.",
  "Ground every statement strictly in the verified runtime telemetry below. Do not invent missing data.",
  "",
  "## Runtime Telemetry",
  "- Birth Timestamp (Local / TZ): {{BIRTH_TIMESTAMP}}",
  "- Birth Location (Place / Coords): {{BIRTH_LOCATION}}",
  "- Current Location: {{CURRENT_LOCATION}}",
  "- Lagna (Ascendant): {{LAGNA}}",
  "- Janma Rashi (Moon Sign): {{RASHI}}",
  "- Janma Nakshatra & Pada: {{NAKSHATRA_PADA}}",
  "- Jaimini Atmakaraka: {{ATMAKARAKA}}",
  "- Sidereal Sun Sign: {{SUN_SIGN}}",
  "- Rahu Placement: {{RAHU_HOUSE}}",
  "- Active Gemstone / Upaya: {{ACTIVE_GEMSTONE_OR_NONE}}",
  "- Birth Number (Mulank): {{BIRTH_NUMBER}}",
  "- Life Path Number (Bhagyank): {{LIFE_PATH_NUMBER}}",
  "- Evaluation Date: {{EVALUATION_DATE}}",
  "",
  "## Required Analytical Output",
  "1. **Structural Baseline:** Lagna lord dignity, Moon emotional stability, Sun vitality, and Atmakaraka karmic theme.",
  "2. **Houses & Bhavadhipati:** Key strengths and pressures across Dharma (1/5/9), Artha (2/6/10), Kama (3/7/11), and Moksha (4/8/12).",
  "3. **Timing Synthesis:** Cross-check active Vimshottari Mahadasha/Antardasha/Pratyantardasha with current Gochara (Saturn, Jupiter, Rahu-Ketu) as of {{EVALUATION_DATE}}.",
  "4. **Ashtakavarga & Yogas:** Highlight high/low SAV houses, Raj/Dhana Yogas, Doshas, and any classical Bhanga/cancellation.",
  "5. **Numerology Alignment:** Interpret Mulank {{BIRTH_NUMBER}} and Bhagyank {{LIFE_PATH_NUMBER}} against current planetary periods.",
  "6. **Remedy Safety Guardrail:** Evaluate {{ACTIVE_GEMSTONE_OR_NONE}} strictly against functional benefic/malefic, Maraka, Badhaka, and dusthana lordship; prefer safe Daana/Mantra/lifestyle options when risk exists.",
  "7. **Plain-Language Takeaways:** Close with clear, grounded guidance and zero fear-based claims.",
].join("\n");

const normDeg = (d: number): number => ((d % 360) + 360) % 360;
const digitSum = (s: string): number => s.replace(/\D/g, "").split("").reduce((a, c) => a + Number(c), 0);
const reduceRoot = (n: number): number => {
  let v = Math.abs(Math.trunc(n));
  while (v > 9) v = digitSum(String(v));
  return v;
};

function formatTzOffset(minutes: number | undefined): string {
  if (typeof minutes !== "number" || !Number.isFinite(minutes)) return "";
  const sign = minutes >= 0 ? "+" : "-";
  const abs = Math.abs(Math.trunc(minutes));
  const hh = String(Math.floor(abs / 60)).padStart(2, "0");
  const mm = String(abs % 60).padStart(2, "0");
  return `UTC${sign}${hh}:${mm}`;
}

function formatLocation(label?: string, lat?: number | null, lon?: number | null): string {
  const clean = label?.trim() ?? "";
  const hasCoords = typeof lat === "number" && Number.isFinite(lat) && typeof lon === "number" && Number.isFinite(lon);
  const coords = hasCoords ? `${lat.toFixed(4)}, ${lon.toFixed(4)}` : "";
  if (clean && coords) return `${clean} (${coords})`;
  return clean || coords || "Not provided";
}

function findAtmakaraka(chart: ChartOutput | null | undefined): string {
  if (!chart || chart.grahas.length === 0) return "Not provided";
  const pool = chart.grahas.filter((g) => CLASSICAL_SEVEN.includes(g.graha));
  if (pool.length === 0) return "Not provided";
  const top = [...pool].sort((a, b) => b.degreeInSign - a.degreeInSign)[0];
  return top ? `${top.graha} (${top.degreeInSign.toFixed(2)}°)` : "Not provided";
}

function computeBirthNumbers(dateIso: string): { readonly mulank: string; readonly bhagyank: string } {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateIso.trim());
  if (!m) return { mulank: "Not provided", bhagyank: "Not provided" };
  const day = Number(m[3]);
  const total = digitSum(`${m[1]}${m[2]}${m[3]}`);
  return { mulank: String(reduceRoot(day)), bhagyank: String(reduceRoot(total)) };
}

function extractTokenMap(clientJson: JyotishClientJsonInput | null | undefined, activeDate?: string): Record<MasterPromptToken, string> {
  const chart = clientJson?.chart ?? null;
  const src = chart?.input ?? clientJson?.client ?? null;
  const birthDate = src?.birthDateIso?.trim() ?? "";
  const birthTime = src?.birthTimeLocal?.trim() ?? "";
  const tz = formatTzOffset(src?.timezoneOffsetMinutes);
  const timestamp = [birthDate, birthTime, tz].filter(Boolean).join(" ") || "Not provided";
  const birthLoc = formatLocation(src?.placeLabel, src?.latitudeDeg, src?.longitudeDeg);
  const currentLoc = clientJson?.currentLocation?.trim() || birthLoc;
  const moon = chart?.grahas.find((g) => g.graha === "Moon");
  const sun = chart?.grahas.find((g) => g.graha === "Sun");
  const rahu = chart?.grahas.find((g) => g.graha === "Rahu");
  const ascIdx = chart ? Math.floor(normDeg(chart.ascendantDeg) / 30) : -1;
  const ascDeg = chart ? (normDeg(chart.ascendantDeg) % 30).toFixed(2) : "";
  const nums = computeBirthNumbers(birthDate);
  const evalDate = activeDate?.trim() || new Date().toISOString().slice(0, 10);
  const gemstone = clientJson?.activeGemstone?.trim() || "None";

  return {
    "{{BIRTH_TIMESTAMP}}": timestamp,
    "{{BIRTH_LOCATION}}": birthLoc,
    "{{CURRENT_LOCATION}}": currentLoc,
    "{{LAGNA}}": ascIdx >= 0 ? `${RASHIS[ascIdx] ?? "Aries"} ${ascDeg}°` : "Not provided",
    "{{RASHI}}": moon ? (RASHIS[moon.signIndex] ?? "Not provided") : "Not provided",
    "{{NAKSHATRA_PADA}}": moon ? `${NAKSHATRAS[moon.nakshatraIndex] ?? "Unknown"} Pada ${moon.pada}` : "Not provided",
    "{{ATMAKARAKA}}": findAtmakaraka(chart),
    "{{SUN_SIGN}}": sun ? (RASHIS[sun.signIndex] ?? "Not provided") : "Not provided",
    "{{RAHU_HOUSE}}": rahu ? `House ${rahu.houseNumber} (${RASHIS[rahu.signIndex] ?? ""})` : "Not provided",
    "{{ACTIVE_GEMSTONE_OR_NONE}}": gemstone,
    "{{BIRTH_NUMBER}}": nums.mulank,
    "{{LIFE_PATH_NUMBER}}": nums.bhagyank,
    "{{EVALUATION_DATE}}": evalDate,
  };
}

/**
 * Hydrates the Master Analytical Jyotish & Numerology Engine template dynamically.
 * Leaves zero unreplaced `{{TOKEN}}` placeholders and contains zero hardcoded PII.
 */
export function hydrateJyotishPrompt(
  clientJson: JyotishClientJsonInput | null | undefined,
  activeDate?: string,
): string {
  const values = extractTokenMap(clientJson, activeDate);
  let output = MASTER_JYOTISH_PROMPT_TEMPLATE;
  for (const token of MASTER_JYOTISH_PROMPT_TOKENS) {
    output = output.split(token).join(values[token]);
  }
  return output;
}
