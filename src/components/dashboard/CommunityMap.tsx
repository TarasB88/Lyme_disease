import { useEffect, useMemo, useState } from "react";
import { ChartExportButton } from "@/components/dashboard/ChartExportButton";

type Feature = { properties: { name: string; key: string; kind: "district" | "community" }; geometry: { coordinates: number[][][] } };
type Mode = "district" | "community";
type Props = {
  districtCounts: Map<string, number>;
  communityCounts: Map<string, number>;
  selectedDistrict: string | null;
  selectedCommunity: string | null;
  onSelectDistrict: (key: string) => void;
  onSelectCommunity: (key: string) => void;
  periodLabel: string;
};
const W = 420, H = 520;

function project(features: Feature[]) {
  const pts = features.flatMap((f) => f.geometry.coordinates.flat());
  if (!pts.length) return [];
  const xs = pts.map((p) => p[0]!), ys = pts.map((p) => p[1]!);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const k = Math.cos(((y0 + y1) / 2) * Math.PI / 180);
  const s = Math.min((W - 20) / ((x1 - x0) * k), (H - 20) / (y1 - y0));
  const ox = (W - (x1 - x0) * k * s) / 2, oy = (H - (y1 - y0) * s) / 2;
  const px = (x: number) => ox + (x - x0) * k * s, py = (y: number) => oy + (y1 - y) * s;
  return features.map((f) => {
    const ring = f.geometry.coordinates[0] ?? [];
    return {
      ...f.properties,
      d: f.geometry.coordinates.map((r) => r.map((p, i) => `${i ? "L" : "M"}${px(p[0]!).toFixed(1)},${py(p[1]!).toFixed(1)}`).join("") + "Z").join(" "),
      cx: px(ring.reduce((a, p) => a + p[0]!, 0) / (ring.length || 1)),
      cy: py(ring.reduce((a, p) => a + p[1]!, 0) / (ring.length || 1)),
    };
  });
}

export function CommunityMap(p: Props) {
  const [mode, setMode] = useState<Mode>("district");
  const [geo, setGeo] = useState<Feature[]>([]);
  const [hover, setHover] = useState<string | null>(null);
  useEffect(() => { void fetch("/ternopil-reference.geojson").then((r) => r.json()).then((g) => setGeo(g.features)); }, []);
  const shapes = useMemo(() => project(geo.filter((f) => f.properties.kind === mode)), [geo, mode]);
  const counts = mode === "district" ? p.districtCounts : p.communityCounts;
  const selected = mode === "district" ? p.selectedDistrict : p.selectedCommunity;
  const select = mode === "district" ? p.onSelectDistrict : p.onSelectCommunity;
  const max = Math.max(1, ...counts.values());
  const info = shapes.find((s) => s.key === (hover ?? selected));
  return (
    <div className="relative">
      <div className="mb-2 flex flex-wrap items-center gap-1 rounded-lg bg-secondary p-1">
        {(["district", "community"] as const).map((m) => (
          <button key={m} type="button" onClick={() => { setMode(m); setHover(null); }} className={`flex-1 rounded-md px-3 py-1.5 text-xs font-semibold ${mode === m ? "bg-card text-primary shadow-sm" : "text-muted-foreground"}`}>
            {m === "district" ? "Райони" : "Громади (ОТГ)"}
          </button>
        ))}
      <ChartExportButton targetId="community-map-export" fileName="Карта-районів-та-громад" />
      </div>
      <svg id="community-map-export" viewBox={`0 0 ${W} ${H}`} className="h-auto max-h-[460px] w-full" role="img" aria-label={mode === "district" ? "Карта районів" : "Карта громад"} data-testid="community-map">
        {shapes.map((s) => {
          const n = counts.get(s.key) ?? 0;
          const active = selected === s.key || hover === s.key;
          return (
            <g key={s.name}>
              <path d={s.d} fill={n ? `color-mix(in srgb, var(--chart-1) ${Math.round(18 + (n / max) * 72)}%, var(--card))` : "var(--secondary)"} stroke={active ? "var(--chart-1)" : "var(--border)"} strokeWidth={active ? 3 : 1.2} className="cursor-pointer"
                onMouseEnter={() => setHover(s.key)} onMouseLeave={() => setHover(null)} onClick={() => select(s.key)}><title>{`${s.name}: ${n}`}</title></path>
              {mode === "district" ? <>
                <text x={s.cx} y={s.cy} textAnchor="middle" className="pointer-events-none fill-foreground text-[11px] font-semibold">{s.name.replace(/ район$/, "")}</text>
                <text x={s.cx} y={s.cy + 16} textAnchor="middle" className="pointer-events-none fill-foreground text-[13px] font-extrabold">{n}</text>
              </> : n > 0 && <text x={s.cx} y={s.cy} textAnchor="middle" className="pointer-events-none fill-foreground text-[11px] font-extrabold">{n}</text>}
            </g>
          );
        })}
      </svg>
      {info && <div className="pointer-events-none absolute right-2 top-12 w-52 rounded-lg border bg-card/95 p-3 text-xs shadow-lg">
        <p className="mb-1 font-bold text-primary">{info.name}</p>
        <p>Випадки: <b>{counts.get(info.key) ?? 0}</b></p>
        <p className="text-muted-foreground">{p.periodLabel}</p>
      </div>}
      <p className="mt-2 text-center text-xs text-muted-foreground">Натисніть на {mode === "district" ? "район" : "громаду"}, щоб відфільтрувати дашборд</p>
    </div>
  );
}
