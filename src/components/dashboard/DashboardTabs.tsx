import { Link } from "@tanstack/react-router";
import { Activity, ChartNoAxesCombined, Bug, CalendarDays, TrendingUp } from "lucide-react";
import { Button } from "@/components/ui/button";

type Tab = "cases" | "indicators" | "bites" | "activity" | "incidence";

export function DashboardTabs({ active }: { active: Tab }) {
  return <nav aria-label="Розділи дашборду" className="flex flex-wrap gap-2 border-b bg-card px-4 py-2 sm:px-6">
    <Button asChild variant={active === "cases" ? "default" : "ghost"} size="sm"><Link to="/" search={{ q: "", sort: "total", ascending: false }} aria-current={active === "cases" ? "page" : undefined}><Activity />Випадки</Link></Button>
    <Button asChild variant={active === "indicators" ? "default" : "ghost"} size="sm"><Link to="/indicators" aria-current={active === "indicators" ? "page" : undefined}><ChartNoAxesCombined />Індикаторні показники</Link></Button>
    <Button asChild variant={active === "bites" ? "default" : "ghost"} size="sm"><Link to="/tick-bites" aria-current={active === "bites" ? "page" : undefined}><Bug />Присмоктування кліщів</Link></Button>
    <Button asChild variant={active === "activity" ? "default" : "ghost"} size="sm"><Link to="/tick-activity" aria-current={active === "activity" ? "page" : undefined}><CalendarDays />Активність кліщів</Link></Button>
    <Button asChild variant={active === "incidence" ? "default" : "ghost"} size="sm"><Link to="/incidence" aria-current={active === "incidence" ? "page" : undefined}><TrendingUp />Захворюваність</Link></Button>
  </nav>;
}