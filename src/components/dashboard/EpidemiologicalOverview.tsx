import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { indicatorsQuery } from "@/lib/indicator-query";
import { tickDataQuery } from "@/lib/ticks-query";
import { incidenceQuery } from "@/lib/incidence-query";
import type { CaseRecord, Filters } from "@/lib/cases";
import { epidemiologicalMetrics } from "@/lib/epi";

const fmt = (n: number) => n.toLocaleString("uk-UA", { maximumFractionDigits: 1 });
const pct = (n: number) => `${n > 0 ? "+" : ""}${n.toFixed(1).replace(".", ",")}%`;
const monthLabel = (v: string | null) => v ? new Date(Number(v.slice(0,4)), Number(v.slice(5,7))-1, 1).toLocaleDateString("uk-UA", {month:"long",year:"numeric"}) : "останній місяць";
const trendText = (v: "up"|"down"|"stable"|"insufficient") => ({up:"зростає",down:"знижується",stable:"залишається відносно стабільною",insufficient:"не може бути оцінена через недостатню кількість спостережень"}[v]);
const corrText = (r: number | null, year: number, prev: number) => {
  if (r == null) return "Кореляцію не розраховано: для неї потрібні два завершені роки з варіацією помісячних значень.";
  const strength = Math.abs(r) < .3 ? "слабка" : Math.abs(r) < .7 ? "помірна" : "сильна";
  return `Коефіцієнт кореляції Пірсона між помісячними профілями ${year} і ${prev} років становить ${r.toFixed(2).replace(".",",")} (${strength} позитивна кореляція). Це характеризує подібність сезонного розподілу, а не причинний зв’язок.`;
};

