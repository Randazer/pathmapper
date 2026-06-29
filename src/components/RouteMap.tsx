"use client";

import { MapContainer, TileLayer, Polyline, Marker, Popup } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { RoutePlanResult } from "@/types/route";

// Leaflet's default marker icons reference image files in a way that breaks
// under most bundlers (including Next.js's). This re-points them at the CDN
// copies so markers render instead of showing as broken images.
delete (L.Icon.Default.prototype as unknown as { _getIconUrl?: unknown })._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
});

interface RouteMapProps {
  route: RoutePlanResult | null;
  /** Fallback center when there's no route yet (defaults to a neutral world view) */
  fallbackCenter?: [number, number];
}

export default function RouteMap({
  route,
  fallbackCenter = [51.0447, -114.0719], // Calgary, as a sensible default
}: RouteMapProps) {
  const center: [number, number] = route
    ? [route.waypoints[0].lat, route.waypoints[0].lng]
    : fallbackCenter;

  const positions: [number, number][] = route
    ? route.waypoints.map((w) => [w.lat, w.lng])
    : [];

  return (
    <MapContainer
      center={center}
      zoom={route ? 14 : 12}
      scrollWheelZoom
      style={{ height: "100%", width: "100%", minHeight: "400px" }}
    >
      <TileLayer
        // OpenStreetMap's standard tile server — free, no API key needed,
        // but please respect their usage policy for anything beyond light dev use:
        // https://operations.osmfoundation.org/policies/tiles/
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />

      {route && positions.length > 0 && (
        <>
          <Polyline positions={positions} color="#2563eb" weight={4} />
          <Marker position={positions[0]}>
            <Popup>Start</Popup>
          </Marker>
          <Marker position={positions[positions.length - 1]}>
            <Popup>End</Popup>
          </Marker>
        </>
      )}
    </MapContainer>
  );
}
