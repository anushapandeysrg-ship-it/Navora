import { OrderStatus } from '@prisma/client';
import { prisma } from '../config/database.js';
import { notify } from './notify.js';

// Status changes worth telling the team about
const ANNOUNCE: Partial<Record<OrderStatus, [string, 'INFO' | 'SUCCESS' | 'WARNING' | 'ERROR', string]>> = {
  ASSIGNED: ['ASSIGNMENT', 'INFO', 'assignment updated'],
  DELIVERED: ['COMPLETED', 'SUCCESS', 'delivered'],
  DELAYED: ['DELAYED', 'WARNING', 'delayed'],
  FAILED: ['FAILED', 'ERROR', 'delivery failed'],
};

/** Appends to an order's timeline. changedBy is null when the system made the change. */
export async function recordStatus(orderId: string, status: OrderStatus, changedBy?: string | null, note?: string | null) {
  await prisma.orderStatusHistory.create({ data: { orderId, status, changedBy, note } });
  const announce = ANNOUNCE[status];
  if (!announce) return;
  const order = await prisma.order.findUniqueOrThrow({ where: { id: orderId } });
  const [category, type, what] = announce;
  await notify(order.organizationId, {
    category, type, relatedEntity: `order:${orderId}`,
    title: `${order.orderNumber} ${what}`,
    message: `${order.customerName}${note ? `: ${note}` : ''}`,
  });
}
