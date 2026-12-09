import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type * as Leaflet from "leaflet";
import {
  Download,
  Layers3,
  Map as MapIcon,
  MapPin,
  MapPinned,
  Satellite,
} from "lucide-react";
import {
  BIOTOPE_DENSITY_COLORS,
  biotopeCommunityKey,
  biotopeDensityColor,
  countBiotopesByCommunity,
  type BiotopeRecord,
  type TickMapData,
} from "@/lib/tick-map";

type BoundaryFeature = {
  type: "Feature";
  properties?: { kind?: string; key?: string; name?: string };
  geometry: unknown;
};

type BoundaryCollection = {
  type: "FeatureCollection";
  features: BoundaryFeature[];
};

type BaseMap = "street" | "satellite";

function safeLabel(value: string) {
  const label = document.createElement("span");
  label.textContent = value;
  label.style.whiteSpace = "pre-line";
  return label;
}

function popupContent(title: string, fields: Array<[string, string | null | undefined]>) {
  const root = document.createElement("div");
  const heading = document.createElement("div");
  heading.textContent = title;
  heading.style.fontWeight = "700";
  heading.style.marginBottom = "6px";
  root.append(heading);
  for (const [label, value] of fields) {
    if (!value) continue;
    const line = document.createElement("div");
    line.textContent = `${label}: ${value}`;
    root.append(line);
  }
  return root;
}

function exteriorRings(feature: BoundaryFeature): Leaflet.LatLngExpression[][] {
  const geometry = feature.geometry as { type?: string; coordinates?: unknown };
  const coordinates = geometry.coordinates;
  let polygons: unknown[] = [];
  if (geometry.type === "Polygon" && Array.isArray(coordinates)) {
    polygons = [coordinates];
  } else if (geometry.type === "MultiPolygon" && Array.isArray(coordinates)) {
    polygons = coordinates;
  }

  return polygons.flatMap((polygon) => {
    if (!Array.isArray(polygon) || !Array.isArray(polygon[0])) return [];
    const ring = polygon[0] as number[][];
    return [ring
      .filter((position) => Array.isArray(position) && position.length >= 2)
      .map(([longitude, latitude]) => [latitude, longitude] as Leaflet.LatLngExpression)];
  });
}


function drawOutsideMask(
  context: CanvasRenderingContext2D,
  map: Leaflet.Map,
  districts: BoundaryFeature[],
) {
  context.beginPath();
  const outer = [[45, 18], [54, 18], [54, 34], [45, 34]] as const;
  outer.forEach(([latitude, longitude], index) => {
    const point = map.latLngToContainerPoint([latitude, longitude]);
    if (index === 0) context.moveTo(point.x, point.y);
    else context.lineTo(point.x, point.y);
  });
  context.closePath();
  for (const feature of districts) {
    const geometry = feature.geometry as { type?: string; coordinates?: unknown };
    const polygons = geometry.type === "Polygon" ? [geometry.coordinates]
      : geometry.type === "MultiPolygon" ? geometry.coordinates as unknown[] : [];
    for (const polygon of polygons) {
      if (!Array.isArray(polygon) || !Array.isArray(polygon[0])) continue;
      (polygon[0] as number[][]).forEach(([longitude, latitude], index) => {
        const point = map.latLngToContainerPoint([latitude, longitude]);
        if (index === 0) context.moveTo(point.x, point.y);
        else context.lineTo(point.x, point.y);
      });
      context.closePath();
    }
  }
  context.fillStyle = "#ffffff";
  context.globalAlpha = 1;
  context.fill("evenodd");
}

