import { Fragment } from 'react';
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
    <>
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
          <Fragment key={`route-${v.id}`}>
          {/* Dark edge so the yellow at-risk line reads against the map */}
          {trip.late && <Polyline positions={trip.path.map(latLng)} pathOptions={{ color: colors.noir, weight: 7, opacity: active ? 0.7 : 0.15 }} />}
          <Polyline
            positions={trip.path.map(latLng)}
            pathOptions={{
              color: trip.late ? colors.routeDelayed : colors.routePrimary,
              weight: 4,
              opacity: active ? 0.85 : 0.2,
              dashArray: trip.straight ? '6 8' : undefined,
            }}
          />
          </Fragment>
        );
      })}
      {/* The part already driven, drawn over the planned route */}
      {vehicles.map((v) =>
        v.trip && (!selectedId || selectedId === v.id) ? (
          <Polyline key={`done-${v.id}`} positions={v.trip.travelled.map(latLng)} pathOptions={{ color: colors.noir, weight: 4 }} />
        ) : null
      )}
      {vehicles.map((v) =>
        v.trip && (!selectedId || selectedId === v.id)
          ? [v.trip.pickup, v.trip.dropoff].map((point, i) => (
              <CircleMarker key={`${v.id}-${i}`} center={latLng(point)} radius={5} pathOptions={{ color: colors.noir, fillColor: '#fff', fillOpacity: 1 }}>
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
            pathOptions={{ color: '#fff', weight: 2, fillColor: v.trip ? colors.cherry : v.status === 'IN_MAINTENANCE' ? colors.gold : colors.iron, fillOpacity: 1 }}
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
    <ul className="flex flex-wrap gap-x-4 gap-y-1 px-4 py-2 text-xs border-t border-navora-border" aria-label="Map legend">
      {[
        ['On delivery', 'bg-cherry rounded-full w-3 h-3'],
        ['Idle', 'bg-iron rounded-full w-3 h-3'],
        ['Maintenance', 'bg-gold rounded-full w-3 h-3'],
        ['Planned route', 'bg-cherry w-5 h-1'],
        ['At risk', 'bg-gold w-5 h-1.5 ring-1 ring-noir'],
        ['Covered', 'bg-noir w-5 h-1'],
      ].map(([label, style]) => (
        <li key={label} className="flex items-center gap-1.5"><span className={style} />{label}</li>
      ))}
    </ul>
    </>
  );
}
