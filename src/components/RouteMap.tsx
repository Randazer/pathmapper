"use client";
import {
  MapContainer,
  TileLayer,
  Polyline,
  CircleMarker,
  useMapEvents,
} from "react-leaflet";
import "leaflet/dist/leaflet.css";
import { useEffect, useState } from "react";
import type { Coordinates as Point } from "@/types/route";
type Props = {
  points: Point[];
  pick: (p: Point) => void;
  focus: Point[];
  track: Point[];
};
function View({ focus, pick }: Pick<Props, "focus" | "pick">) {
  const map = useMapEvents({
    click: (e) => {
      const { lat, lng } = e.latlng.wrap();
      pick({ lat, lng });
    },
  });
  useEffect(() => {
    if (focus.length)
      map.fitBounds(
        focus.map((p) => [p.lat, p.lng] as [number, number]),
        { padding: [52, 52], maxZoom: 16 },
      );
  }, [focus, map]);
  useEffect(() => {
    const obs = new ResizeObserver(() => map.invalidateSize());
    obs.observe(map.getContainer());
    return () => obs.disconnect();
  }, [map]);
  return null;
}
export default function RouteMap(props: Props) {
  const { points, track } = props;
  const [failed, setFailed] = useState(false);
  return (
    <>
      <MapContainer
        center={[53.534, -113.507]}
        zoom={14}
        style={{ height: "100%", width: "100%" }}
        doubleClickZoom={false}
      >
        <TileLayer
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          eventHandlers={{
            tileerror: () => setFailed(true),
            tileload: () => setFailed(false),
          }}
        />
        <View {...props} />
        <Polyline positions={points} color="white" weight={10} />
        <Polyline positions={points} color="#006954" weight={6} />
        {points.length > 0 && (
          <>
            <CircleMarker
              center={points[points.length - 1]}
              radius={8}
              fillColor="#f29124"
              color="#fff"
              fillOpacity={1}
            />
            <CircleMarker
              center={points[0]}
              radius={9}
              color="white"
              fillColor="#006954"
              fillOpacity={1}
            />
          </>
        )}
        <Polyline positions={track} color="#3854e8" weight={4} />
        {track.length > 0 && (
          <CircleMarker
            center={track[track.length - 1]}
            radius={8}
            color="white"
            fillColor="#3854e8"
            fillOpacity={1}
          />
        )}
      </MapContainer>
      {failed && (
        <span className="tile-error">
          Map tiles unavailable. Check your connection.
        </span>
      )}
    </>
  );
}
