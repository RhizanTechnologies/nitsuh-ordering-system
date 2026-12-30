import { Logger } from '@nestjs/common';
import { InventoryTransactionType, OrderStatus, PaymentStatus, Prisma, PrismaClient, TableStatus } from '@prisma/client';

/**
 * One-time removal of the orders staff made while trying the system on 30 December 2026.
 * It runs when the live API starts, and copies every table into the schema below first. That schema
 * existing means it has already run, so do not drop it while this file is still in use.
 * Stock amounts are not changed. To undo: prisma/undo-clear-trial-orders.sql
 */
const BACKUP_SCHEMA = 'backup_before_first_day';

// When order #8312, the last trial order, was made. Later orders may be real sales and are always kept.
export const LAST_TRIAL_ORDER = new Date('2026-12-30T15:19:12.290Z');

const logger = new Logger('ClearTrialOrders');

export async function clearTrialOrdersOnce(prisma: PrismaClient) {
  if (process.env.VERCEL_ENV !== 'production') return;
  try {
    const [{ done }] = await prisma.$queryRaw<{ done: boolean }[]>`
      SELECT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = ${BACKUP_SCHEMA}) AS done`;
    if (done) return;

    // One fixed view of the data: the backup holds exactly what is deleted, and any error undoes everything
    await prisma.$transaction(
      async (tx) => {
        // Fails if another copy of the API is already doing this
        await tx.$executeRawUnsafe(`CREATE SCHEMA "${BACKUP_SCHEMA}"`);
        for (const { name } of Prisma.dmmf.datamodel.models) {
          await tx.$executeRawUnsafe(`CREATE TABLE "${BACKUP_SCHEMA}"."${name}" AS TABLE "${name}"`);
        }
        await removeTrialOrders(tx);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead, maxWait: 10_000, timeout: 50_000 },
    );
  } catch (err: any) {
    // The API must start even if this fails; it is tried again on the next start
    logger.error(`Nothing was deleted: ${err?.message}`);
  }
}

async function removeTrialOrders(tx: Prisma.TransactionClient) {
  const orders = await tx.order.findMany({
    where: { createdAt: { lte: LAST_TRIAL_ORDER } },
    select: { id: true, orderNumber: true, createdAt: true, tableId: true, items: { select: { id: true } } },
    orderBy: { createdAt: 'asc' },
  });
  if (orders.length === 0) return;
  const orderIds = orders.map((o) => o.id);
  const itemIds = orders.flatMap((o) => o.items.map((i) => i.id));
  const tableIds = orders.flatMap((o) => (o.tableId ? [o.tableId] : []));

  // Stock history only knows the order number, so leave out any number a newer order also has
  const newer = await tx.order.findMany({ where: { id: { notIn: orderIds } }, select: { orderNumber: true } });
  const keep = new Set(newer.map((o) => o.orderNumber));
  await tx.inventoryTransaction.deleteMany({
    where: {
      transactionType: {
        in: [InventoryTransactionType.PRODUCTION_CONSUMPTION, InventoryTransactionType.DIRECT_SALE_DEDUCT],
      },
      referenceId: { in: orders.map((o) => o.orderNumber).filter((n) => !keep.has(n)) },
      createdAt: { gte: orders[0].createdAt },
    },
  });

  // Order requests and notifications name their order inside the JSON value
  const logs = await tx.auditLog.findMany({
    where: { entityName: { in: ['ORDER_REQUEST', 'APP_NOTIFICATION'] } },
    select: { id: true, entityName: true, createdAt: true, newValue: true },
  });
  const trialIds = new Set(orderIds);
  const logIds = logs
    .filter(({ entityName, createdAt, newValue }) => {
      const value = (newValue as any) || {};
      return entityName === 'ORDER_REQUEST'
        ? trialIds.has(value.orderId)
        : !!value.orderNumber && createdAt <= new Date(LAST_TRIAL_ORDER.getTime() + 60_000);
    })
    .map((l) => l.id);
  await tx.auditLog.deleteMany({
    where: {
      OR: [
        { id: { in: logIds } },
        { entityName: 'ORDER_TIMING', entityId: { in: orderIds } },
        { entityName: 'ORDER_ITEM_DEDUCTED', entityId: { in: itemIds } },
      ],
    },
  });

  await tx.payment.deleteMany({ where: { orderId: { in: orderIds } } });
  await tx.orderItem.deleteMany({ where: { orderId: { in: orderIds } } });
  await tx.order.deleteMany({ where: { id: { in: orderIds } } });

  // A table stays occupied if a newer bill is still open on it
  await tx.diningTable.updateMany({
    where: {
      id: { in: tableIds },
      status: TableStatus.OCCUPIED,
      orders: {
        none: {
          status: { notIn: [OrderStatus.COMPLETED, OrderStatus.CANCELLED] },
          paymentStatus: { not: PaymentStatus.PAID },
        },
      },
    },
    data: { status: TableStatus.AVAILABLE },
  });
  logger.log(`${orders.length} trial orders removed. Copy kept in schema ${BACKUP_SCHEMA}.`);
}
