"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LAST_TRIAL_ORDER = void 0;
exports.clearTrialOrdersOnce = clearTrialOrdersOnce;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const BACKUP_SCHEMA = 'backup_before_first_day';
exports.LAST_TRIAL_ORDER = new Date('2026-12-30T15:19:12.290Z');
const logger = new common_1.Logger('ClearTrialOrders');
async function clearTrialOrdersOnce(prisma) {
    if (process.env.VERCEL_ENV !== 'production')
        return;
    try {
        const [{ done }] = await prisma.$queryRaw `
      SELECT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = ${BACKUP_SCHEMA}) AS done`;
        if (done)
            return;
        await prisma.$transaction(async (tx) => {
            await tx.$executeRawUnsafe(`CREATE SCHEMA "${BACKUP_SCHEMA}"`);
            for (const { name } of client_1.Prisma.dmmf.datamodel.models) {
                await tx.$executeRawUnsafe(`CREATE TABLE "${BACKUP_SCHEMA}"."${name}" AS TABLE "${name}"`);
            }
            await removeTrialOrders(tx);
        }, { isolationLevel: client_1.Prisma.TransactionIsolationLevel.RepeatableRead, maxWait: 10_000, timeout: 50_000 });
    }
    catch (err) {
        logger.error(`Nothing was deleted: ${err?.message}`);
    }
}
async function removeTrialOrders(tx) {
    const orders = await tx.order.findMany({
        where: { createdAt: { lte: exports.LAST_TRIAL_ORDER } },
        select: { id: true, orderNumber: true, createdAt: true, tableId: true, items: { select: { id: true } } },
        orderBy: { createdAt: 'asc' },
    });
    if (orders.length === 0)
        return;
    const orderIds = orders.map((o) => o.id);
    const itemIds = orders.flatMap((o) => o.items.map((i) => i.id));
    const tableIds = orders.flatMap((o) => (o.tableId ? [o.tableId] : []));
    const newer = await tx.order.findMany({ where: { id: { notIn: orderIds } }, select: { orderNumber: true } });
    const keep = new Set(newer.map((o) => o.orderNumber));
    await tx.inventoryTransaction.deleteMany({
        where: {
            transactionType: {
                in: [client_1.InventoryTransactionType.PRODUCTION_CONSUMPTION, client_1.InventoryTransactionType.DIRECT_SALE_DEDUCT],
            },
            referenceId: { in: orders.map((o) => o.orderNumber).filter((n) => !keep.has(n)) },
            createdAt: { gte: orders[0].createdAt },
        },
    });
    const logs = await tx.auditLog.findMany({
        where: { entityName: { in: ['ORDER_REQUEST', 'APP_NOTIFICATION'] } },
        select: { id: true, entityName: true, createdAt: true, newValue: true },
    });
    const trialIds = new Set(orderIds);
    const logIds = logs
        .filter(({ entityName, createdAt, newValue }) => {
        const value = newValue || {};
        return entityName === 'ORDER_REQUEST'
            ? trialIds.has(value.orderId)
            : !!value.orderNumber && createdAt <= new Date(exports.LAST_TRIAL_ORDER.getTime() + 60_000);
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
    await tx.diningTable.updateMany({
        where: {
            id: { in: tableIds },
            status: client_1.TableStatus.OCCUPIED,
            orders: {
                none: {
                    status: { notIn: [client_1.OrderStatus.COMPLETED, client_1.OrderStatus.CANCELLED] },
                    paymentStatus: { not: client_1.PaymentStatus.PAID },
                },
            },
        },
        data: { status: client_1.TableStatus.AVAILABLE },
    });
    logger.log(`${orders.length} trial orders removed. Copy kept in schema ${BACKUP_SCHEMA}.`);
}
//# sourceMappingURL=clear-trial-orders.js.map