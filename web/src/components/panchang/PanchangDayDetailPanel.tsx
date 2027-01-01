import {
  getKaranaName,
  getNakshatraName,
  getTaraName,
  getTithiName,
  getVaraName,
  getYogaName,
  translate,
} from "../../i18n/i18n";
import type { Language } from "../../types/contracts";
import { formatDDMMYYYY } from "../../utils/dateFormat";
import type { DailyPanchang, PersonalDayEntry } from "../../workbenches/MilanAndMuhurtaBench";

export interface PanchangDayDetailPanelProps {
  readonly selectedDay: DailyPanchang;
  readonly personalDay: PersonalDayEntry;
  readonly language: Language;
}

const YOGAS = ["Vishkambha", "Priti", "Ayushman", "Saubhagya", "Shobhana", "Atiganda", "Sukarma", "Dhriti", "Shula", "Ganda", "Vriddhi", "Dhruva", "Vyaghata", "Harshana", "Vajra", "Siddhi", "Vyatipata", "Variyana", "Parigha", "Shiva", "Siddha", "Sadhya", "Shubha", "Shukla", "Brahma", "Indra", "Vaidhriti"] as const;
const KARANAS = ["Bava", "Balava", "Kaulava", "Taitila", "Garaja", "Vanija", "Vishti", "Kimstughna", "Shakuni", "Chatushpada", "Naga"] as const;
const TARAS = ["Janma", "Sampat", "Vipat", "Kshema", "Pratyari", "Sadhana", "Vadha", "Mitra", "Parama Mitra"] as const;

const DETAIL_CSS = `.ty-pan-detail{display:grid;gap:var(--space-3);min-width:0;position:static}@media (min-width:768px){.ty-pan-detail{position:sticky;top:var(--space-4)}}.ty-pan-flags{display:flex;flex-wrap:wrap;gap:var(--space-1)}.ty-pan-personal{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:var(--space-2);padding-top:var(--space-2);border-top:1px solid var(--color-border-subtle)}`;

function buildDetailCells(p: DailyPanchang, lang: Language): ReadonlyArray<readonly [string, string]> {
  const yogaIdx = Math.max(0, YOGAS.indexOf(p.yoga as (typeof YOGAS)[number]));
  const karIdx = Math.max(0, KARANAS.indexOf(p.karana as (typeof KARANAS)[number]));
  const padaTxt = translate("panchangam.padaShort", lang, { pada: p.pada });
  return [
    [translate("panchangam.tithi", lang), getTithiName(p.tithiIndex, lang)],
    [translate("panchangam.vara", lang), getVaraName(p.varaIndex, lang)],
    [translate("panchangam.nakshatra", lang), `${getNakshatraName(p.nakIndex, lang)} (${padaTxt})`],
    [translate("panchangam.yoga", lang), getYogaName(yogaIdx, lang)],
    [translate("panchangam.karana", lang), getKaranaName(karIdx, lang)],
    [translate("panchangam.sunrise", lang), p.sunrise],
    [translate("panchangam.sunset", lang), p.sunset],
    [translate("panchangam.rahuKalam", lang), p.rahuKalam],
    [translate("panchangam.yamaganda", lang), p.yamaganda],
    [translate("panchangam.gulikaKalam", lang), p.gulikaKalam],
    [translate("panchangam.abhijitMuhurta", lang), p.abhijitMuhurta],
  ];
}

function buildChandraBadge(personal: PersonalDayEntry, lang: Language): { readonly cls: string; readonly label: string } {
  if (personal.isAshtama) {
    return { cls: "ty-wb-pill ty-wb-err", label: translate("panchangam.chandraAshtama", lang) };
  }
  if (personal.chandraOk) {
    return { cls: "ty-wb-pill ty-wb-ok", label: translate("panchangam.chandraPass", lang, { house: personal.chandrabalaHouse }) };
  }
  return { cls: "ty-wb-pill ty-wb-warn", label: translate("panchangam.chandraCaution", lang, { house: personal.chandrabalaHouse }) };
}

function DayWarningFlags(props: { readonly day: DailyPanchang; readonly lang: Language }) {
  const { day: p, lang } = props;
  if (!p.isAmavasya && !p.isRikta && !p.isVishti) return null;
  return (
    <div className="ty-pan-flags" role="status">
      {p.isAmavasya ? <span className="ty-wb-pill ty-wb-err">{translate("panchangam.amavasya", lang)}</span> : null}
      {p.isRikta ? <span className="ty-wb-pill ty-wb-warn" title={translate("panchangam.riktaTooltip", lang)}>{translate("panchangam.riktaTithi", lang)}</span> : null}
      {p.isVishti ? <span className="ty-wb-pill ty-wb-warn" title={translate("panchangam.vishtiTooltip", lang)}>{translate("panchangam.vishtiKarana", lang)}</span> : null}
    </div>
  );
}

export function PanchangDayDetailPanel(props: PanchangDayDetailPanelProps) {
  const { selectedDay: p, personalDay: personal, language: lang } = props;
  const displayDate = formatDDMMYYYY(p.dateIso);
  const cells = buildDetailCells(p, lang);
  const taraIdx = Math.max(0, TARAS.indexOf(personal.tarabala as (typeof TARAS)[number]));
  const chandra = buildChandraBadge(personal, lang);
  return (
    <aside className="ty-wb-card ty-pan-detail" data-section="daily-panchang" data-detail-date={displayDate} aria-label={translate("panchangam.dailyHeading", lang)}>
      <style>{DETAIL_CSS}</style>
      <div className="ty-wb-row" style={{ justifyContent: "space-between" }}>
        <h2 className="ty-wb-title ty-numeric">{translate("panchangam.dailyHeading", lang)} · {displayDate}</h2>
      </div>
      <DayWarningFlags day={p} lang={lang} />
      <div className="ty-wb-kv ty-numeric">
        {cells.map(([k, v]) => <div key={k} className="ty-wb-cell"><span className="ty-wb-k">{k}</span><strong>{v}</strong></div>)}
      </div>
      <div className="ty-pan-personal ty-numeric">
        <div className="ty-wb-cell">
          <span className="ty-wb-k">{translate("panchangam.tarabala", lang)}</span>
          <span className={personal.taraOk ? "ty-wb-pill ty-wb-ok" : "ty-wb-pill ty-wb-warn"}>{getTaraName(taraIdx, lang)} · {translate(personal.taraOk ? "panchangam.taraPass" : "panchangam.taraCaution", lang)}</span>
        </div>
        <div className="ty-wb-cell">
          <span className="ty-wb-k">{translate("panchangam.chandrabala", lang)}</span>
          <span className={chandra.cls}>{chandra.label}</span>
        </div>
      </div>
    </aside>
  );
}