function drawCommunityPolygons(
  context: CanvasRenderingContext2D,
  map: Leaflet.Map,
  features: BoundaryFeature[],
  countsByKey: Map<string, number>,
  maximum: number,
  showDensity: boolean,
) {
  for (const feature of features) {
    const geometry = feature.geometry as { type?: string; coordinates?: unknown };
    const polygons = geometry.type === "Polygon"
      ? [geometry.coordinates]
      : geometry.type === "MultiPolygon" ? geometry.coordinates as unknown[] : [];
    const key = biotopeCommunityKey(String(feature.properties?.key ?? feature.properties?.name ?? ""));
    const count = countsByKey.get(key) ?? 0;
    context.beginPath();
    for (const polygon of polygons) {
      if (!Array.isArray(polygon)) continue;
      const rings = polygon as unknown[];
      for (const ring of rings) {
        if (!Array.isArray(ring) || ring.length < 3) continue;
        ring.forEach((coordinate, index) => {
          if (!Array.isArray(coordinate) || coordinate.length < 2) return;
          const [longitude, latitude] = coordinate as number[];
          const point = map.latLngToContainerPoint([latitude, longitude]);
          if (index === 0) context.moveTo(point.x, point.y);
          else context.lineTo(point.x, point.y);
        });
        context.closePath();
      }
    }
    context.fillStyle = showDensity ? biotopeDensityColor(count, maximum) : "#ffffff";
    context.globalAlpha = showDensity ? 0.72 : 0.025;
    context.fill("evenodd");
    context.globalAlpha = 0.9;
    context.strokeStyle = showDensity ? "#475569" : "#64748b";
    context.lineWidth = showDensity ? 1 : 0.8;
    context.stroke();
  }
}

const formatCoordinate = (value: number | null) => value == null ? "—" : value.toFixed(5);

const streetTiles = {
  url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
};

const satelliteTiles = {
  url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
  attribution: "Tiles &copy; Esri",
};

function createBaseTileLayer(
  leaflet: typeof import("leaflet"),
  map: Leaflet.Map,
  baseMap: BaseMap,
): Leaflet.TileLayer {
  const source = baseMap === "street" ? streetTiles : satelliteTiles;
  const layer = leaflet.tileLayer(source.url, {
    attribution: source.attribution,
    maxZoom: 19,
    // Required so tile images can be safely drawn into the PNG canvas.
    crossOrigin: "anonymous",
  });
  layer.setOpacity(1);
  return layer.addTo(map);
}

const tickIconSvg = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="28" height="28" aria-hidden="true">
  <g fill="none" stroke="#422719" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
    <path d="M12.5 11.8 8.4 8.5 5.5 9.1"/>
    <path d="M11.3 15.2 7 14.3 4.8 16.1"/>
    <path d="M11.6 19 7.4 21 5.8 23.7"/>
    <path d="M13.5 21.7 11 25.3 8.8 26.2"/>
    <path d="M19.5 11.8 23.6 8.5 26.5 9.1"/>
    <path d="M20.7 15.2 25 14.3 27.2 16.1"/>
    <path d="M20.4 19 24.6 21 26.2 23.7"/>
    <path d="M18.5 21.7 21 25.3 23.2 26.2"/>
  </g>
  <ellipse cx="16" cy="17.3" rx="4.1" ry="6.7" fill="#834526" stroke="#422719" stroke-width="1.1"/>
  <path d="M12.8 14.2c1-1.7 5.4-1.7 6.4 0" fill="none" stroke="#d49a69" stroke-width=".9" stroke-linecap="round"/>
  <ellipse cx="16" cy="9.5" rx="2.1" ry="2.4" fill="#5b3524" stroke="#422719" stroke-width="1"/>
  <path d="M14.6 7.8 13.5 6.2M17.4 7.8 18.5 6.2" fill="none" stroke="#422719" stroke-width=".9" stroke-linecap="round"/>
