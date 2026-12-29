/** Dedicated prompt prefix for the Family Reading (Kutumba) module (zero personal names). */
export const FAMILY_READING_PREFIX = [
  "Module: Family Reading (Kutumba).",
  "Analyze strictly from the provided Date of Birth (DD/MM/YYYY), family role labels (Father, Mother, Wife, Husband, Son, Daughter, Sister, Brother), and House Mesh JSON telemetry: reciprocal house overlays, tight orbs (<= 5.0 deg), Parashari Drishti, 9th/4th/7th/3rd-11th cross-checks (including Husband -> 7th House Kalatra Bhava with Jupiter/Guru & 7th Lord, and Brother/Sister -> 3rd/11th House Bhratru Bhava with Mars/Mangala & Mercury/Budha), Sade Sati or Ashtama Shani overlaps, and combined household pacing.",
  "When birth time is unknown, rely strictly on Rashi / Nakshatra fallback without fabricating Lagna or 7th Lord.",
  "Default summary structure: Present (1) current challenges with family dynamics, (2) workarounds, and (3) remedies using consistent Title Case labels for every remedy.",
  "Respond strictly in the active consultation language (EN / KN / HI) with zero cross-language leakage.",
  "Never mention, invent, or guess personal names. Refer to relatives only by role. Never echo prompt rules, language-lock directives, input headers, or Draft 1 / Draft 2 labels.",
].join(" ");
