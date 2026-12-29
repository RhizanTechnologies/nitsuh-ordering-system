import { PrismaClient, TableStatus } from '@prisma/client';
import { confirmDatabase } from './confirm-database';

const prisma = new PrismaClient();

// The owner's settings are stored as audit log rows, so these must survive a clean-up.
const SETTINGS_ENTITIES = [
  'SYSTEM_CONFIG',
  'BusinessSettings',
  'INGREDIENT_META',
  'STOCK_CATEGORY',
  'PUSH_SUBSCRIPTION',
  'User',
];

async function cleanData() {
  confirmDatabase('deletes every order, payment, expense and stock movement');
  console.log('🧹 Purging operational, transactional, and mock test data...');

  // 1. Delete Order-related data
  const deletedPayments = await prisma.payment.deleteMany({});
  console.log(`Deleted ${deletedPayments.count} payments`);

  const deletedOrderItems = await prisma.orderItem.deleteMany({});
  console.log(`Deleted ${deletedOrderItems.count} order items`);

  const deletedOrders = await prisma.order.deleteMany({});
  console.log(`Deleted ${deletedOrders.count} orders`);

  // 2. Delete Stock Transfers
  const deletedTransferItems = await prisma.stockTransferItem.deleteMany({});
  console.log(`Deleted ${deletedTransferItems.count} stock transfer items`);

  const deletedTransfers = await prisma.stockTransfer.deleteMany({});
  console.log(`Deleted ${deletedTransfers.count} stock transfers`);

  // 3. Delete Purchase Orders
  const deletedPoItems = await prisma.purchaseOrderItem.deleteMany({});
  console.log(`Deleted ${deletedPoItems.count} purchase order items`);

  const deletedPos = await prisma.purchaseOrder.deleteMany({});
  console.log(`Deleted ${deletedPos.count} purchase orders`);

  // 4. Delete Inventory Transactions / Ledgers
  const deletedTransactions = await prisma.inventoryTransaction.deleteMany({});
  console.log(`Deleted ${deletedTransactions.count} inventory transactions`);

  // 5. Delete Expenses
  const deletedExpenses = await prisma.expense.deleteMany({});
  console.log(`Deleted ${deletedExpenses.count} expenses`);

  // 6. Delete Shifts & Audit Logs
  const deletedShifts = await prisma.cashierShift.deleteMany({});
  console.log(`Deleted ${deletedShifts.count} cashier shifts`);

  const deletedAuditLogs = await prisma.auditLog.deleteMany({
    where: { entityName: { notIn: SETTINGS_ENTITIES } },
  });
  console.log(`Deleted ${deletedAuditLogs.count} audit logs (settings kept)`);

  // 7. Reset all Dining Tables to AVAILABLE
  const updatedTables = await prisma.diningTable.updateMany({
    data: {
      status: TableStatus.AVAILABLE
    }
  });
  console.log(`Reset ${updatedTables.count} dining tables to AVAILABLE`);

  // 8. Reset reservedQuantity in InventoryBalance to 0
  const updatedBalances = await prisma.inventoryBalance.updateMany({
    data: {
      reservedQuantity: 0
    }
  });
  console.log(`Reset reserved quantities across ${updatedBalances.count} inventory balances`);

  console.log('✨ Clean slate ready: All products, categories, recipes, ingredients, locations, and auth users preserved!');
}

cleanData()
  .catch((e) => {
    console.error('❌ Error during data purge:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
