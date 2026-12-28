"use client";

import "leaflet/dist/leaflet.css";

import L from "leaflet";
import { useEffect, useEffectEvent, useRef } from "react";

import { cn } from "@/lib/utils";

const TILES = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors';

export type Pin = {
  id: string;
  /** What it is, on hover and for a screen reader. */
  label: string;
  latitude: number;
  longitude: number;
};
type PinsMapProps = {
  /** What the map shows. */
  title: string;
  /** In the same order as the list beside it: each pin has its number there. */
  pins: Pin[];
  onOpen?: (id: string) => void;
  className?: string;
};

/** Places on a map, each with its number in the list. Load it with `dynamic`: its library is large. */
export default function PinsMap({ title, pins, onOpen, className }: PinsMapProps) {
  const element = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const open = useEffectEvent((id: string) => onOpen?.(id));

  useEffect(() => {
    if (!element.current) return;
    const created = L.map(element.current, { scrollWheelZoom: false });
    L.tileLayer(TILES, { attribution: ATTRIBUTION, maxZoom: 19 }).addTo(created);
    map.current = created;
    layer.current = L.layerGroup().addTo(created);
    return () => {
      created.remove();
      map.current = null;
    };
  }, []);

  useEffect(() => {
    if (!map.current || !layer.current) return;
    layer.current.clearLayers();
    const points: L.LatLngTuple[] = [];
    pins.forEach(({ id, label: name, latitude, longitude }, index) => {
      const point: L.LatLngTuple = [latitude, longitude];
      points.push(point);
      const label = `${String(index + 1)}. ${name}`;
      // An element, not HTML text: a showroom's name is never read as markup.
      const pin = document.createElement("span");
      pin.textContent = String(index + 1);
      pin.className =
        "flex size-8 items-center justify-center rounded-full border-2 border-white bg-primary text-xs font-bold text-white shadow-md";
      const marker = L.marker(point, {
        icon: L.divIcon({ html: pin, className: "", iconSize: [32, 32] }),
        title: label,
      });
      const tip = document.createElement("span");
      tip.textContent = label;
      marker.bindTooltip(tip, { direction: "top", offset: [0, -14] });
      marker.on("click", () => open(id));
      // Leaflet makes a pin a button, but a key press on it no click.
      marker.on("keypress", ({ originalEvent }: L.LeafletKeyboardEvent) => {
        if (originalEvent.key === "Enter" || originalEvent.key === " ") {
          originalEvent.preventDefault();
          open(id);
        }
      });
      // Leaflet names only pictures; to a screen reader this pin would be just "1".
      marker.on("add", () => marker.getElement()?.setAttribute("aria-label", label));
      marker.addTo(layer.current!);
    });
    if (points.length > 0) {
      map.current.fitBounds(L.latLngBounds(points), { padding: [48, 48], maxZoom: 14 });
    }
  }, [pins]);

  return (
    <div
      ref={element}
      role="region"
      aria-label={title}
      // Leaflet's own layers go up to 1000: kept below the page's header and dialogs.
      className={cn("isolate z-0 h-[28rem] w-full", className)}
    />
  );
}
