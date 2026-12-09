import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

export type CaseMapPoint = { lat: number; lng: number; label: string; community: string; district: string };
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]!);

export function CasePointsMap({ points }: { points: CaseMapPoint[] }) {
  const host = useRef<HTMLDivElement | null>(null);
  const map = useRef<L.Map | null>(null);
  const markers = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!host.current || map.current) return;
    const instance = L.map(host.current, { scrollWheelZoom: false }).setView([49.55, 25.6], 8);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 18,
    }).addTo(instance);
    markers.current = L.layerGroup().addTo(instance);
    map.current = instance;
    const resize = () => instance.invalidateSize();
    requestAnimationFrame(resize);
    return () => {
      instance.remove();
      map.current = null;
      markers.current = null;
    };
  }, []);

  useEffect(() => {
    if (!map.current || !markers.current) return;
    markers.current.clearLayers();
    for (const point of points) {
      if (!Number.isFinite(point.lat) || !Number.isFinite(point.lng) || point.lat < 48 || point.lat > 51 || point.lng < 24 || point.lng > 27) continue;
      L.circleMarker([point.lat, point.lng], {
        radius: 5,
        color: "#ffffff",
        weight: 1,
        fillColor: "#dc2626",
        fillOpacity: 0.82,
      }).bindPopup(
        `<strong>${escapeHtml(point.label)}</strong><br/>${escapeHtml(point.community)}<br/>${escapeHtml(point.district)}`,
      ).addTo(markers.current);
    }
  }, [points]);

  return <div className="space-y-2">
    <div ref={host} className="h-[420px] w-full overflow-hidden rounded-md border" role="application" aria-label="Карта геокодованих випадків хвороби Лайма" />
    <p className="text-xs text-muted-foreground">На карті показано лише записи з перевіреними координатами. Записи без геоприв’язки залишаються в аналітиці за громадою та районом. Геокодування виконується за вкладкою «Перелік ензоотичних тер».</p>
    <p className="text-xs text-muted-foreground">Геокодованих записів на карті: {points.length}</p>
  </div>;
}
