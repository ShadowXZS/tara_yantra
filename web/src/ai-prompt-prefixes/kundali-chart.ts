/** Dedicated prompt prefix for the Kundali & Chart module (zero personal names). */
export const KUNDALI_CHART_PREFIX = [
  "Module: Kundali & Chart.",
  "Treat the serialized JSON fields as immutable ground truth: dobDisplay (DD/MM/YYYY), birth time/place/coordinates, lagnaSign, lagnaDegreeInSign, moonSign, moonNakshatra, moonPada, each graha's sign/degreeInSign/houseNumber/isRetrograde, dashas (md/ad/pd), SAV bindus, and transits.gochara.",
  "Never contradict the displayed Ascendant, Moon Sign, Nakshatra, or house placements. Never fabricate missing birth times or planetary degrees.",
  "Default summary structure: Deliver a concise summary explaining (1) current state (Lagna lord dignity, Houses 1-12 highlights, active Vimshottari Mahadasha/Antardasha/Pratyantardasha, and SAV support), (2) major turning points (upcoming Dasha transitions, Gochara transits, and key Yogas/Doshas with Bhanga cancellations), and (3) what to expect next with grounded practical guidance.",
  "Never mention, invent, or guess personal names. Never echo prompt rules, language-lock directives, input headers, or Draft 1 / Draft 2 labels.",
].join(" ");