export function EpidemiologicalOverview({ data, rows, filters }: { data: CaseRecord[]; rows: CaseRecord[]; filters: Filters }) {
  const m = useMemo(() => epidemiologicalMetrics(data, rows, filters), [data, rows, filters]);
  // Other worksheets provide context only; the case register remains the denominator
  // for all case-structure percentages.
  const indicatorsState = useQuery(indicatorsQuery);
  const tickState = useQuery(tickDataQuery);
  const incidenceState = useQuery(incidenceQuery);
  const selectedYear = m.year;
  const annualContext = incidenceState.data?.find((r) => r.year === selectedYear);
  const tickYear = tickState.data?.biteYears.find((r) => r.year === selectedYear);
  const activityYear = tickState.data?.activity.find((r) => r.year === selectedYear);
  const monthlyBites = tickState.data?.bites.filter((r) => r.year === selectedYear) ?? [];
  const biteTotal = tickYear?.total ?? (monthlyBites.length ? monthlyBites.reduce((s, r) => s + r.count, 0) : null);
  const indicatorYearRows = indicatorsState.data?.data.filter((r) => r.year === selectedYear) ?? [];
  const indicatorLymeRows = indicatorYearRows.filter((r) => /лайм/i.test(r.group + " " + r.name));
  const yoy = m.yearChange == null
    ? `За ${m.year} рік у порівнюваному періоді зареєстровано ${fmt(m.currentPeriod)} випадків. Відсоткове порівняння з ${m.previousYear} роком неможливе через відсутню або нульову базу порівняння (${fmt(m.previousPeriod)} випадків).`
    : `За ${m.year} рік зареєстровано ${fmt(m.currentPeriod)} випадків проти ${fmt(m.previousPeriod)} за аналогічний період ${m.previousYear} року: ${m.yearChange > 0 ? "зростання" : m.yearChange < 0 ? "зниження" : "без змін"} на ${Math.abs(m.yearChange).toFixed(1).replace(".",",")}%.`;
  const mom = !m.month
    ? "Помісячні дані відсутні."
    : !m.previousMonthObserved
      ? `За ${monthLabel(m.month)} зареєстровано ${m.monthCount} випадків; записів за попередній календарний місяць немає, тому відсоткова зміна не визначається.`
      : m.monthChange == null
        ? `За ${monthLabel(m.month)} зареєстровано ${m.monthCount} випадків проти ${m.previousMonthCount} у попередньому місяці; відсоткову зміну не можна визначити через нульову базу.`
        : `За ${monthLabel(m.month)} зареєстровано ${m.monthCount} випадків проти ${m.previousMonthCount} у попередньому місяці (${pct(m.monthChange)}).`;
  const shortTrend = m.monthlySlope == null ? "Для короткострокового тренду недостатньо щонайменше трьох місячних спостережень." : `За останні 12 календарних місяців кількість випадків ${trendText(m.monthlyTrend)}; нахил лінійного тренду — ${m.monthlySlope > 0 ? "+" : ""}${fmt(m.monthlySlope)} випадку на місяць.`;
  const longTrend = m.annualSlope == null ? "Для міжрічного тренду потрібно щонайменше три роки спостережень." : `За останні доступні роки кількість випадків ${trendText(m.annualTrend)}; нахил тренду — ${m.annualSlope > 0 ? "+" : ""}${fmt(m.annualSlope)} випадку на рік. Це описова характеристика, не прогноз.`;
  const ageGroups = m.ageGroups.filter(x=>x.count>0).sort((a,b)=>b.count-a.count).slice(0,2);
  const ageText = m.ageKnown ? `Вік відомий у ${m.ageKnown} із ${m.total} записів; медіана — ${m.ageMedian == null ? "не визначена" : fmt(m.ageMedian)+" років"}. Найчисельніші групи: ${ageGroups.map(x=>`${x.label} років — ${x.count} (${x.share.toFixed(1).replace(".",",")}%)`).join("; ") || "не визначені"}.` : "Вікові відомості відсутні.";
  const communities = m.topCommunities.slice(0,3);
  const communityText = communities.length ? `Найбільшу кількість випадків зареєстровано у громадах: ${communities.map(x=>`${x.name} — ${x.count} (${x.share.toFixed(1).replace(".",",")}%)`).join("; ")}.` : "Територіальні дані відсутні.";
  const residence = m.residence.filter(x=>x.label!=="Не визначено");
  const residenceText = residence.some(x=>x.count) ? `За типом місцевості: ${residence.map(x=>`${x.label.toLowerCase()} — ${x.count} (${x.share.toFixed(1).replace(".",",")}%)`).join("; ")}; невизначено — ${m.residence.find(x=>x.label==="Не визначено")?.count ?? 0}.` : "Тип місцевості проживання не заповнений.";
  const labN = m.labResults.reduce((s,x)=>s+x.count,0);
  const labText = labN ? `Поле лабораторного результату заповнено у ${labN} записах. Найчастіші значення: ${m.labResults.slice(0,3).map(x=>`${x.label} — ${x.count} (${x.share.toFixed(1).replace(".",",")}%)`).join("; ")}.` : "Лабораторні результати не заповнені.";
  return <section className="chart-panel space-y-4">
    <div>
      <h2 className="panel-title">Епідеміологічний огляд ситуації</h2>
      <p className="text-xs text-muted-foreground">Автоматично сформований текстовий аналіз зареєстрованих випадків хвороби Лайма з урахуванням активних фільтрів.</p>
    </div>
    <div className="space-y-4 text-sm leading-relaxed">
      <section className="space-y-1"><h3 className="font-semibold">1. Загальна оцінка</h3><p>У вибраній сукупності — <strong>{fmt(m.total)} випадків</strong>. Показник відображає кількість зареєстрованих випадків у реєстрі, а не захворюваність на 100 тис. населення.</p></section>
      <section className="space-y-1"><h3 className="font-semibold">2. Порівняння рік до року</h3><p>{yoy} Для поточного неповного року порівнюються лише місяці, вже представлені в даних; для завершеного року — повний рік або вибрані місяці.</p></section>
      <section className="space-y-1"><h3 className="font-semibold">3. Порівняння місяць до місяця та короткострокова динаміка</h3><p>{mom}</p><p>{shortTrend}</p></section>
      <section className="space-y-1"><h3 className="font-semibold">4. Міжрічна тенденція та сезонність</h3><p>{longTrend}</p><p>{corrText(m.seasonalCorrelation,m.year,m.previousYear)}</p></section>
      <section className="space-y-1"><h3 className="font-semibold">5. Вікова й територіальна структура</h3><p>{ageText}</p><p>{residenceText}</p><p>{communityText}</p></section>
      <section className="space-y-1"><h3 className="font-semibold">6. Лабораторні дані</h3><p>{labText} Інтерпретація залежить від повноти заповнення поля та критеріїв лабораторного підтвердження.</p></section>
      {(annualContext || biteTotal != null || activityYear || indicatorLymeRows.length > 0) && <section className="space-y-1"><h3 className="font-semibold">7. Контекст з інших аркушів моніторингу</h3>
        {annualContext && <p>Річний зведений аркуш за {selectedYear} рік: в області — {annualContext.oblastCases == null ? "немає даних щодо кількості випадків" : fmt(annualContext.oblastCases) + " випадків"}{annualContext.oblastRate == null ? "" : ", інтенсивний показник " + fmt(annualContext.oblastRate) + " на 100 тис. населення"}. Це окреме річне джерело; його показники не підміняють підрахунок записів за активними фільтрами.</p>}
        {biteTotal != null && <p>Аркуш «Присмоктування кліщів»: за {selectedYear} рік зареєстровано {fmt(biteTotal)} випадків присмоктування кліщів{monthlyBites.length ? "; наявні помісячні дані за " + monthlyBites.length + " місяців" : ""}. Цей показник характеризує реєстрацію присмоктувань, а не кількість випадків хвороби Лайма.</p>}
        {activityYear && <p>Аркуш «Активність кліщів»: сезон {selectedYear} року — від {activityYear.firstAttackDate ?? "дата початку не вказана"} до {activityYear.lastAttackDate ?? "дата завершення не вказана"}{activityYear.seasonDays == null ? "" : ", тривалість " + fmt(activityYear.seasonDays) + " днів"}.</p>}
        {indicatorLymeRows.length > 0 && <p>Аркуш «Індикаторні показники» містить {indicatorLymeRows.length} показників, у назві яких зазначено хворобу Лайма за {selectedYear} рік. Вони доступні для окремого аналізу; автоматичне об’єднання з реєстром випадків не виконується, оскільки показники можуть мати інші визначення та знаменники.</p>}
      </section>}
      <section className="space-y-1 rounded-md bg-muted/40 p-3"><h3 className="font-semibold">Підсумкова епідеміологічна інтерпретація</h3><p>Збільшення абсолютної кількості випадків саме по собі не доводить погіршення епідемічної ситуації. Воно може бути пов’язане зі зміною захворюваності, виявленням, звертанням населення, доступністю діагностики або повнотою реєстрації. Для оцінки інтенсивності захворюваності та коректного порівняння громад потрібна чисельність населення за роками, віком і територіями.</p><p>Останній місяць може бути неповним. Місяці без записів у регресійному тренді враховуються як нульові лише за умови повного реєстру. Виявлений тренд є описовим сигналом для подальшої перевірки, а не самостійним підтвердженням епідемічного підйому.</p></section>
    </div>
  </section>;
}
