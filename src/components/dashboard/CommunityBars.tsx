import { useState } from "react";
import { ChartExportButton } from "@/components/dashboard/ChartExportButton";
import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

type Row = { community: string; total: number };
export function CommunityBars({ rows, selected, onSelect }: { rows: Row[]; selected: string | null; onSelect: (c: string) => void }) {
  const [all, setAll] = useState(false);
  const data = (all ? rows : rows.slice(0, 10)).map((r) => ({ name: r.community, total: r.total }));
  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><div className="flex gap-1 text-xs">
        {[["Топ-10", false], ["Усі громади", true]].map(([l, v]) => (
          <button key={String(l)} type="button" aria-pressed={all === v} onClick={() => setAll(v as boolean)} className={`rounded-md border px-2 py-1 ${all === v ? "border-primary bg-primary text-primary-foreground" : "bg-background"}`}>{l}</button>
        ))}
      </div><ChartExportButton targetId="community-bars-export" fileName="Випадки-за-громадами" /></div>
      <div id="community-bars-export" style={{ height: Math.max(160, data.length * 26 + 40) }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ left: 0, right: 20, top: 4, bottom: 0 }}>
            <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" horizontal={false} />
            <XAxis type="number" allowDecimals={false} fontSize={11} stroke="var(--muted-foreground)" />
            <YAxis type="category" dataKey="name" width={140} fontSize={11} stroke="var(--muted-foreground)" tickLine={false} axisLine={false} />
            <Tooltip cursor={{ fill: "var(--muted)" }} contentStyle={{ background: "var(--card)", borderColor: "var(--border)", borderRadius: 8 }} />
            
            <Bar dataKey="total" name="Випадки за остаточним діагнозом" fill="var(--chart-1)" cursor="pointer" radius={[0, 3, 3, 0]} onClick={(d: { name?: string }) => d.name && onSelect(d.name)}><LabelList dataKey="total" position="right" formatter={(value) => value == null ? "" : Number(value).toLocaleString("uk-UA")} fontSize={10} fill="var(--foreground)"/></Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-2 flex justify-center gap-4 text-xs"><span className="text-chart-1">● Випадки за остаточним діагнозом</span>{selected && <span>Обрано: {selected}</span>}</div>
    </div>
  );
}
