import { NotificationType } from '@prisma/client';
import { prisma } from '../config/database.js';
import { emitToOrg } from '../sockets/index.js';

interface Notice {
  category: string;
  type: NotificationType;
  title: string;
  message: string;
  /** "order:<id>", "driver:<id>" or "vehicle:<id>", used to link to the record */
  relatedEntity: string;
}

export async function notify(organizationId: string, notice: Notice) {
  await prisma.notification.create({ data: { organizationId, ...notice } });
  emitToOrg(organizationId, 'notification');
}
