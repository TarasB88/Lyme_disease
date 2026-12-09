import { useState } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";

const SVG_NS = "http://www.w3.org/2000/svg";
const STYLE_PROPS = [
  "fill", "fill-opacity", "fill-rule", "stroke", "stroke-width", "stroke-linecap",
  "stroke-linejoin", "stroke-dasharray", "stroke-dashoffset", "stroke-opacity",
  "opacity", "color", "font-family", "font-size", "font-style", "font-weight",
  "text-anchor", "dominant-baseline", "letter-spacing", "visibility",
] as const;

function inlineSvgStyles(source: SVGSVGElement, clone: SVGSVGElement) {
  const originals = [source, ...Array.from(source.querySelectorAll("*"))];
  const copies = [clone, ...Array.from(clone.querySelectorAll("*"))];
  originals.forEach((element, index) => {
    const copy = copies[index];
    if (!copy) return;
    const computed = window.getComputedStyle(element);
    STYLE_PROPS.forEach((property) => {
      const value = computed.getPropertyValue(property);
      if (value) copy.setAttribute(property, value);
    });
  });
}

async function downloadSvgAsPng(targetId: string, fileName: string) {
  const target = document.getElementById(targetId);
  const source = target instanceof SVGSVGElement ? target : target?.querySelector("svg");
  if (!(source instanceof SVGSVGElement)) throw new Error("Діаграму або карту не знайдено.");

  await document.fonts?.ready;
  const bounds = source.getBoundingClientRect();
  const width = Math.max(1, Math.round(bounds.width || source.viewBox.baseVal.width || 900));
  const height = Math.max(1, Math.round(bounds.height || source.viewBox.baseVal.height || 600));
  const clone = source.cloneNode(true) as SVGSVGElement;
  clone.setAttribute("xmlns", SVG_NS);
  clone.setAttribute("width", String(width));
  clone.setAttribute("height", String(height));
  if (!clone.hasAttribute("viewBox") && source.viewBox.baseVal.width) {
    clone.setAttribute("viewBox", `0 0 ${source.viewBox.baseVal.width} ${source.viewBox.baseVal.height}`);
  }
  inlineSvgStyles(source, clone);

  const background = document.createElementNS(SVG_NS, "rect");
  background.setAttribute("width", "100%");
  background.setAttribute("height", "100%");
  background.setAttribute("fill", "#ffffff");
  clone.insertBefore(background, clone.firstChild);

  const serialized = new XMLSerializer().serializeToString(clone);
  const svgBlob = new Blob([serialized], { type: "image/svg+xml;charset=utf-8" });
  const objectUrl = URL.createObjectURL(svgBlob);
  try {
    const image = new Image();
    image.decoding = "async";
    image.src = objectUrl;
    await image.decode();
    const scale = 2;
    const canvas = document.createElement("canvas");
    canvas.width = width * scale;
    canvas.height = height * scale;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Не вдалося створити PNG-зображення.");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.scale(scale, scale);
    context.drawImage(image, 0, 0, width, height);
    const png = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("Не вдалося сформувати PNG-файл.")), "image/png"),
    );
    const pngUrl = URL.createObjectURL(png);
    const link = document.createElement("a");
    link.href = pngUrl;
    link.download = `${fileName.replace(/[^\p{L}\p{N}_-]+/gu, "-")}.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(pngUrl), 1000);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function ChartExportButton({ targetId, fileName }: { targetId: string; fileName: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const handleDownload = async () => {
    setBusy(true);
    setError("");
    try {
      await downloadSvgAsPng(targetId, fileName);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Не вдалося завантажити зображення.");
    } finally {
      setBusy(false);
    }
  };
  return <div className="flex shrink-0 flex-col items-end gap-1">
    <Button type="button" variant="ghost" size="icon" className="size-8 shrink-0" onClick={() => void handleDownload()} disabled={busy} aria-label={busy ? "Формування PNG" : "Завантажити PNG"} title={busy ? "Формування PNG" : "Завантажити PNG"}>
      <Download className={busy ? "size-4 animate-pulse" : "size-4"} />
    </Button>
    {error && <span role="alert" className="max-w-48 text-right text-[10px] text-destructive">{error}</span>}
  </div>;
}
