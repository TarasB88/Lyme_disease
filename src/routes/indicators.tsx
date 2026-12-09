import { InstitutionLogo } from "@/components/dashboard/InstitutionLogo";
import { createFileRoute, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { ChartNoAxesCombined, RefreshCw, RotateCcw } from "lucide-react";
import { indicatorsQuery } from "@/lib/indicator-query";
import { filterIndicatorYears, indicatorYears } from "@/lib/indicators";
import { DashboardTabs } from "@/components/dashboard/DashboardTabs";
import { DeveloperFooter } from "@/components/dashboard/DeveloperFooter";
import { IndicatorCharts, type IndicatorMode } from "@/components/dashboard/IndicatorCharts";
import { Button } from "@/components/ui/button";
import { TopicGuidance } from "@/components/dashboard/TopicGuidance";

export const Route = createFileRoute("/indicators")({
  head: () => ({ meta: [
    { title: "Індикаторні показники · Лайм-нагляд Тернопільщини" },
    { name: "description", content: "Річні індикаторні показники хвороби Лайма: структура, динаміка, порівняння років і знаменники відсотків." },
    { property: "og:title", content: "Індикаторні показники · Лайм-нагляд Тернопільщини" },
    { property: "og:description", content: "Порівняння річних обласних індикаторів хвороби Лайма з урахуванням знаменників." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" },
  ] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(indicatorsQuery),
  component: IndicatorsPage,
  errorComponent: IndicatorError,
});

function IndicatorError({ reset }: ErrorComponentProps) {
  const router = useRouter();
  return <div className="p-6"><DashboardTabs active="indicators" /><p className="my-4">Не вдалося завантажити індикаторні показники.</p><Button onClick={() => { void router.invalidate(); reset(); }}>Спробувати ще раз</Button></div>;
}

function IndicatorsPage() {
  const { data: result, refetch, isFetching, dataUpdatedAt } = useSuspenseQuery(indicatorsQuery);
  const years = indicatorYears(result.data);
  const [selection, setSelection] = useState<number[]>([]);
  const [mode, setMode] = useState<IndicatorMode>("absolute");
  const [ring, setRing] = useState(true);
  const [updated, setUpdated] = useState("");
  useEffect(() => { setUpdated(new Date(dataUpdatedAt).toLocaleString("uk-UA")); }, [dataUpdatedAt]);
  const data = filterIndicatorYears(result.data, selection);
  const groups = [...new Set(data.map((r) => r.group))];
  const modes: [IndicatorMode, string][] = [["absolute", "Абсолютні значення"], ["structure", "Структура"], ["trend", "Динаміка"], ["combined", "Кількість і частка / рівень"]];
  return <div className="min-h-screen">
    <header className="bg-header text-header-foreground"><div className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-6"><InstitutionLogo /><div className="min-w-0 flex-1"><h1 className="font-display text-lg font-extrabold uppercase sm:text-xl">Індикаторні показники — хвороба Лайма</h1><p className="text-xs text-header-foreground/75">Тернопільська область · {years.length ? `${years[0]}–${years.at(-1)}` : "Річні дані"}</p></div><Button className="header-button" variant="outline" size="sm" disabled={isFetching} onClick={() => { void refetch(); }}><RefreshCw className={isFetching ? "animate-spin motion-reduce:animate-none" : ""} />Оновити</Button></div></header>
    <DashboardTabs active="indicators" />
    <div className="border-b bg-card px-4 py-2 text-xs text-muted-foreground sm:px-6">Аркуш «Індикаторні» · {updated ? `Завантажено: ${updated}` : "Річні обласні дані"}</div>
    <div className="dashboard-layout">
      <aside className="min-w-0"><div className="filter-panel space-y-3 rounded-lg border bg-card p-4 lg:sticky lg:top-4"><h2 className="panel-title">Фільтри показників</h2><div className="space-y-2"><h3 className="text-xs font-medium">Роки</h3><div className="flex flex-wrap gap-1"><Button size="sm" variant={!selection.length ? "default" : "outline"} aria-pressed={!selection.length} onClick={() => setSelection([])}>Усі роки</Button>{years.map((y) => <Button key={y} size="sm" variant={selection.includes(y) ? "default" : "outline"} aria-pressed={selection.includes(y)} onClick={() => setSelection((p) => p.includes(y) ? p.filter((v) => v !== y) : [...p, y].sort())}>{y}</Button>)}</div></div><Button size="sm" variant="outline" onClick={() => setSelection([])}><RotateCcw />Скинути фільтри</Button><p className="text-xs text-muted-foreground">{selection.length ? selection.join(", ") : "Усі доступні роки"} · {groups.length} груп показників</p></div></aside>
      <main className="min-w-0 space-y-4">
        <div className="flex flex-wrap gap-2" aria-label="Візуалізація">{modes.map(([value, label]) => <Button key={value} size="sm" className="h-auto min-h-8 whitespace-normal text-left" variant={mode === value ? "default" : "outline"} aria-pressed={mode === value} onClick={() => setMode(value)}>{label}</Button>)}{mode === "structure" && <Button size="sm" variant="outline" onClick={() => setRing((p) => !p)}>{ring ? "Кругова діаграма" : "Кільцева діаграма"}</Button>}</div>
        <p className="border-l-2 border-primary pl-3 text-xs leading-relaxed text-muted-foreground">Відсотки наведено без перерахунку з таблиці. Кожна група має власний річний знаменник N; частки різних груп не порівнюються між собою. Показник на 100 тис. населення — не відсоток. Структура показується лише за узгодженого знаменника; нерозкритий залишок позначено окремо.</p>
        {result.unavailable ? <div className="py-8"><p>Не вдалося оновити індикаторні показники.</p><Button className="mt-3" variant="outline" onClick={() => { void refetch(); }}>Спробувати ще раз</Button></div> : !data.length ? <p className="py-8 text-muted-foreground">Індикаторні показники за обрані роки відсутні.</p> : <div className="grid gap-4 xl:grid-cols-2">{groups.map((group) => <IndicatorCharts key={group} group={group} data={data} allData={result.data} mode={mode} ring={ring} />)}</div>}
      </main>
    </div>
    <div className="dashboard-layout dashboard-layout--single"><TopicGuidance section="indicators" /></div>
    <DeveloperFooter />
  </div>;
}