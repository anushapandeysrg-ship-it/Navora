import L from 'leaflet';
import { CircleMarker, MapContainer, Marker, Polyline, TileLayer, Tooltip } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { colors } from '../../styles/tokens';
import type { BatchStop } from '../../services/batches';
import type { Point } from '../../services/fleet';

const latLng = ([lng, lat]: Point): [number, number] => [lat, lng];

// Inline styles: Tailwind would purge classes that only appear in runtime HTML
const numbered = (n: number, delivery: boolean) =>
  L.divIcon({
    className: '',
    iconSize: [26, 26],
    iconAnchor: [13, 13],
    html: `<div style="width:26px;height:26px;border-radius:${delivery ? '6px' : '50%'};background:${delivery ? colors.cherry : colors.noir};color:#fff;border:2px solid #fff;display:flex;align-items:center;justify-content:center;font:700 12px sans-serif;box-shadow:0 1px 4px rgba(0,0,0,.4)">${n}</div>`,
  });

/** The batch route with numbered stops: black circles are pickups, red squares are deliveries. */
export function BatchMap({ path, stops, start }: { path: Point[]; stops: BatchStop[]; start?: Point }) {
  const points = [...path, ...stops.map((s): Point => [s.longitude, s.latitude])];
  return (
    <MapContainer key={stops.map((s) => s.id).join()} bounds={points.map(latLng)} boundsOptions={{ padding: [24, 24] }} className="h-72 w-full relative z-0" aria-label="Batch route map">
      <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" />
      <Polyline positions={path.map(latLng)} pathOptions={{ color: colors.noir, weight: 7, opacity: 0.35 }} />
      <Polyline positions={path.map(latLng)} pathOptions={{ color: colors.routePrimary, weight: 4 }} />
      {start && <CircleMarker center={latLng(start)} radius={6} pathOptions={{ color: colors.noir, fillColor: colors.gold, fillOpacity: 1 }}><Tooltip>Vehicle start</Tooltip></CircleMarker>}
      {stops.map((s) => (
        <Marker key={s.id} position={[s.latitude, s.longitude]} icon={numbered(s.sequence, s.type === 'DELIVERY')}>
          <Tooltip>{s.sequence}. {s.type === 'PICKUP' ? 'Pick up' : 'Deliver'} {s.orderNumber}</Tooltip>
        </Marker>
      ))}
    </MapContainer>
  );
}
