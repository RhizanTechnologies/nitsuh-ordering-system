-- Puts back the orders that src/clear-trial-orders.ts removed. Anything added since then is kept.
-- Keep the backup_before_first_day schema: it is what stops the clean-up from running again.
BEGIN;
INSERT INTO "Order" SELECT * FROM backup_before_first_day."Order" ON CONFLICT DO NOTHING;
INSERT INTO "OrderItem" SELECT * FROM backup_before_first_day."OrderItem" ON CONFLICT DO NOTHING;
INSERT INTO "Payment" SELECT * FROM backup_before_first_day."Payment" ON CONFLICT DO NOTHING;
INSERT INTO "InventoryTransaction" SELECT * FROM backup_before_first_day."InventoryTransaction" ON CONFLICT DO NOTHING;
INSERT INTO "AuditLog" SELECT * FROM backup_before_first_day."AuditLog"
  WHERE "entityName" IN ('ORDER_REQUEST', 'ORDER_TIMING', 'ORDER_ITEM_DEDUCTED', 'APP_NOTIFICATION') ON CONFLICT DO NOTHING;
COMMIT;
