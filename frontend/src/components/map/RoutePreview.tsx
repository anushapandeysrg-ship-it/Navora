import { CircleMarker, MapContainer, Polyline, TileLayer } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { colors } from '../../styles/tokens';
import type { Point, RouteOption } from '../../services/fleet';

const latLng = ([lng, lat]: Point): [number, number] => [lat, lng];

/** Pickup-to-delivery options; the chosen one is drawn on top. */
export function RoutePreview({ options, selected }: { options: RouteOption[]; selected: number }) {
  const chosen = options[selected] ?? options[0]!;
  const ends = [chosen.coordinates[0]!, chosen.coordinates[chosen.coordinates.length - 1]!];
  return (
    // The key re-centres the map when a different order is shown
    <MapContainer key={ends.join()} bounds={chosen.coordinates.map(latLng)} className="h-56 w-full relative z-0">
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      {options.map((o, i) =>
        i === selected ? null : (
          <Polyline key={i} positions={o.coordinates.map(latLng)} pathOptions={{ color: colors.mutedText, weight: 3, opacity: 0.6 }} />
        )
      )}
      <Polyline
        positions={chosen.coordinates.map(latLng)}
        pathOptions={{ color: colors.routePrimary, weight: 5, dashArray: chosen.straight ? '6 8' : undefined }}
      />
      {ends.map((p, i) => (
        <CircleMarker key={i} center={latLng(p)} radius={6} pathOptions={{ color: colors.wineBrown, fillColor: '#fff', fillOpacity: 1 }} />
      ))}
    </MapContainer>
  );
}
