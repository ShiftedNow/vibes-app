"use client";
import "maplibre-gl/dist/maplibre-gl.css";
import { personTone, toneOf, type DiscoveredPerson, type Plan } from "@vibes/shared";
import * as maplibre from "maplibre-gl";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/supabase/client";

// Bundlers move the main file away from its worker, so the address has to be given.
maplibre.setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).href);

const STYLE = process.env.NEXT_PUBLIC_MAP_STYLE_URL || "https://tiles.openfreemap.org/styles/positron";
/** Plain background, so pins and the radius still work when map tiles cannot load. */
const BLANK: maplibre.StyleSpecification = { version: 8, sources: {}, layers: [{ id: "bg", type: "background", paint: { "background-color": "#eceae6" } }] };

const circle = (lat: number, lng: number, km: number) => ({ type: "Feature" as const, properties: {}, geometry: { type: "Polygon" as const, coordinates: [Array.from({ length: 65 }, (_, i) => {
  const a = (i / 64) * 2 * Math.PI; return [lng + (km / (111.32 * Math.cos((lat * Math.PI) / 180))) * Math.cos(a), lat + (km / 110.57) * Math.sin(a)]; })] } });

const CALENDAR = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 2v4M16 2v4M3 10h18"/><rect x="3" y="4" width="18" height="18" rx="2"/></svg>';
type Pin = { key: string; cell: { lat: number; lng: number }; href: string; label: string; plan?: Plan; person?: DiscoveredPerson };
export default function MapView({ center, radius, people = [], plans = [], onPick, picked }: { center: { lat: number; lng: number }; radius: number; people?: DiscoveredPerson[]; plans?: Plan[]; onPick?: (p: { lat: number; lng: number }) => void; picked?: { lat: number; lng: number } | null }) {
  const box = useRef<HTMLDivElement>(null), map = useRef<maplibre.Map | null>(null), router = useRouter(), pick = useRef(onPick);
  const [plain, setPlain] = useState(false), [loads, setLoads] = useState(0);
  const { lat, lng } = center;
  useEffect(() => { pick.current = onPick; }, [onPick]);

  useEffect(() => {
    if (!box.current) return;
    const m = new maplibre.Map({ container: box.current, style: STYLE, center: [lng, lat], zoom: 12, attributionControl: { compact: true }, cooperativeGestures: true, dragRotate: false });
    map.current = m;
    let fell = false;
    const fallBack = () => { if (!fell && !m.isStyleLoaded()) { fell = true; setPlain(true); m.setStyle(BLANK); } };
    m.on("error", fallBack);
    const slow = setTimeout(fallBack, 9000);
    m.on("style.load", () => setLoads((n) => n + 1));
    m.on("click", (e) => pick.current?.({ lat: e.lngLat.lat, lng: e.lngLat.lng }));
    m.addControl(new maplibre.NavigationControl({ showCompass: false }), "top-right");
    return () => { clearTimeout(slow); m.remove(); map.current = null; };
  }, [lat, lng]);

  // Radius
  useEffect(() => {
    const m = map.current; if (!m || !loads) return;
    const data = circle(lat, lng, radius), src = m.getSource("radius") as maplibre.GeoJSONSource | undefined;
    if (src) src.setData(data); else {
      m.addSource("radius", { type: "geojson", data });
      m.addLayer({ id: "radius-fill", type: "fill", source: "radius", paint: { "fill-color": "#d81f48", "fill-opacity": 0.07 } });
      m.addLayer({ id: "radius-line", type: "line", source: "radius", paint: { "line-color": "#d81f48", "line-width": 2, "line-dasharray": [2, 2] } });
    }
    const d = radius / 111;
    m.fitBounds([[lng - d * 1.6, lat - d], [lng + d * 1.6, lat + d]], { padding: 24, duration: 500, maxZoom: 15 });
  }, [lat, lng, radius, loads]);

  // Pins. People share coarse map squares, so pins in the same square fan out around its centre.
  useEffect(() => {
    const m = map.current; if (!m) return;
    const pins: Pin[] = [
      ...people.filter((p) => p.cell).map((p) => ({ key: p.id, cell: p.cell!, href: `/people/${p.id}`, label: `${p.name}, ${p.vibe.title}`, person: p })),
      ...plans.map((p) => ({ key: p.id, cell: p.cell, href: `/plans/${p.id}`, label: `Plan: ${p.title}`, plan: p }))];
    const squares = new Map<string, Pin[]>();
    for (const p of pins) { const k = `${p.cell.lat},${p.cell.lng}`; squares.set(k, [...(squares.get(k) ?? []), p]); }
    const marks = [...squares.values()].flatMap((group) => group.map((p, i) => {
      const el = document.createElement("button"), r = group.length === 1 ? 0 : 30 + 10 * Math.floor(i / 8), a = (i / Math.min(group.length, 8)) * 2 * Math.PI;
      el.type = "button"; el.className = p.plan ? "pin pin-plan" : "pin"; el.setAttribute("aria-label", p.label); el.title = p.label;
      const url = p.person && api().photoUrl(p.person.photo_path);
      el.style.backgroundColor = p.plan ? toneOf(p.plan.category) : personTone(p.person!.id);
      if (url) el.style.backgroundImage = `url("${url}")`;
      else if (p.plan) el.innerHTML = CALENDAR; else el.textContent = p.person!.name.slice(0, 1).toUpperCase();
      el.onclick = (e) => { e.stopPropagation(); router.push(p.href); };
      return new maplibre.Marker({ element: el, offset: [Math.cos(a) * r, Math.sin(a) * r] }).setLngLat([p.cell.lng, p.cell.lat]).addTo(m);
    }));
    if (picked) marks.push(new maplibre.Marker({ color: "#d81f48" }).setLngLat([picked.lng, picked.lat]).addTo(m));
    return () => marks.forEach((x) => x.remove());
  }, [people, plans, picked, router, lat, lng]);

  return (
    <figure className="grid gap-2">
      <div ref={box} data-testid="map" className="h-[min(62vh,34rem)] w-full overflow-hidden rounded-card border border-line bg-[#eceae6] shadow-soft" />
      <figcaption className="text-sm text-dim">{plain && "Street map unavailable right now. "}{onPick ? "Tap the map to move the area. We round it before saving." : "Pins mark a rough area about 1 km wide, never where someone is."}</figcaption>
    </figure>
  );
}
