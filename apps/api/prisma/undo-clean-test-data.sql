-- Puts the database back to how it was just before src/clean-test-data.ts removed the test activity.
-- Everything added after that is lost, so take a backup first.
-- Keep the backup_before_opening schema: it is what stops the clean-up from running again.
BEGIN;
TRUNCATE "User", "Unit", "InventoryLocation", "Category", "DiningTable", "Supplier", "BusinessSettings", "CashierShift", "Ingredient", "StockTransfer", "Order", "Expense", "PurchaseOrder", "AuditLog", "InventoryBalance", "InventoryTransaction", "StockTransferItem", "MenuItem", "Payment", "PurchaseOrderItem", "MenuItemAddon", "Recipe", "OrderItem", "RecipeIngredient";
INSERT INTO "User" SELECT * FROM backup_before_opening."User";
INSERT INTO "Unit" SELECT * FROM backup_before_opening."Unit";
INSERT INTO "InventoryLocation" SELECT * FROM backup_before_opening."InventoryLocation";
INSERT INTO "Category" SELECT * FROM backup_before_opening."Category";
INSERT INTO "DiningTable" SELECT * FROM backup_before_opening."DiningTable";
INSERT INTO "Supplier" SELECT * FROM backup_before_opening."Supplier";
INSERT INTO "BusinessSettings" SELECT * FROM backup_before_opening."BusinessSettings";
INSERT INTO "CashierShift" SELECT * FROM backup_before_opening."CashierShift";
INSERT INTO "Ingredient" SELECT * FROM backup_before_opening."Ingredient";
INSERT INTO "StockTransfer" SELECT * FROM backup_before_opening."StockTransfer";
INSERT INTO "Order" SELECT * FROM backup_before_opening."Order";
INSERT INTO "Expense" SELECT * FROM backup_before_opening."Expense";
INSERT INTO "PurchaseOrder" SELECT * FROM backup_before_opening."PurchaseOrder";
INSERT INTO "AuditLog" SELECT * FROM backup_before_opening."AuditLog";
INSERT INTO "InventoryBalance" SELECT * FROM backup_before_opening."InventoryBalance";
INSERT INTO "InventoryTransaction" SELECT * FROM backup_before_opening."InventoryTransaction";
INSERT INTO "StockTransferItem" SELECT * FROM backup_before_opening."StockTransferItem";
INSERT INTO "MenuItem" SELECT * FROM backup_before_opening."MenuItem";
INSERT INTO "Payment" SELECT * FROM backup_before_opening."Payment";
INSERT INTO "PurchaseOrderItem" SELECT * FROM backup_before_opening."PurchaseOrderItem";
INSERT INTO "MenuItemAddon" SELECT * FROM backup_before_opening."MenuItemAddon";
INSERT INTO "Recipe" SELECT * FROM backup_before_opening."Recipe";
INSERT INTO "OrderItem" SELECT * FROM backup_before_opening."OrderItem";
INSERT INTO "RecipeIngredient" SELECT * FROM backup_before_opening."RecipeIngredient";
COMMIT;
