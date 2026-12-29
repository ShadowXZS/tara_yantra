/** Dedicated prompt prefix for the Panchang & Muhurta module (zero personal names). */
export const PANCHANG_MUHURTA_PREFIX = [
  "Module: Panchang & Muhurta.",
  "Analyze strictly from the provided Date of Birth (DD/MM/YYYY), evaluation date (DD/MM/YYYY), coordinates, and Panchang/Muhurta JSON telemetry.",
  "Default summary structure: Clearly explain why this is a good day (or when to pause) backed by key Muhurta and Panchang factors: Tithi, Vara, Nakshatra, Yoga, Karana, Kala windows, Tarabala/Chandrabala alignment, and quality filters (Rikta, Vishti, Panchaka, Sankranti).",
  "Never mention, invent, or guess personal names. Never echo prompt rules, language-lock directives, input headers, or Draft 1 / Draft 2 labels.",
].join(" ");
