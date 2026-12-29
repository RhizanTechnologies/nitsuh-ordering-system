import { Logger } from '@nestjs/common';
import { Prisma, PrismaClient, TableStatus } from '@prisma/client';

/**
 * One-time removal of the activity created while testing, before the cafe opened.
 * It runs when the live API starts, and copies every table into the schema below first. That schema
 * existing means it has already run, so do not drop it while this file is still in use.
 * To undo: prisma/undo-clean-test-data.sql
 */
const BACKUP_SCHEMA = 'backup_before_opening';

// Every order up to here was confirmed as a test. A newer one could be a real sale, so nothing is deleted then.
const LAST_TEST_MOMENT = new Date('2026-12-29T16:15:00Z');

// Only these logs are deleted, because the owner's settings are audit log rows too
const TEST_LOGS: Prisma.AuditLogWhereInput = {
  OR: [
    {
      entityName: {
        in: [
          'APP_NOTIFICATION',
          'InventoryBalance',
          'ORDER_ITEM_DEDUCTED',
          'ORDER_REQUEST',
          'ORDER_TIMING',
          'STOCK_ADD_REQUEST',
          'WASTAGE_REQUEST',
        ],
      },
    },
    { entityName: 'User', action: 'CREDENTIAL_RESET_REQUEST' },
  ],
};

// Test entries already hidden in the app
const TEST_MENU_ITEMS = ['product 1', 'product 2', 'prod 3'];
const TEST_STOCK_ITEMS = ['chk burger'];
const plainName = (name: string) => name.split('/')[0].trim().toLowerCase();

const logger = new Logger('CleanTestData');

export async function cleanTestDataOnce(prisma: PrismaClient) {
  if (process.env.VERCEL_ENV !== 'production') return;
  try {
    const [{ done }] = await prisma.$queryRaw<{ done: boolean }[]>`
      SELECT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = ${BACKUP_SCHEMA}) AS done`;
    if (done) return;

    // One fixed view of the data: the backup holds exactly what is deleted, and any error undoes everything
    await prisma.$transaction(
      async (tx) => {
        const newer = await tx.order.count({ where: { createdAt: { gt: LAST_TEST_MOMENT } } });
        if (newer > 0) {
          logger.warn(`Skipped: ${newer} order(s) are newer than the test period.`);
          return;
        }
        // Fails if another copy of the API is already doing this
        await tx.$executeRawUnsafe(`CREATE SCHEMA "${BACKUP_SCHEMA}"`);
        for (const { name } of Prisma.dmmf.datamodel.models) {
          await tx.$executeRawUnsafe(`CREATE TABLE "${BACKUP_SCHEMA}"."${name}" AS TABLE "${name}"`);
        }
        await removeTestData(tx);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead, maxWait: 10_000, timeout: 50_000 },
    );
  } catch (err: any) {
    // The API must start even if this fails; it is tried again on the next start
    logger.error(`Nothing was deleted: ${err?.message}`);
  }
}

async function removeTestData(tx: Prisma.TransactionClient) {
  await tx.payment.deleteMany();
  await tx.orderItem.deleteMany();
  const orders = await tx.order.deleteMany();
  await tx.stockTransferItem.deleteMany();
  await tx.stockTransfer.deleteMany();
  await tx.purchaseOrderItem.deleteMany();
  await tx.purchaseOrder.deleteMany();
  await tx.supplier.deleteMany(); // the app no longer has a suppliers feature
  await tx.inventoryTransaction.deleteMany();
  await tx.expense.deleteMany();
  await tx.cashierShift.deleteMany();
  await tx.auditLog.deleteMany({ where: TEST_LOGS });

  const hiddenItems = await tx.menuItem.findMany({ where: { isAvailable: false }, select: { id: true, name: true } });
  await tx.menuItem.deleteMany({
    where: { id: { in: hiddenItems.filter((m) => TEST_MENU_ITEMS.includes(plainName(m.name))).map((m) => m.id) } },
  });
  // A stock item that a recipe or add-on still uses is kept
  const hiddenStock = await tx.ingredient.findMany({
    where: { isActive: false, recipeIngredients: { none: {} }, directSoldInMenuItems: { none: {} }, addons: { none: {} } },
    select: { id: true, name: true },
  });
  const stockIds = hiddenStock.filter((i) => TEST_STOCK_ITEMS.includes(plainName(i.name))).map((i) => i.id);
  await tx.inventoryBalance.deleteMany({ where: { ingredientId: { in: stockIds } } });
  await tx.ingredient.deleteMany({ where: { id: { in: stockIds } } });

  await tx.diningTable.updateMany({
    where: { status: TableStatus.OCCUPIED },
    data: { status: TableStatus.AVAILABLE },
  });
  await tx.inventoryBalance.updateMany({ where: { quantity: { lt: 0 } }, data: { quantity: 0 } });
  // Reserved stock only belongs to transfers, and those are gone
  await tx.inventoryBalance.updateMany({ where: { reservedQuantity: { not: 0 } }, data: { reservedQuantity: 0 } });

  logger.log(`Test data removed (${orders.count} orders). Copy kept in schema ${BACKUP_SCHEMA}.`);
}
