import { CircleMarker, MapContainer, Polyline, TileLayer, Tooltip } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { colors } from '../../styles/tokens';
import { updatedAt, vehicleStatus } from '../../services/format';
import type { FleetVehicle, Point } from '../../services/fleet';

const BENGALURU: [number, number] = [12.9716, 77.5946];
const latLng = ([lng, lat]: Point): [number, number] => [lat, lng];

export function FleetMap({ vehicles, selectedId, onSelect }: {
  vehicles: FleetVehicle[];
  selectedId?: string | null;
  onSelect?: (id: string) => void;
}) {
  return (
    <MapContainer center={BENGALURU} zoom={12} className="h-[26rem] w-full relative z-0">
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      {vehicles.map((v) => {
        const trip = v.trip;
        if (!trip) return null;
        const active = !selectedId || selectedId === v.id;
        return (
          <Polyline
            key={`route-${v.id}`}
            positions={trip.path.map(latLng)}
            pathOptions={{
              color: trip.late ? colors.routeDelayed : colors.routePrimary,
              weight: 4,
              opacity: active ? 0.85 : 0.2,
              dashArray: trip.straight ? '6 8' : undefined,
            }}
          />
        );
      })}
      {/* The part already driven, drawn over the planned route */}
      {vehicles.map((v) =>
        v.trip && (!selectedId || selectedId === v.id) ? (
          <Polyline key={`done-${v.id}`} positions={v.trip.travelled.map(latLng)} pathOptions={{ color: colors.wineBrown, weight: 4 }} />
        ) : null
      )}
      {vehicles.map((v) =>
        v.trip && (!selectedId || selectedId === v.id)
          ? [v.trip.pickup, v.trip.dropoff].map((point, i) => (
              <CircleMarker key={`${v.id}-${i}`} center={latLng(point)} radius={5} pathOptions={{ color: colors.wineBrown, fillColor: '#fff', fillOpacity: 1 }}>
                <Tooltip>{i === 0 ? 'Pickup' : 'Drop-off'} · {v.trip!.orderNumber}</Tooltip>
              </CircleMarker>
            ))
          : null
      )}
      {vehicles.map((v) =>
        v.position ? (
          <CircleMarker
            key={v.id}
            center={latLng(v.position)}
            radius={selectedId === v.id ? 11 : 8}
            eventHandlers={{ click: () => onSelect?.(v.id) }}
            pathOptions={{ color: '#fff', weight: 2, fillColor: v.trip ? colors.roseRed : colors.success, fillOpacity: 1 }}
          >
            <Tooltip>
              <strong>{v.plateNumber}</strong>
              <br />
              {v.driver ?? 'No driver'} · {vehicleStatus(v)}
              <br />
              {v.trip ? `${v.trip.orderNumber}, ${v.trip.customerName}` : 'No current delivery'}
              <br />
              {updatedAt(v.lastLocationAt)}
            </Tooltip>
          </CircleMarker>
        ) : null
      )}
    </MapContainer>
  );
}
