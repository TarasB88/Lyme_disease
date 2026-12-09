import { createFileRoute, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { queryOptions, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useMemo, useState, useEffect } from "react";
import { Area, ComposedChart, CartesianGrid, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { getCases } from "@/lib/cases.functions";
import type { CaseMode } from "@/lib/lyme-data";
import { CasePointsMap } from "@/components/dashboard/CasePointsMap";
import { DashboardTabs } from "@/components/dashboard/DashboardTabs";
import { DeveloperFooter } from "@/components/dashboard/DeveloperFooter";
import { InstitutionLogo } from "@/components/dashboard/InstitutionLogo";
import { AGE_GROUPS, ALL, applyFilters, communityKey, defaultYear, communityTable, countsByCommunity, median, monthlySeries, residenceCounts, uniq, type Filters } from "@/lib/cases";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { FlaskConical, RefreshCw, Maximize, Minimize, RotateCcw } from "lucide-react";
import { DistributionChart } from "@/components/dashboard/DistributionChart";
import { ChartExportButton } from "@/components/dashboard/ChartExportButton";
import { CommunityMap } from "@/components/dashboard/CommunityMap";
import { CommunityBars } from "@/components/dashboard/CommunityBars";
import { TopicGuidance } from "@/components/dashboard/TopicGuidance";
import { seasonalForecast } from "@/lib/epi";
import { EpidemiologicalOverview } from "@/components/dashboard/EpidemiologicalOverview";
import { communityView, forecastChartData, type CommunitySort } from "@/lib/dashboard-view";

const casesQuery = (mode: CaseMode) => queryOptions({ queryKey: ["cases", mode], queryFn: () => getCases({ data: { mode } }), staleTime: 10 * 60_000 });

export const Route = createFileRoute("/")({
  validateSearch: (search: Record<string, unknown>) => ({
    q: typeof search["q"] === "string" ? search["q"] : "",
    sort: typeof search["sort"] === "string" ? search["sort"] : "total",
    ascending: search["ascending"] === true,
  }),
  head: () => ({
    meta: [
      { title: "Випадки · Лайм-нагляд Тернопільщини" },
      { name: "description", content: "Агреговані дані про зареєстровані випадки хвороби Лайма в Тернопільській області." },
      { property: "og:title", content: "Випадки · Лайм-нагляд Тернопільщини" },
      { property: "og:description", content: "Агреговані дані про випадки хвороби Лайма в Тернопільській області." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(casesQuery("valid")),
  component: Dashboard,
  errorComponent: DashError,
  notFoundComponent: () => <p className="p-8">Не знайдено</p>,
});

function DashError({ reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 p-8 text-center">
      <p className="text-lg font-semibold">Не вдалося завантажити дані з таблиці</p>
      <Button onClick={() => { router.invalidate(); reset(); }}>Спробувати ще раз</Button>
    </div>
  );
}

const MONTHS = ["січ", "лют", "бер", "кві", "тра", "чер", "лип", "сер", "вер", "жов", "лис", "гру"];
const fmtMonth = (m: string) => `${MONTHS[Number(m.slice(5, 7)) - 1] ?? ""} ${m.slice(2, 4)}`;

function Dashboard() {
  const [mode, setMode] = useState<CaseMode>("valid");
  const queryClient = useQueryClient();
  const { data: payload, dataUpdatedAt, isFetching } = useSuspenseQuery(casesQuery(mode));
  const data = payload.records;
  const metrics = payload.metrics;
  const [fullscreen, setFullscreen] = useState(false);
  const [showForecast, setShowForecast] = useState(false);
  const { q, sort, ascending } = Route.useSearch();
  const navigate = Route.useNavigate();
  const sortKeys: CommunitySort[] = ["community", "district", "total", "medianAge"];
  const sortKey = sortKeys.includes(sort as CommunitySort) ? sort as CommunitySort : "total";
  const setSort = (key: CommunitySort) => { void navigate({ search: (prev) => ({ ...prev, sort: key, ascending: key === sortKey ? !ascending : key === "community" || key === "district" }), replace: true, resetScroll: false }); };
  const [updated, setUpdated] = useState("");
  useEffect(() => { setUpdated(new Date(dataUpdatedAt).toLocaleString("uk-UA")); }, [dataUpdatedAt]);
  useEffect(() => {
    const sync = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);
  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch { setFullscreen(false); }
  };
  const years = useMemo(() => uniq(data.map((r) => r.reportYear == null ? r.date?.slice(0, 4) ?? null : String(r.reportYear))), [data]);
  const dy = defaultYear(years);
  const initial: Filters = { years: dy ? [dy] : [], months: [], district: ALL, community: ALL, age: ALL };
  const [f, setF] = useState<Filters>(initial);
  const [classificationFilter, setClassificationFilter] = useState("all");
  const set = (k: Exclude<keyof Filters, "years" | "months">) => (v: string) => setF((p) => ({ ...p, [k]: v, ...(k === "district" ? { community: ALL } : {}) }));

  const districts = useMemo(() => uniq(data.map((r) => r.district)), [data]);
  const communities = useMemo(() => uniq(data.filter((r) => f.district === ALL || r.district === f.district).map((r) => r.community)), [data, f.district]);

  const rows = useMemo(() => applyFilters(data, f).filter((r) => classificationFilter === "all" || r.classificationGroup === classificationFilter), [data, f, classificationFilter]);
  const mapRows = useMemo(() => applyFilters(data, { ...f, community: ALL, district: ALL }), [data, f]);
  const mapCounts = useMemo(() => countsByCommunity(mapRows), [mapRows]);
  const districtCounts = useMemo(() => countsByCommunity(mapRows.map((r) => ({ ...r, community: r.district }))), [mapRows]);
  const keyToDistrict = useMemo(() => new Map(districts.map((d) => [communityKey(d), d])), [districts]);
  const onDistrictSelect = (key: string) => {
    const hit = keyToDistrict.get(key);
    if (hit) setF((p) => ({ ...p, district: p.district === hit ? ALL : hit, community: ALL }));
  };
  const keyToCommunity = useMemo(() => {
    const m = new Map<string, { community: string; district: string | null }>();
    for (const r of data) if (r.community) m.set(communityKey(r.community), { community: r.community, district: r.district });
    return m;
  }, [data]);
  const selectedKey = f.community === ALL ? null : communityKey(f.community);
  const onMapSelect = (key: string) => {
    const hit = keyToCommunity.get(key);
    if (!hit) return;
    setF((p) => (p.community === hit.community ? { ...p, community: ALL } : { ...p, community: hit.community, district: hit.district ?? ALL }));
  };
  const periodLabel = `${f.years.length ? f.years.join(", ") : "Усі роки"} · ${f.months.length ? f.months.map((m) => MONTHS[Number(m) - 1]).join(", ") : "усі місяці"}`;
  const series = useMemo(() => monthlySeries(rows), [rows]);
  const forecast = useMemo(() => {
    const base = applyFilters(data, { ...f, years: [], months: [] });
    const last = monthlySeries(data).at(-1)?.month;
    return last ? seasonalForecast(base, last, 6) : [];
  }, [data, f]);
  const chartData = useMemo(() => forecastChartData(series, forecast, showForecast), [series, forecast, showForecast]);
  const table = useMemo(() => communityTable(rows), [rows]);
  const visibleTable = useMemo(() => communityView(table, q, sortKey, ascending), [table, q, sortKey, ascending]);
  const ages = rows.flatMap((r) => (r.age == null ? [] : [r.age]));
  const med = median(ages);
  const children = ages.filter((a) => a < 18).length;
  const pct = (n: number) => (rows.length ? `${((n / rows.length) * 100).toFixed(1)}%` : "—");

  const districtData = districts.map((name) => ({ name: name.replace(/ район$/, ""), total: rows.filter((r) => r.district === name).length }));
  const ageData = AGE_GROUPS.map((g) => ({ name: g.label, total: rows.filter((r) => r.age != null && r.age >= g.min && r.age <= g.max).length }));
  const residenceData = residenceCounts(rows);

  return (
    <div className="min-h-screen">
      <header className="bg-header text-header-foreground">
        <div className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-6">
          <InstitutionLogo />
          <div className="min-w-0 flex-1">
            <h1 className="font-display text-lg font-extrabold uppercase sm:text-xl">Епіднагляд за хворобою Лайма — Тернопільська область</h1>
            <p className="text-xs text-header-foreground/75">Випадки · {data.length} випадків з остаточним діагнозом</p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" className="header-button" onClick={() => { void getCases({ data: { mode, forceRefresh: true } }).then((fresh) => queryClient.setQueryData(["cases", mode], fresh)); }} disabled={isFetching}>
              <RefreshCw className={`size-4 ${isFetching ? "animate-spin motion-reduce:animate-none" : ""}`} />Оновити
            </Button>
            <Button variant="outline" size="icon" className="header-button size-8" onClick={() => { void toggleFullscreen(); }} aria-label={fullscreen ? "Вийти з повного екрана" : "На весь екран"} title={fullscreen ? "Вийти з повного екрана" : "На весь екран"}>
              {fullscreen ? <Minimize className="size-4" /> : <Maximize className="size-4" />}
            </Button>
          </div>
        </div>
      </header>
      <DashboardTabs active="cases" />
      <div className="flex items-center gap-2 border-b bg-card px-4 py-2 text-xs text-muted-foreground sm:px-6">
        <RefreshCw className="size-3 shrink-0" />
        <span>Дані з Google Таблиці{updated ? ` · Завантажено: ${updated}` : ""}</span>
      </div>

      <div className="dashboard-layout">
        <aside className="min-w-0">
          <div className="filter-panel space-y-3 rounded-lg border bg-card p-4 lg:sticky lg:top-4">
            <h2 className="panel-title">Фільтри</h2>
          <div className="space-y-2"><h3 className="text-xs font-medium">Режим даних</h3><div className="grid grid-cols-2 gap-1">{([["valid","Валідні"],["all","Усі записи"],["possible","Можливі"],["rejected","Відхилені"]] as [CaseMode,string][]).map(([value,label]) => <Button key={value} size="sm" variant={mode === value ? "default" : "outline"} onClick={() => { setMode(value); setClassificationFilter("all"); setF((p) => ({ ...p, years: [], months: [], district: ALL, community: ALL, age: ALL })); }}>{label}</Button>)}</div></div>
          <Chips label="Роки" all="Усі роки" items={years.map((y) => [y, y] as [string, string])} value={f.years} onChange={(v) => setF((p) => ({ ...p, years: v }))} />
          <Chips label="Місяці" all="Усі місяці" items={MONTHS.map((m, i) => [String(i + 1).padStart(2, "0"), m] as [string, string])} value={f.months} onChange={(v) => setF((p) => ({ ...p, months: v }))} cols />
          <Pick label="Район" value={f.district} onChange={set("district")} items={[[ALL, "Усі райони"], ...districts.map((d) => [d, d] as [string, string])]} />
          <Pick label="Громада" value={f.community} onChange={set("community")} items={[[ALL, "Усі громади"], ...communities.map((d) => [d, d] as [string, string])]} />
          <Pick label="Класифікація" value={classificationFilter} onChange={setClassificationFilter} items={[["all", "Усі класифікації"], ...["Підтверджений", "Ймовірний", "Можливий", "Відхилений", "Не визначено"].map((v) => [v, v] as [string, string])]} />
          <Pick label="Вік" value={f.age} onChange={set("age")} items={[[ALL, "Усі вікові групи"], ...AGE_GROUPS.map((a) => [a.id, a.label] as [string, string])]} />
            <Button variant="outline" size="sm" className="w-full" onClick={() => { setF(initial); setClassificationFilter("all"); setMode("valid"); }}><RotateCcw className="size-3.5" />Скинути фільтри</Button>
            <p className="text-xs text-muted-foreground">Знайдено записів: {rows.length} з {data.length}</p>
          </div>
        </aside>
        <main className="min-w-0 space-y-4">
        <p className="rounded-md border-l-2 border-primary bg-card px-3 py-2 text-xs leading-relaxed text-muted-foreground">За замовчуванням показано валідні випадки: статус «Закритий», остаточний діагноз «Хвороба Лайма», область реєстрації — Тернопільська або не вказана, класифікація — підтверджений чи ймовірний. Сирі записи ЕЛІССЗ можуть бути чисельно більшими. Для офіційного порівняння використовуйте вкладку «Захворюваність»: 248 випадків за 2024 рік і 362 за 2025 рік (дані звітної вкладки; не підмінюються сирим вивантаженням). Поточний режим: {mode === "valid" ? "валідні" : mode === "all" ? "усі записи" : mode === "possible" ? "можливі" : "відхилені"}.</p>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <Kpi label="Усього випадків" value={rows.length} tone="total" />
          <Kpi label="Медіана віку" value={med == null ? "—" : `${med}`} sub="років" tone="age" />
          <Kpi label="Діти до 18 років" value={children} sub={pct(children)} tone="children" />
        </div>
        <section className="chart-panel">
          <h2 className="panel-title">Валідні випадки за звітними роками</h2>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
            {metrics.byYear.map((item) => <div key={item.year} className="rounded-md border bg-card p-3 text-center"><p className="text-xs text-muted-foreground">{item.year}</p><p className="text-2xl font-bold text-primary">{item.valid.toLocaleString("uk-UA")}</p><p className="text-xs text-muted-foreground">валідних із {item.total.toLocaleString("uk-UA")} записів</p></div>)}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">Агрегати формуються на Worker до передавання даних у браузер. Геокодовано: {metrics.geoMatched}; без координат: {metrics.withoutGeo}.</p>
        </section>

        {/* Epidemiological overview temporarily hidden at user request. */}
        <section className="chart-panel"><h2 className="panel-title">Географія випадків</h2><CasePointsMap points={rows.filter((r) => r.geoMatched && r.lat != null && r.lng != null).map((r) => ({ lat: r.lat!, lng: r.lng!, label: r.settlement ?? "Населений пункт не вказано", community: r.community ?? "Громада не визначена", district: r.district ?? "Район не визначений" }))} /></section>
        <div className="grid gap-4 xl:grid-cols-2">
        <section className="chart-panel">
          <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="panel-title mb-0">Динаміка випадків за місяцями</h2><div className="flex flex-wrap items-center gap-2"><Button variant={showForecast ? "default" : "outline"} size="sm" aria-pressed={showForecast} disabled={!forecast.length} onClick={() => setShowForecast((v) => !v)}>Прогноз</Button><ChartExportButton targetId="cases-monthly-chart" fileName="Динаміка-випадків-за-місяцями" /></div></div>
          <p className="mb-4 text-xs text-muted-foreground">За датою остаточного діагнозу</p>
          <div id="cases-monthly-chart" className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="month" tickFormatter={fmtMonth} fontSize={11} stroke="var(--muted-foreground)" />
                <YAxis allowDecimals={false} fontSize={11} stroke="var(--muted-foreground)" />
                <Tooltip labelFormatter={(m) => fmtMonth(String(m))} contentStyle={{ borderRadius: 8, borderColor: "var(--border)" }} />
                <Area type="monotone" dataKey="total" name="Усі випадки" stroke="var(--chart-1)" fill="var(--chart-1)" fillOpacity={0.18} strokeWidth={2} />
                {showForecast && <Area type="monotone" dataKey="band" name="Орієнтовний 95% інтервал" stroke="none" fill="var(--chart-4)" fillOpacity={0.2} isAnimationActive={false} />}
                {showForecast && <Line type="monotone" dataKey="forecast" name="Прогноз" stroke="var(--chart-4)" strokeWidth={2} strokeDasharray="5 4" dot={{ r: 2 }} isAnimationActive={false} />}
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-3 flex flex-wrap justify-center gap-4 text-xs"><span className="text-chart-1">● Усі випадки</span>{showForecast && forecast.length > 0 && <span className="text-chart-4">┅ Прогноз (сезонне середнє) · орієнтовний 95% інтервал</span>}</div>
          {showForecast && <p className="mt-3 text-xs text-muted-foreground" role="note">Прогноз на 6 місяців після останнього місяця в джерелі. Використовує історію за всі роки й місяці для обраної території, віку. Коридор — нормальне наближення на основі кількості та міжрічної варіації; фактичне покриття 95% не перевірене. Це кількість випадків, не ризик зараження чи показник на 100 тис. населення.</p>}
          {!forecast.length && <p className="mt-3 text-xs text-muted-foreground">Недостатньо історії для прогнозу: потрібні щонайменше два попередні роки для відповідних місяців.</p>}
        </section>
        <section className="chart-panel"><h2 className="panel-title">Розподіл за районами</h2><DistributionChart data={districtData} color="var(--chart-3)" fileName="Розподіл-випадків-за-районами" /></section>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <section className="chart-panel"><h2 className="panel-title">Міське та сільське населення</h2><DistributionChart data={residenceData} color="var(--chart-2)" fileName="Міське-та-сільське-населення" /><p className="mt-2 text-xs text-muted-foreground">За типом населеного пункту проживання; назви пунктів не показуються.</p></section>
          <section className="chart-panel"><h2 className="panel-title">Вікові групи</h2><DistributionChart data={ageData} color="var(--chart-4)" fileName="Вікові-групи" /></section>
        </div>
        <div>
        <section className="chart-panel">
          <h2 className="panel-title">Карта районів і громад</h2>
          <CommunityMap districtCounts={districtCounts} communityCounts={mapCounts} selectedDistrict={f.district === ALL ? null : communityKey(f.district)} selectedCommunity={selectedKey} onSelectDistrict={onDistrictSelect} onSelectCommunity={onMapSelect} periodLabel={periodLabel} />
        </section>
        </div>

        <section className="chart-panel">
          <h2 className="panel-title mb-3">Випадки за громадами</h2>
          <p className="mb-3 text-xs text-muted-foreground">Ранжування за кількістю випадків, не за ризиком захворювання. Частки обчислені від усіх {rows.length} випадків за активними фільтрами.</p>
          <CommunityBars rows={table} selected={f.community === ALL ? null : f.community} onSelect={(c) => onMapSelect(communityKey(c))} />
          <div className="my-3 flex flex-wrap items-center gap-3">
            <input type="search" value={q} onChange={(e) => { const value = e.target.value; void navigate({ search: (prev) => ({ ...prev, q: value }), replace: true, resetScroll: false }); }} placeholder="Пошук громади…" aria-label="Пошук громади" className="h-9 w-full max-w-xs rounded-md border bg-background px-3 text-sm" />
            <span className="text-xs text-muted-foreground" role="status">Громад у таблиці: {visibleTable.length} з {table.length}</span>
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                {([["community", "Громада"], ["district", "Район"], ["total", "Усього"], ["medianAge", "Медіана віку"]] as [CommunitySort, string][]).map(([key, label]) => (
                  <TableHead key={key} className={key === "community" || key === "district" ? "" : "text-right"} aria-sort={sortKey === key ? ascending ? "ascending" : "descending" : "none"}>
                    <button type="button" className="whitespace-nowrap rounded-sm py-2 focus-visible:ring-2 focus-visible:ring-ring" onClick={() => setSort(key)}>{label}{sortKey === key ? ascending ? " ↑" : " ↓" : " ↕"}</button>
                  </TableHead>
                ))}
                <TableHead className="text-right" aria-sort={sortKey === "total" ? ascending ? "ascending" : "descending" : "none"}><button type="button" onClick={() => setSort("total")} className="whitespace-nowrap rounded-sm py-2 focus-visible:ring-2 focus-visible:ring-ring">Частка ↕</button></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visibleTable.map((r) => (
                <TableRow key={r.community} className={`cursor-pointer ${selectedKey === communityKey(r.community) ? "bg-secondary" : ""}`} onClick={() => onMapSelect(communityKey(r.community))}>
                  <TableCell className="font-medium"><button type="button" aria-pressed={selectedKey === communityKey(r.community)} className="rounded-sm text-left focus-visible:ring-2 focus-visible:ring-ring" onClick={(event) => { event.stopPropagation(); onMapSelect(communityKey(r.community)); }}>{r.community}</button></TableCell>
                  <TableCell className="text-muted-foreground">{r.district}</TableCell>
                  <TableCell className="text-right font-mono">{r.total}</TableCell>
                  <TableCell className="text-right font-mono">{r.medianAge ?? "—"}</TableCell>
                  <TableCell className="text-right font-mono"><span>{pct(r.total)}</span><span className="mt-1 block h-1 w-16 overflow-hidden rounded-full bg-muted" aria-hidden="true"><span className="block h-full bg-primary" style={{ width: `${rows.length ? r.total / rows.length * 100 : 0}%` }} /></span></TableCell>
                </TableRow>
              ))}
              {!visibleTable.length && <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground">{table.length ? "За цим пошуком громад не знайдено" : "Немає даних за обраними фільтрами"}</TableCell></TableRow>}
            </TableBody>
          </Table>
        </section>
        </main>
      </div>
      <div className="dashboard-layout dashboard-layout--single"><TopicGuidance section="cases" /></div>
      <DeveloperFooter />
    </div>
  );
}

function Kpi({ label, value, sub, tone }: { label: string; value: number | string; sub?: string; tone: string }) {
  return (
    <Card className={`kpi kpi-${tone} gap-0 p-4 text-center`}>
      <p className="text-[11px] font-bold uppercase">{label}</p>
      <p className="mt-2 font-display text-3xl font-extrabold leading-none">{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">{sub ?? "випадків"}</p>
    </Card>
  );
}

function Pick({ label, value, onChange, items }: { label: string; value: string; onChange: (v: string) => void; items: [string, string][] }) {
  return (
    <label className="block min-w-0 space-y-1 text-xs font-medium text-foreground">
      <span>{label}</span>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger className="w-full bg-background text-foreground"><SelectValue /></SelectTrigger>
        <SelectContent>{items.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
      </Select>
    </label>
  );
}

function Chips({ label, all, items, value, onChange, cols }: { label: string; all: string; items: [string, string][]; value: string[]; onChange: (v: string[]) => void; cols?: boolean }) {
  const toggle = (v: string) => {
    const next = value.includes(v) ? value.filter((x) => x !== v) : [...value, v].sort();
    onChange(next.length === items.length ? [] : next);
  };
  const chip = (on: boolean) => `rounded-md border px-2 py-1 text-xs transition-colors ${on ? "border-primary bg-primary text-primary-foreground" : "bg-background text-foreground hover:bg-secondary"}`;
  return (
    <div className="space-y-1 text-xs font-medium">
      <span>{label}</span>
      <div className={cols ? "grid grid-cols-4 gap-1" : "flex flex-wrap gap-1"}>
        <button type="button" aria-pressed={!value.length} className={`${chip(!value.length)} ${cols ? "col-span-4" : ""}`} onClick={() => onChange([])}>{all}</button>
        {items.map(([v, l]) => <button key={v} type="button" aria-pressed={value.includes(v)} className={chip(value.includes(v))} onClick={() => toggle(v)}>{l}</button>)}
      </div>
    </div>
  );
}
