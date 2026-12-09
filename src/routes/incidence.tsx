import { InstitutionLogo } from "@/components/dashboard/InstitutionLogo";
import { createFileRoute, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Activity, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DashboardTabs } from "@/components/dashboard/DashboardTabs";
import { DeveloperFooter } from "@/components/dashboard/DeveloperFooter";
import { IncidenceDashboard } from "@/components/dashboard/IncidenceDashboard";
import { incidenceQuery } from "@/lib/incidence-query";

export const Route = createFileRoute("/incidence")({
  head: () => ({ meta: [
    { title: "Захворюваність · Лайм-нагляд Тернопільщини" },
    { name: "description", content: "Річна динаміка захворюваності на хворобу Лайма в Україні та Тернопільській області, а також показники дослідження кліщів." },
  ] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(incidenceQuery),
  component: IncidencePage,
  errorComponent: IncidenceError,
});

function IncidenceError({ reset, error }: ErrorComponentProps) {
  const router = useRouter();
  return <div className="min-h-screen"><DashboardTabs active="incidence"/><div className="p-6"><p className="mb-3">Не вдалося завантажити аркуш «Захворюваність».</p><Button onClick={() => { void router.invalidate(); reset(); }}>Спробувати ще раз</Button></div></div>;
}

function IncidencePage() {
  const { data, refetch, isFetching } = useSuspenseQuery(incidenceQuery);
  return <div className="min-h-screen">
    <header className="bg-header text-header-foreground"><div className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-6"><InstitutionLogo /><div className="min-w-0 flex-1"><h1 className="font-display text-lg font-extrabold uppercase sm:text-xl">Захворюваність — хвороба Лайма</h1><p className="text-xs text-header-foreground/75">Україна та Тернопільська область · річна динаміка</p></div><Button variant="outline" size="sm" className="header-button" disabled={isFetching} onClick={() => { void refetch(); }}><RefreshCw className={isFetching ? "animate-spin motion-reduce:animate-none" : ""}/>Оновити</Button></div></header>
    <DashboardTabs active="incidence"/>
    <div className="dashboard-layout dashboard-layout--single"><main className="min-w-0 space-y-4">{data.length ? <IncidenceDashboard data={data}/> : <p className="py-12 text-center text-muted-foreground">У джерелі поки немає заповнених річних рядків.</p>}</main></div>
    <DeveloperFooter />
  </div>;
}
