import { InstitutionLogo } from "@/components/dashboard/InstitutionLogo";
import { createFileRoute, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Bug, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DashboardTabs } from "@/components/dashboard/DashboardTabs";
import { DeveloperFooter } from "@/components/dashboard/DeveloperFooter";
import { TickBitesDashboard } from "@/components/dashboard/TickBitesDashboard";
import { TopicGuidance } from "@/components/dashboard/TopicGuidance";
import { tickDataQuery } from "@/lib/ticks-query";

export const Route = createFileRoute("/tick-bites")({
  head: () => ({ meta: [
    { title: "Присмоктування кліщів · Лайм-нагляд Тернопільщини" },
    { name: "description", content: "Місячна та річна динаміка присмоктування кліщів у Тернопільській області." },
  ] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(tickDataQuery),
  component: TickBitesPage,
  errorComponent: TickDataError,
});

function TickDataError({ reset, error }: ErrorComponentProps) {
  const router = useRouter();
  return <div className="min-h-screen"><DashboardTabs active="bites" /><div className="p-6"><p className="mb-3">Не вдалося завантажити дані про присмоктування кліщів із Google Таблиці.</p><p className="mb-4 rounded bg-muted p-3 text-sm text-muted-foreground">Технічна причина: {error instanceof Error ? error.message : String(error)}</p><Button onClick={() => { void router.invalidate(); reset(); }}>Спробувати ще раз</Button></div></div>;
}

function TickBitesPage() {
  const { data, refetch, isFetching } = useSuspenseQuery(tickDataQuery);
  return <div className="min-h-screen">
    <header className="bg-header text-header-foreground"><div className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-6"><InstitutionLogo /><div className="min-w-0 flex-1"><h1 className="font-display text-lg font-extrabold uppercase sm:text-xl">Присмоктування кліщів</h1><p className="text-xs text-header-foreground/75">Тернопільська область · місячна та річна динаміка</p></div><Button variant="outline" size="sm" className="header-button" disabled={isFetching} onClick={() => { void refetch(); }}><RefreshCw className={isFetching ? "animate-spin motion-reduce:animate-none" : ""} />Оновити</Button></div></header>
    <DashboardTabs active="bites" />
    <div className="flex items-center gap-2 border-b bg-card px-4 py-2 text-xs text-muted-foreground sm:px-6"><RefreshCw className="size-3 shrink-0" />Дані з Google Таблиці · аркуш «Присмоктування кліщів» · оновлення автоматично щохвилини</div>
    <div className="dashboard-layout dashboard-layout--single"><main className="min-w-0 space-y-4"><TickBitesDashboard data={data} /><TopicGuidance section="bites" /></main></div>
    <DeveloperFooter />
  </div>;
}
