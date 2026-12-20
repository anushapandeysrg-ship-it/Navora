// Stored events plus entries derived from orders, dispatches and vehicles, so
// nothing has to be entered twice.
import { EventCategory } from '@prisma/client';
import { prisma } from '../config/database.js';

export interface Entry {
  id: string;
  title: string;
  category: EventCategory;
  startAt: Date;
  endAt: Date | null;
  notes: string | null;
  driverId: string | null;
  vehicleId: string | null;
  /** Set for derived entries, which are read-only here */
  source: { kind: 'order' | 'vehicle'; id: string } | null;
}

const derived = (
  id: string, category: EventCategory, title: string, startAt: Date,
  kind: 'order' | 'vehicle', sourceId: string, notes: string | null = null
): Entry => ({ id, category, title, startAt, endAt: null, notes, driverId: null, vehicleId: null, source: { kind, id: sourceId } });

export async function listEntries(organizationId: string, from: Date, to: Date): Promise<Entry[]> {
  const range = { gte: from, lt: to };
  const [events, orders, dispatches, due, serviced] = await Promise.all([
    prisma.calendarEvent.findMany({ where: { organizationId, startAt: range } }),
    prisma.order.findMany({ where: { organizationId, scheduledAt: range, status: { not: 'CANCELLED' } } }),
    prisma.dispatch.findMany({
      where: { organizationId, assignedAt: range },
      include: { order: true, driver: true },
    }),
    prisma.vehicle.findMany({ where: { organizationId, isActive: true, maintenanceDueAt: range } }),
    prisma.maintenanceRecord.findMany({ where: { performedAt: range, vehicle: { organizationId } }, include: { vehicle: true } }),
  ]);

  return [
    ...events.map((e) => ({ ...e, source: null })),
    ...orders.map((o) =>
      derived(`due-${o.id}`, 'DELIVERY', `${o.orderNumber} due: ${o.customerName}`, o.scheduledAt!, 'order', o.id, o.deliveryAddress)
    ),
    ...dispatches.map((d) =>
      derived(`dispatch-${d.id}`, 'DISPATCH', `${d.order.orderNumber} dispatched to ${d.driver.firstName}`, d.assignedAt, 'order', d.orderId)
    ),
    ...due.map((v) =>
      derived(`service-due-${v.id}`, 'MAINTENANCE', `${v.plateNumber} service due`, v.maintenanceDueAt!, 'vehicle', v.id)
    ),
    ...serviced.map((m) =>
      derived(`serviced-${m.id}`, 'MAINTENANCE', `${m.vehicle.plateNumber}: ${m.description}`, m.performedAt, 'vehicle', m.vehicleId)
    ),
  ].sort((a, b) => a.startAt.getTime() - b.startAt.getTime());
}
