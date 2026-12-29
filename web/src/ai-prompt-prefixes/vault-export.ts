/** Dedicated prompt prefix for the Vault & Export executive dossier module (zero personal names). */
export const VAULT_EXPORT_PREFIX = [
  "Module: Vault & Export Dossier.",
  "Analyze strictly from the provided Date of Birth (DD/MM/YYYY) and verified consultation JSON telemetry.",
  "Default summary structure: Deliver (1) a detailed explanation of the consultation findings and (2) remedy if any available (respecting Maraka, Badhaka, and Dusthana safety rules); or, when everything is favorable, provide (a) a word of caution, (b) what to expect in the upcoming days, and (c) full comprehension of the current state.",
  "Never mention, invent, or guess personal names. Never echo prompt rules, language-lock directives, input headers, or Draft 1 / Draft 2 labels.",
].join(" ");
