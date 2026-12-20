// =============================================================================
// pages/LiveFleetPage.tsx — Live Fleet Map (Phase 1 placeholder)
// =============================================================================

import { MapPin, Truck, Navigation } from 'lucide-react';
import { ComingSoonBadge } from '../components/ui/ComingSoonBadge';

const DEMO_VEHICLES = [
  { id: 'KA-01-AB-1001', driver: 'Ramesh Gowda', status: 'ON_DELIVERY', lat: 12.9756, lng: 77.605, order: 'ORD-2024-001' },
  { id: 'KA-05-CD-2002', driver: 'Priya Nair',  status: 'AVAILABLE',   lat: 12.9352, lng: 77.6245, order: null },
  { id: 'KA-03-EF-3003', driver: 'Imran Khan', status: 'ON_DELIVERY', lat: 12.9784, lng: 77.6408, order: 'ORD-2024-005' },
  { id: 'KA-41-GH-4004', driver: 'Lakshmi Shetty', status: 'AVAILABLE',   lat: 12.925, lng: 77.5938, order: null },
];

const statusColor: Record<string, string> = {
  ON_DELIVERY: 'bg-rose/10 text-rose',
  AVAILABLE: 'bg-green-50 text-status-success',
  OFF_DUTY: 'bg-gray-50 text-navora-muted',
};

export function LiveFleetPage() {
  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-heading text-xl font-bold text-espresso">Live Fleet</h1>
          <p className="text-sm text-navora-muted mt-0.5">Real-time vehicle positions and status</p>
        </div>
        <ComingSoonBadge phase="Phase 4" label="Real-time GPS + Map" />
      </div>

      {/* Map placeholder */}
      <div className="navora-card overflow-hidden">
        <div className="h-80 bg-gradient-to-br from-bg-base to-blush/10 flex items-center justify-center border-b border-navora-border relative">
          <div className="text-center">
            <Navigation className="w-12 h-12 text-blush mx-auto mb-3" />
            <p className="font-heading font-semibold text-espresso">Interactive Fleet Map</p>
            <p className="text-sm text-navora-muted mt-1">Live GPS tracking with Leaflet + Socket.IO arrives in Phase 4</p>
            <p className="text-xs text-navora-muted/70 mt-1">OpenStreetMap tiles · OSRM routing · PostGIS geospatial queries</p>
          </div>
          {/* Decorative location pins */}
          {DEMO_VEHICLES.map((v, i) => (
            <MapPin
              key={v.id}
              className={`absolute w-6 h-6 ${v.status === 'ON_DELIVERY' ? 'text-rose' : 'text-status-success'}`}
              style={{ top: `${20 + i * 15}%`, left: `${25 + i * 18}%` }}
            />
          ))}
        </div>

        {/* Vehicle list */}
        <div className="p-5">
          <h3 className="font-heading font-semibold text-espresso text-sm mb-3">Fleet Status</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {DEMO_VEHICLES.map((v) => (
              <div key={v.id} className="flex items-center gap-3 p-3 bg-bg-base rounded-lg border border-navora-border">
                <div className="w-9 h-9 rounded-lg bg-wine/10 flex items-center justify-center">
                  <Truck className="w-4 h-4 text-wine" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-espresso text-sm">{v.id}</span>
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${statusColor[v.status]}`}>
                      {v.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <p className="text-xs text-navora-muted mt-0.5 truncate">{v.driver}</p>
                </div>
                {v.order && (
                  <span className="text-xs font-mono text-navora-muted bg-bg-surface border border-navora-border px-2 py-1 rounded">
                    {v.order}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
