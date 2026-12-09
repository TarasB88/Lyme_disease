import { useId } from "react";
import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ChartExportButton } from "@/components/dashboard/ChartExportButton";

type Props = { data: { name: string; total: number }[]; color?: string; fileName?: string };

export function DistributionChart({ data, color = "var(--chart-1)", fileName = "Розподіл-показників" }: Props) {
  const exportId = `distribution-chart-${useId().replaceAll(":", "")}`;
  return (
    <div className="min-w-0">
      <div className="mb-2 flex justify-end"><ChartExportButton targetId={exportId} fileName={fileName} /></div>
      <div id={exportId} className="h-60 min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ left: 0, right: 42, top: 12, bottom: 0 }}>
          <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" horizontal={false} />
          <XAxis type="number" allowDecimals={false} fontSize={11} stroke="var(--muted-foreground)" />
          <YAxis type="category" dataKey="name" width={115} fontSize={11} stroke="var(--muted-foreground)" tickLine={false} axisLine={false} />
          <Tooltip cursor={{ fill: "var(--muted)" }} contentStyle={{ background: "var(--card)", borderColor: "var(--border)", color: "var(--foreground)", borderRadius: 8 }} />
          <Bar dataKey="total" name="Випадки" fill={color} barSize={24} radius={[0, 3, 3, 0]}><LabelList dataKey="total" position="right" formatter={(value) => value == null ? "" : Number(value).toLocaleString("uk-UA")} fontSize={11} fill="var(--foreground)" /></Bar>
        </BarChart>
      </ResponsiveContainer>
      </div>
    </div>
  );
}