</svg>`;

const tooltipSettlement = (item: BiotopeRecord) => {
  const settlement = item.settlement || item.locality || "не вказано";
  const cleanName = item.name
    .trim()
    .replace(/^(?:біотоп\s*)?(?:№|#)?\s*\d+\s*(?:[.)\-:–—,]\s*)?/iu, "")
    .trim();
  return cleanName && cleanName.toLocaleLowerCase("uk") !== settlement.toLocaleLowerCase("uk")
    ? `Населений пункт: ${settlement}\n${cleanName}`
    : `Населений пункт: ${settlement}`;
};

export function TickBiotopeMap({ data }: { data: TickMapData }) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<Leaflet.Map | null>(null);
  const baseLayerRef = useRef<Leaflet.TileLayer | null>(null);
  const maskLayerRef = useRef<Leaflet.Polygon | null>(null);
  const biotopeLayerRef = useRef<Leaflet.LayerGroup | null>(null);
  const communityOutlineLayerRef = useRef<Leaflet.GeoJSON | null>(null);
  const communityDensityLayerRef = useRef<Leaflet.GeoJSON | null>(null);
  const [leaflet, setLeaflet] = useState<typeof import("leaflet") | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [showBiotopes, setShowBiotopes] = useState(true);
  const [showCommunityDensity, setShowCommunityDensity] = useState(true);
  const [showMask, setShowMask] = useState(false);
  const [baseMap, setBaseMap] = useState<BaseMap>("street");
  const [exporting, setExporting] = useState(false);
  const [boundaryUnavailable, setBoundaryUnavailable] = useState(false);
  const [exportMessage, setExportMessage] = useState("");
  const [communityFeatures, setCommunityFeatures] = useState<BoundaryFeature[]>([]);
  const [districtFeatures, setDistrictFeatures] = useState<BoundaryFeature[]>([]);

  const locatedBiotopes = useMemo(
    () => data.biotopes.filter((row) => row.latitude != null && row.longitude != null),
    [data.biotopes],
  );
  const communityCounts = useMemo(
    () => countBiotopesByCommunity(data.biotopes),
    [data.biotopes],
  );
  const countsByKey = useMemo(
    () => new Map(communityCounts.map((entry) => [entry.key, entry.count] as const)),
    [communityCounts],
  );
  const maximumCommunityCount = useMemo(
    () => Math.max(0, ...communityCounts.map((entry) => entry.count)),
    [communityCounts],
  );
  const assignedBiotopes = useMemo(
    () => communityCounts.reduce((sum, entry) => sum + entry.count, 0),
    [communityCounts],
  );
  const missingCommunity = data.biotopes.length - assignedBiotopes;

  useEffect(() => {
    let cancelled = false;
    let createdMap: Leaflet.Map | null = null;

    void (async () => {
      const L = await import("leaflet");
      if (cancelled || !mapContainerRef.current) return;

      const map = L.map(mapContainerRef.current, {
        minZoom: 6,
        scrollWheelZoom: true,
        zoomControl: true,
      }).setView([49.55, 25.55], 8);
      createdMap = map;
      mapRef.current = map;
      setLeaflet(L);

      map.createPane("outsideMask");
      const maskPane = map.getPane("outsideMask");
      if (maskPane) maskPane.style.zIndex = "350";

      biotopeLayerRef.current = L.layerGroup().addTo(map);

      try {
        const response = await fetch("/ternopil-reference.geojson");
        if (!response.ok) throw new Error(`Boundary data fetch failed [${response.status}]`);
        const collection = await response.json() as BoundaryCollection;
        const communities = collection.features.filter((feature) => feature.properties?.kind === "community");
        const districts = collection.features.filter((feature) => feature.properties?.kind === "district");
        if (!cancelled) {
          setCommunityFeatures(communities);
          setDistrictFeatures(districts);
          communityOutlineLayerRef.current = L.geoJSON(
            { type: "FeatureCollection", features: communities } as unknown as GeoJSON.GeoJsonObject,
            {
              style: { color: "#64748b", weight: 0.8, fillColor: "#f1f5f9", fillOpacity: 0.025 },
              interactive: false,
            },
          ).addTo(map);
          const bounds = communityOutlineLayerRef.current.getBounds();
          if (bounds.isValid()) map.fitBounds(bounds.pad(0.04));

          const outerRing: Leaflet.LatLngExpression[] = [
            [45, 18], [54, 18], [54, 34], [45, 34], [45, 18],
          ];
          const holes = districts.flatMap(exteriorRings);
          maskLayerRef.current = L.polygon([outerRing, ...holes], {
            pane: "outsideMask",
            stroke: false,
            fillColor: "#ffffff",
            fillOpacity: 1,
            fillRule: "evenodd",
            interactive: false,
          });
        }
      } catch {
        if (!cancelled) setBoundaryUnavailable(true);
      }

      if (!cancelled) {
        setMapReady(true);
        requestAnimationFrame(() => map.invalidateSize());
      }
    })().catch(() => {
      if (!cancelled) setBoundaryUnavailable(true);
    });

    return () => {
      cancelled = true;
      createdMap?.remove();
      if (mapRef.current === createdMap) mapRef.current = null;
      baseLayerRef.current = null;
      maskLayerRef.current = null;
      biotopeLayerRef.current = null;
      communityOutlineLayerRef.current = null;
      communityDensityLayerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!mapReady || !leaflet || !mapRef.current) return;
    const map = mapRef.current;
    baseLayerRef.current?.remove();
    baseLayerRef.current = createBaseTileLayer(leaflet, map, baseMap);
  }, [baseMap, leaflet, mapReady]);

  useEffect(() => {
    const map = mapRef.current;
    const mask = maskLayerRef.current;
    if (!map || !mask || !mapReady) return;
    if (showMask) mask.addTo(map);
    else map.removeLayer(mask);
  }, [mapReady, showMask]);

  useEffect(() => {
    if (!mapReady || !leaflet || !mapRef.current || !communityFeatures.length) return;
    const map = mapRef.current;
    communityDensityLayerRef.current?.remove();
    communityDensityLayerRef.current = null;
    if (!showCommunityDensity) return;

    const featureCollection = {
      type: "FeatureCollection",
      features: communityFeatures,
    } as unknown as GeoJSON.GeoJsonObject;

    const densityLayer = leaflet.geoJSON(featureCollection, {
      style: (feature) => {
        const key = biotopeCommunityKey(String(feature?.properties?.key ?? ""));
        const count = countsByKey.get(key) ?? 0;
        return {
          color: "#475569",
          weight: 1,
          opacity: 0.9,
          fillColor: biotopeDensityColor(count, maximumCommunityCount),
          fillOpacity: 0.72,
        };
      },
      onEachFeature: (feature, layer) => {
        const properties = feature.properties as { key?: string; name?: string } | undefined;
        const key = biotopeCommunityKey(String(properties?.key ?? properties?.name ?? ""));
        const count = countsByKey.get(key) ?? 0;
        const name = properties?.name || properties?.key || "Громада";
        layer.bindTooltip(safeLabel(name + ": " + count.toLocaleString("uk-UA") + " біотопів"), {
          direction: "auto",
          sticky: true,
        });
        layer.bindPopup(popupContent(name, [
          ["Кількість біотопів", count.toLocaleString("uk-UA")],
        ]));
        layer.on({
          mouseover: () => {
            if ("setStyle" in layer && typeof layer.setStyle === "function") {
              (layer as Leaflet.Path).setStyle({ weight: 2.4, color: "#1e293b", fillOpacity: 0.9 });
              (layer as Leaflet.Path).bringToFront();
            }
          },
          mouseout: () => densityLayer.resetStyle(layer),
        });
      },
    });
    densityLayer.addTo(map);
    communityDensityLayerRef.current = densityLayer;
    return () => {
      densityLayer.remove();
      if (communityDensityLayerRef.current === densityLayer) communityDensityLayerRef.current = null;
    };
  }, [countsByKey, communityFeatures, leaflet, mapReady, maximumCommunityCount, showCommunityDensity]);

  useEffect(() => {
    if (!mapReady || !leaflet || !biotopeLayerRef.current) return;
    const biotopeLayer = biotopeLayerRef.current;
    biotopeLayer.clearLayers();
    if (!showBiotopes) return;

    const tickIcon = leaflet.divIcon({
      className: "biotope-tick-marker",
      html: tickIconSvg,
      iconSize: [28, 28],
      iconAnchor: [14, 14],
      tooltipAnchor: [0, -14],
    });

    for (const item of locatedBiotopes) {
      const marker = leaflet.marker([item.latitude!, item.longitude!], {
        icon: tickIcon,
        keyboard: true,
        title: tooltipSettlement(item),
        alt: item.name,
      });
      marker.bindPopup(popupContent(item.name, [
        ["Населений пункт", item.settlement || item.locality || "Не вказано"],
        ["Громада", item.community],
        ["Тип біотопу", item.habitat],
        ["Дата", item.date],
        ["Примітка", item.notes],
        ["Координати", `${formatCoordinate(item.latitude)}, ${formatCoordinate(item.longitude)}`],
      ]));
      marker.bindTooltip(safeLabel(tooltipSettlement(item)), {
        direction: "top",
        offset: [0, -10],
        opacity: 0.98,
      });
      marker.addTo(biotopeLayer);
    }
  }, [data, leaflet, locatedBiotopes, mapReady, showBiotopes]);

  useEffect(() => {
    let firstFrame = 0;
    let secondFrame = 0;

    const refreshMapSize = () => {
      window.cancelAnimationFrame(firstFrame);
      window.cancelAnimationFrame(secondFrame);
      firstFrame = window.requestAnimationFrame(() => {
        secondFrame = window.requestAnimationFrame(() => {
          const map = mapRef.current;
          const container = mapContainerRef.current;
          if (!map || !container) return;

          const { width, height } = container.getBoundingClientRect();
          if (width <= 0 || height <= 0) return;

          map.invalidateSize({ pan: false, animate: false });
        });
      });
    };

    const mapContainer = mapContainerRef.current;
    const resizeObserver = mapContainer && typeof ResizeObserver !== "undefined"
      ? new ResizeObserver(refreshMapSize)
      : null;

    if (mapContainer) resizeObserver?.observe(mapContainer);
    window.addEventListener("resize", refreshMapSize);

    return () => {
      window.cancelAnimationFrame(firstFrame);
      window.cancelAnimationFrame(secondFrame);
      resizeObserver?.disconnect();
      window.removeEventListener("resize", refreshMapSize);
    };
  }, [mapReady]);


  const exportPng = useCallback(async () => {
    const container = mapContainerRef.current;
    const mapInstance = mapRef.current;
    if (!container || !mapInstance) return;
    setExporting(true);
    setExportMessage("");
    try {
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      const rect = container.getBoundingClientRect();
      const scale = 2;
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(rect.width * scale));
      canvas.height = Math.max(1, Math.round(rect.height * scale));
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Не вдалося створити полотно для PNG.");
      context.scale(scale, scale);
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, rect.width, rect.height);

      const tiles = Array.from(container.querySelectorAll<HTMLImageElement>(".leaflet-tile"));

      // Wait for visible map tiles instead of silently exporting a partially blank map.
      const visibleTiles = tiles.filter((tile) => {
        const tileRect = tile.getBoundingClientRect();
        return tileRect.width > 0 && tileRect.height > 0 &&
          tileRect.right > rect.left && tileRect.bottom > rect.top &&
          tileRect.left < rect.right && tileRect.top < rect.bottom;
      });
      await Promise.all(visibleTiles.map((tile) => {
        if (tile.complete) return Promise.resolve();
        return new Promise<void>((resolve) => {
          const finish = () => {
            tile.removeEventListener("load", finish);
            tile.removeEventListener("error", finish);
            window.clearTimeout(timeoutId);
            resolve();
          };
          const timeoutId = window.setTimeout(finish, 10000);
          tile.addEventListener("load", finish, { once: true });
          tile.addEventListener("error", finish, { once: true });
        });
      }));

      const failedTiles = visibleTiles.filter((tile) => !tile.complete || tile.naturalWidth === 0);
      if (failedTiles.length > 0) {
        throw new Error("Не всі фрагменти базової карти завантажилися. Перемкніть шар карти або повторіть експорт.");
      }

      for (const tile of tiles) {
        if (!tile.complete || tile.naturalWidth === 0) continue;
        const tileRect = tile.getBoundingClientRect();
        const left = tileRect.left - rect.left;
        const top = tileRect.top - rect.top;
        if (left + tileRect.width < 0 || top + tileRect.height < 0 || left > rect.width || top > rect.height) continue;
        context.drawImage(tile, left, top, tileRect.width, tileRect.height);
      }

      // Keep the outside-region mask aligned with the map's Leaflet projection.
      if (showMask) drawOutsideMask(context, mapInstance, districtFeatures);

      // Do not rasterize Leaflet's translated SVG overlay pane: its CSS transform can shift
      // polygons relative to the tile and marker panes. Project each GeoJSON coordinate through
      // Leaflet's latLngToContainerPoint so every layer uses the exact same map pixel origin.
      drawCommunityPolygons(
        context,
        mapInstance,
        communityFeatures,
        countsByKey,
        maximumCommunityCount,
        showCommunityDensity,
      );

      const tickMarkers = Array.from(container.querySelectorAll<SVGSVGElement>(
        ".leaflet-marker-pane .biotope-tick-marker svg",
      ));
      for (const svg of tickMarkers) {
        const svgRect = svg.getBoundingClientRect();
        if (!svgRect.width || !svgRect.height) continue;
        const markup = new XMLSerializer().serializeToString(svg.cloneNode(true));
        const svgUrl = URL.createObjectURL(new Blob([markup], { type: "image/svg+xml;charset=utf-8" }));
        try {
          const svgImage = new Image();
          await new Promise<void>((resolve, reject) => {
            svgImage.onload = () => resolve();
            svgImage.onerror = () => reject(new Error("Не вдалося підготувати значки біотопів для PNG."));
            svgImage.src = svgUrl;
          });
          context.drawImage(svgImage, svgRect.left - rect.left, svgRect.top - rect.top, svgRect.width, svgRect.height);
        } finally {
          URL.revokeObjectURL(svgUrl);
        }
      }

      context.save();
      context.font = "12px Arial, sans-serif";
      context.textBaseline = "bottom";
      const attribution = baseMap === "street" ? "© OpenStreetMap contributors" : "Tiles © Esri";
      const attributionWidth = context.measureText(attribution).width;
      context.fillStyle = "rgba(255,255,255,0.88)";
      context.fillRect(rect.width - attributionWidth - 18, rect.height - 25, attributionWidth + 12, 20);
      context.fillStyle = "#334155";
      context.fillText(attribution, rect.width - attributionWidth - 12, rect.height - 8);
      context.restore();

      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
      if (!blob) throw new Error("PNG не сформовано. Можливо, постачальник тайлів забороняє експорт зображень.");
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `ternopil-biotope-map-${new Date().toISOString().slice(0, 10)}.png`;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Невідома помилка.";
      const isSecurityError = error instanceof DOMException && error.name === "SecurityError";
      setExportMessage(isSecurityError
        ? "Браузер заблокував перенесення тайлів карти до PNG через CORS. Спробуйте супутниковий шар або повторіть пізніше."
        : `Не вдалося зберегти PNG: ${message}`);
    } finally {
      setExporting(false);
    }
  }, [baseMap, communityFeatures, countsByKey, districtFeatures, maximumCommunityCount, showCommunityDensity, showMask]);

  return (
    <section className="chart-panel space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-muted/30 p-2">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5">
            <span className="px-2 text-xs font-bold uppercase tracking-wide text-muted-foreground">Вигляд</span>
            <button
              type="button"
              aria-pressed={baseMap === "street"}
              onClick={() => setBaseMap("street")}
              title="Вулична карта"
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-2 text-xs font-semibold ${baseMap === "street" ? "border-primary bg-primary text-primary-foreground" : "bg-background text-foreground hover:bg-muted"}`}
            >
              <MapIcon className="size-4" /> Вулична
            </button>
            <button
              type="button"
              aria-pressed={baseMap === "satellite"}
              onClick={() => setBaseMap("satellite")}
              title="Супутникова карта"
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-2 text-xs font-semibold ${baseMap === "satellite" ? "border-primary bg-primary text-primary-foreground" : "bg-background text-foreground hover:bg-muted"}`}
            >
              <Satellite className="size-4" /> Супутник
            </button>
          </div>

          <span className="hidden h-7 border-l sm:block" />

          <button
            type="button"
            aria-pressed={showMask}
            onClick={() => setShowMask((value) => !value)}
            title="Біла маска за межами Тернопільської області"
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-2 text-xs font-semibold ${showMask ? "border-slate-400 bg-slate-200 text-slate-900" : "bg-background text-foreground hover:bg-muted"}`}
          >
            <Layers3 className="size-4" /> Маска: {showMask ? "увімк" : "вимк"}
          </button>

          <button
            type="button"
            aria-pressed={showBiotopes}
            onClick={() => setShowBiotopes((value) => !value)}
            title="Показати або приховати точки біотопів"
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-2 text-xs font-semibold ${showBiotopes ? "border-violet-300 bg-violet-50 text-violet-950 dark:bg-violet-950 dark:text-violet-100" : "bg-background text-foreground hover:bg-muted"}`}
          >
            <MapPin className="size-4" /> Точки біотопів
          </button>

          <button
            type="button"
            aria-pressed={showCommunityDensity}
            onClick={() => setShowCommunityDensity((value) => !value)}
            title="Підсвітити громади залежно від кількості біотопів"
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-2 text-xs font-semibold ${showCommunityDensity ? "border-emerald-400 bg-emerald-50 text-emerald-950 dark:bg-emerald-950 dark:text-emerald-100" : "bg-background text-foreground hover:bg-muted"}`}
          >
            <MapPinned className="size-4" /> Біотопи по громадах
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void exportPng()}
            disabled={exporting}
            title="Зберегти карту у форматі PNG"
            aria-label="Зберегти карту у форматі PNG"
            className="inline-flex items-center gap-1.5 rounded-md border bg-background px-2.5 py-2 text-xs font-semibold text-foreground hover:bg-muted disabled:cursor-wait disabled:opacity-60"
          >
            <Download className="size-4" />
            <span>{exporting ? "PNG..." : "PNG"}</span>
          </button>
        </div>
      </div>

      <div
        ref={mapContainerRef}
        className="tick-biotope-map-canvas h-[420px] w-full overflow-hidden rounded-lg border bg-muted/20 sm:h-[520px]"
        aria-label="Інтерактивна карта біотопів та їх кількості за громадами у Тернопільській області"
      />

      {showCommunityDensity && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <span>Кількість біотопів у громаді:</span>
          <span>менше</span>
          <span
            className="h-2.5 w-32 rounded-full border border-black/10"
            style={{ background: "linear-gradient(90deg, " + BIOTOPE_DENSITY_COLORS[1] + ", " + BIOTOPE_DENSITY_COLORS[2] + ", " + BIOTOPE_DENSITY_COLORS[3] + ", " + BIOTOPE_DENSITY_COLORS[4] + ", " + BIOTOPE_DENSITY_COLORS[5] + ")" }}
            aria-hidden="true"
          />
          <span>більше</span>
          <span className="ml-2">Без біотопів — світло-сірий</span>
        </div>
      )}

      <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
        <span>Біотопи на карті: <b className="text-foreground">{locatedBiotopes.length}</b> із {data.biotopes.length}</span>
        <span>Прив’язано до громад: <b className="text-foreground">{assignedBiotopes}</b></span>
        <span>Без громади: <b className="text-foreground">{missingCommunity}</b></span>
      </div>

      {(data.biotopesUnavailable || boundaryUnavailable || exportMessage) && (
        <div className="space-y-1 rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground" role="status">
          {data.biotopesUnavailable && <p>Не вдалося завантажити біотопи з аркуша Google Таблиці (GID 1009228838).</p>}
          {boundaryUnavailable && <p>Не вдалося завантажити межі громад; базова карта та точки біотопів залишаються доступними.</p>}
          {exportMessage && <p>{exportMessage}</p>}
        </div>
      )}

      {!data.biotopesUnavailable && data.biotopes.length === 0 && (
        <p className="text-xs text-muted-foreground">У джерелі поки немає записів біотопів.</p>
      )}
    </section>
  );
}
