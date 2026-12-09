import { InstitutionLogo } from "@/components/dashboard/InstitutionLogo";
import { createFileRoute, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Maximize2, Minimize2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DashboardTabs } from "@/components/dashboard/DashboardTabs";
import { DeveloperFooter } from "@/components/dashboard/DeveloperFooter";
import { TickActivityDashboard } from "@/components/dashboard/TickActivityDashboard";
import { TickBiotopeMap } from "@/components/dashboard/TickBiotopeMap";
import { TopicGuidance } from "@/components/dashboard/TopicGuidance";
import { tickDataQuery } from "@/lib/ticks-query";
import { tickMapQuery } from "@/lib/tick-map-query";

export const Route = createFileRoute("/tick-activity")({
  head: () => ({
    meta: [
      { title: "Активність кліщів · Лайм-нагляд Тернопільщини" },
      {
        name: "description",
        content: "Сезонна активність кліщів та інтерактивна карта біотопів у Тернопільській області.",
      },
    ],
  }),
  loader: ({ context }) => Promise.all([
    context.queryClient.ensureQueryData(tickDataQuery),
    context.queryClient.ensureQueryData(tickMapQuery),
  ]),
  component: TickActivityPage,
  errorComponent: TickActivityError,
});

function TickActivityError({ reset, error }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <div className="min-h-screen">
      <DashboardTabs active="activity" />
      <div className="p-6">
        <p className="mb-3">Не вдалося завантажити дані про активність кліщів.</p>
        <p className="mb-4 rounded bg-muted p-3 text-sm text-muted-foreground">
          Технічна причина: {error instanceof Error ? error.message : String(error)}
        </p>
        <Button onClick={() => { void router.invalidate(); reset(); }}>Спробувати ще раз</Button>
      </div>
    </div>
  );
}

function TickActivityPage() {
  const { data, refetch: refetchActivity, isFetching: activityFetching } = useSuspenseQuery(tickDataQuery);
  const { data: mapData, refetch: refetchMap, isFetching: mapFetching } = useSuspenseQuery(tickMapQuery);
  const isFetching = activityFetching || mapFetching;
  const pageRef = useRef<HTMLDivElement | null>(null);
  const [pageFullscreen, setPageFullscreen] = useState(false);

  useEffect(() => {
    const syncFullscreen = () => setPageFullscreen(document.fullscreenElement === pageRef.current);
    document.addEventListener("fullscreenchange", syncFullscreen);
    return () => document.removeEventListener("fullscreenchange", syncFullscreen);
  }, []);

  const togglePageFullscreen = async () => {
    const page = pageRef.current;
    if (!page) return;
    try {
      if (document.fullscreenElement === page) await document.exitFullscreen();
      else if (!document.fullscreenElement) await page.requestFullscreen();
    } catch {
      // Keep the page in its normal layout if fullscreen is denied by the browser.
    }
  };

  return (
    <div ref={pageRef} className={pageFullscreen ? "h-screen w-screen overflow-y-auto bg-background" : "min-h-screen"}>
      <header className="bg-header text-header-foreground">
        <div className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-6">
          <InstitutionLogo />
          <div className="min-w-0 flex-1">
            <h1 className="font-display text-lg font-extrabold uppercase sm:text-xl">Період активності кліщів</h1>
            <p className="text-xs text-header-foreground/75">Тернопільська область · сезонна динаміка та біотопи</p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="header-button"
              disabled={isFetching}
              onClick={() => { void Promise.all([refetchActivity(), refetchMap()]); }}
            >
              <RefreshCw className={isFetching ? "animate-spin motion-reduce:animate-none" : ""} />
              Оновити
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="header-button"
              aria-label={pageFullscreen ? "Вийти з повноекранного режиму сторінки" : "Розгорнути сторінку на весь екран"}
              title={pageFullscreen ? "Згорнути сторінку" : "На весь екран"}
              aria-pressed={pageFullscreen}
              onClick={() => void togglePageFullscreen()}
            >
              {pageFullscreen ? <Minimize2 /> : <Maximize2 />}
              <span className="hidden sm:inline">{pageFullscreen ? "Згорнути сторінку" : "На весь екран"}</span>
            </Button>
          </div>
        </div>
      </header>

      <DashboardTabs active="activity" />
      <div className="flex items-center gap-2 border-b bg-card px-4 py-2 text-xs text-muted-foreground sm:px-6">
        <RefreshCw className="size-3 shrink-0" />
        Активність кліщів — щохвилини · біотопи та випадки по громадах — кожні 5 хвилин
      </div>

      <div className="dashboard-layout dashboard-layout--single">
        <main className="min-w-0 space-y-4">
          <div className="tick-activity-overview-grid">
            <div className="min-w-0">
              <TickBiotopeMap data={mapData} />
            </div>
            <div className="min-w-0">
              <TickActivityDashboard data={data} />
            </div>
          </div>
          <TopicGuidance section="activity" />
        </main>
      </div>

      <DeveloperFooter />
    </div>
  );
}
