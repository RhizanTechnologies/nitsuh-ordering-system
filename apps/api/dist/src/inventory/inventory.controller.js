"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.InventoryController = void 0;
const common_1 = require("@nestjs/common");
const passport_1 = require("@nestjs/passport");
const access_guard_1 = require("../auth/access.guard");
const inventory_service_1 = require("./inventory.service");
const resell_service_1 = require("./resell.service");
const shared_types_1 = require("@cafe/shared-types");
let InventoryController = class InventoryController {
    constructor(inventoryService, resellService) {
        this.inventoryService = inventoryService;
        this.resellService = resellService;
    }
    async setupResellItem(req, menuItemId, body) {
        return this.resellService.setup(menuItemId, body, req.user);
    }
    async receiveResellItem(req, menuItemId, body) {
        return this.resellService.receive(menuItemId, body, req.user);
    }
    async getBalances(location, role) {
        if (role === 'HEAD_CHEF' || role === 'KITCHEN_STOREKEEPER' || role === 'KITCHEN_STAFF') {
            return this.inventoryService.getStockBalances(shared_types_1.LocationType.KITCHEN_STORE);
        }
        return this.inventoryService.getStockBalances(location);
    }
    async syncCatalog(req) {
        if (req.user.role !== 'OWNER') {
            throw new common_1.ForbiddenException('Only the Owner can restore the built-in menu catalog');
        }
        await this.inventoryService.syncNitsuhCatalogSafely();
        return { success: true };
    }
    async getStockCategories() {
        return this.inventoryService.getStockCategories();
    }
    async createStockCategory(req, body) {
        return this.inventoryService.createStockCategory(body.name, req.user.id);
    }
    async renameStockCategory(req, body) {
        return this.inventoryService.renameStockCategory(body.oldName, body.newName, req.user.id);
    }
    async deleteStockCategory(req, body, queryName) {
        return this.inventoryService.deleteStockCategory(body?.name || queryName || '', req.user.id);
    }
    async flagLowStock(req, id, body) {
        return this.inventoryService.flagIngredientLowStock(id, req.user.id);
    }
    async giveNonCountableToKitchen(req, id, body) {
        return this.inventoryService.giveNonCountableToKitchen(id, body.quantity, req.user.id, body?.notes);
    }
    async updateIngredientMeta(req, id, body) {
        return this.inventoryService.setIngredientMeta(id, body, req.user.id);
    }
    async getIngredientsMeta() {
        const map = await this.inventoryService.getIngredientMetaMap();
        return Object.fromEntries(map.entries());
    }
    async getStockAddRequests() {
        return this.inventoryService.getStockAddRequests();
    }
    async createStockAddRequest(req, body) {
        return this.inventoryService.createStockAddRequest(req.user.id, body.items, body.notes);
    }
    async approveStockAddRequest(req, id, body) {
        return this.inventoryService.reviewStockAddRequest(id, req.user.id, true);
    }
    async rejectStockAddRequest(req, id, body) {
        return this.inventoryService.reviewStockAddRequest(id, req.user.id, false);
    }
    async getAlerts(role) {
        const loc = (role === 'HEAD_CHEF' || role === 'KITCHEN_STOREKEEPER' || role === 'KITCHEN_STAFF')
            ? shared_types_1.LocationType.KITCHEN_STORE
            : undefined;
        return this.inventoryService.getLowStockAlerts(loc);
    }
    async getTransfers() {
        return this.inventoryService.getTransfers();
    }
    async requestTransfer(req, body) {
        return this.inventoryService.requestTransfer(req.user.id, body.items, body.notes);
    }
    async dispatchTransfer(req, id, body) {
        return this.inventoryService.dispatchTransfer(id, req.user.id, body.dispatchedItems);
    }
    async dispatchDirectBatch(req, body) {
        const sender = req.user.id;
        return this.inventoryService.dispatchDirectBatch(sender, body.items, body.notes);
    }
    async rejectTransfer(req, id, body) {
        const rejector = req.user.id;
        return this.inventoryService.rejectTransfer(id, rejector, body.reason);
    }
    async updateIngredientThresholds(id, body) {
        return this.inventoryService.updateIngredientThresholds(id, body);
    }
    async receiveTransfer(req, id, body) {
        const receiverId = req.user.id;
        const items = body.receivedItems || body.items || [];
        return this.inventoryService.receiveTransfer(id, receiverId, items);
    }
    async recordWastage(req, body) {
        return this.inventoryService.recordWastage(req.user.id, body.ingredientId, body.quantity, body.reason, body.locationType);
    }
    async recordDishWastage(req, body) {
        return this.inventoryService.recordDishWastage(req.user.id, body.menuItemId, body.quantity, body.reason);
    }
    async getWastageRequests() {
        return this.inventoryService.getWastageRequests();
    }
    async confirmWastageRequest(req, id, body) {
        return this.inventoryService.confirmWastageRequest(id, req.user.id);
    }
    async rejectWastageRequest(req, id, body) {
        return this.inventoryService.rejectWastageRequest(id, req.user.id);
    }
    async getLedger(limit, page, type, search, date) {
        const lim = limit !== undefined ? parseInt(limit, 10) : undefined;
        const pg = page ? parseInt(page, 10) : 1;
        return this.inventoryService.getLedger(lim, pg, type, search, date);
    }
    async getSuppliers() {
        return this.inventoryService.getSuppliers();
    }
    async createSupplier(body) {
        return this.inventoryService.createSupplier(body);
    }
    async updateSupplier(id, body) {
        return this.inventoryService.updateSupplier(id, body);
    }
    async deleteSupplier(id) {
        return this.inventoryService.deleteSupplier(id);
    }
    async recordPurchaseReceipt(req, body) {
        return this.inventoryService.recordPurchaseReceipt({ ...body, createdById: req.user.id });
    }
    async updateRecipe(body) {
        return this.inventoryService.updateRecipe(body.menuItemId, body.yieldPortions, body.ingredientsList);
    }
    async adjustStock(req, body) {
        const actorId = req.user.id;
        return this.inventoryService.adjustStock(actorId, body.locationType, body.ingredientId, body.deltaQuantity, body.reason, {
            targetQuantity: body.targetQuantity,
            actorRole: req.user?.role,
        });
    }
    async directDispatch(req, body) {
        const senderId = req.user.id;
        const items = body.items || (body.ingredientId && body.quantity ? [{ ingredientId: body.ingredientId, quantity: Number(body.quantity) }] : []);
        return this.inventoryService.directDispatchTransfer(senderId, items, body.notes);
    }
    async getIngredients() {
        return this.inventoryService.getIngredients();
    }
    async getUnits() {
        return this.inventoryService.getUnits();
    }
    async createIngredient(body) {
        return this.inventoryService.createIngredient(body);
    }
    async updateIngredient(id, body) {
        return this.inventoryService.updateIngredient(id, body);
    }
    async deleteIngredient(id) {
        return this.inventoryService.deleteIngredient(id);
    }
};
exports.InventoryController = InventoryController;
__decorate([
    (0, access_guard_1.RequireCapability)('adjust_stock'),
    (0, common_1.Post)('resell/:menuItemId'),
    __param(0, (0, common_1.Request)()),
    __param(1, (0, common_1.Param)('menuItemId')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], InventoryController.prototype, "setupResellItem", null);
__decorate([
    (0, access_guard_1.RequireCapability)('adjust_stock'),
    (0, common_1.Post)('resell/:menuItemId/delivery'),
    __param(0, (0, common_1.Request)()),
    __param(1, (0, common_1.Param)('menuItemId')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], InventoryController.prototype, "receiveResellItem", null);
__decorate([
    (0, common_1.Get)('balances'),
    __param(0, (0, common_1.Query)('location')),
    __param(1, (0, common_1.Query)('role')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], InventoryController.prototype, "getBalances", null);
__decorate([
    (0, common_1.Post)('sync-catalog'),
    __param(0, (0, common_1.Request)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], InventoryController.prototype, "syncCatalog", null);
__decorate([
    (0, access_guard_1.RequirePage)('inventory', 'products'),
    (0, common_1.Get)('categories'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], InventoryController.prototype, "getStockCategories", null);
__decorate([
    (0, common_1.Post)('categories'),
    __param(0, (0, common_1.Request)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], InventoryController.prototype, "createStockCategory", null);
__decorate([
    (0, common_1.Patch)('categories'),
    __param(0, (0, common_1.Request)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], InventoryController.prototype, "renameStockCategory", null);
__decorate([
    (0, common_1.Delete)('categories'),
    __param(0, (0, common_1.Request)()),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Query)('name')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object, String]),
    __metadata("design:returntype", Promise)
], InventoryController.prototype, "deleteStockCategory", null);
__decorate([
    (0, common_1.Post)('ingredients/:id/flag-low-stock'),
    __param(0, (0, common_1.Request)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], InventoryController.prototype, "flagLowStock", null);
__decorate([
    (0, common_1.Post)('ingredients/:id/give-kitchen'),
    __param(0, (0, common_1.Request)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], InventoryController.prototype, "giveNonCountableToKitchen", null);
__decorate([
    (0, common_1.Patch)('ingredients/:id/meta'),
    __param(0, (0, common_1.Request)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], InventoryController.prototype, "updateIngredientMeta", null);
__decorate([
    (0, access_guard_1.RequirePage)('inventory', 'products'),
    (0, common_1.Get)('ingredients/meta'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], InventoryController.prototype, "getIngredientsMeta", null);
__decorate([
    (0, common_1.Get)('stock-add-requests'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], InventoryController.prototype, "getStockAddRequests", null);
__decorate([
    (0, access_guard_1.RequireCapability)('adjust_stock'),
    (0, common_1.Post)('stock-add-requests'),
    __param(0, (0, common_1.Request)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], InventoryController.prototype, "createStockAddRequest", null);
__decorate([
    (0, common_1.Post)('stock-add-requests/:id/approve'),
    __param(0, (0, common_1.Request)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], InventoryController.prototype, "approveStockAddRequest", null);
__decorate([
    (0, common_1.Post)('stock-add-requests/:id/reject'),
    __param(0, (0, common_1.Request)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], InventoryController.prototype, "rejectStockAddRequest", null);
__decorate([
    (0, common_1.Get)('alerts'),
    __param(0, (0, common_1.Query)('role')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], InventoryController.prototype, "getAlerts", null);
__decorate([
    (0, common_1.Get)('transfers'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], InventoryController.prototype, "getTransfers", null);
__decorate([
    (0, common_1.Post)('transfers/request'),
    __param(0, (0, common_1.Request)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], InventoryController.prototype, "requestTransfer", null);
__decorate([
    (0, common_1.Post)('transfers/:id/dispatch'),
    __param(0, (0, common_1.Request)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], InventoryController.prototype, "dispatchTransfer", null);
__decorate([
    (0, common_1.Post)('transfers/dispatch-batch'),
    __param(0, (0, common_1.Request)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], InventoryController.prototype, "dispatchDirectBatch", null);
__decorate([
    (0, common_1.Post)('transfers/:id/reject'),
    __param(0, (0, common_1.Request)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], InventoryController.prototype, "rejectTransfer", null);
__decorate([
    (0, common_1.Patch)('ingredients/:id/thresholds'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], InventoryController.prototype, "updateIngredientThresholds", null);
__decorate([
    (0, common_1.Post)('transfers/:id/receive'),
    __param(0, (0, common_1.Request)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], InventoryController.prototype, "receiveTransfer", null);
__decorate([
    (0, common_1.Post)('wastage'),
    __param(0, (0, common_1.Request)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], InventoryController.prototype, "recordWastage", null);
__decorate([
    (0, common_1.Post)('wastage/dish'),
    __param(0, (0, common_1.Request)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], InventoryController.prototype, "recordDishWastage", null);
__decorate([
    (0, common_1.Get)('wastage/requests'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], InventoryController.prototype, "getWastageRequests", null);
__decorate([
    (0, common_1.Post)('wastage/:id/confirm'),
    __param(0, (0, common_1.Request)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], InventoryController.prototype, "confirmWastageRequest", null);
__decorate([
    (0, common_1.Post)('wastage/:id/reject'),
    __param(0, (0, common_1.Request)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], InventoryController.prototype, "rejectWastageRequest", null);
__decorate([
    (0, common_1.Get)('ledger'),
    __param(0, (0, common_1.Query)('limit')),
    __param(1, (0, common_1.Query)('page')),
    __param(2, (0, common_1.Query)('type')),
    __param(3, (0, common_1.Query)('search')),
    __param(4, (0, common_1.Query)('date')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, String, String]),
    __metadata("design:returntype", Promise)
], InventoryController.prototype, "getLedger", null);
__decorate([
    (0, common_1.Get)('suppliers'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], InventoryController.prototype, "getSuppliers", null);
__decorate([
    (0, common_1.Post)('suppliers'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], InventoryController.prototype, "createSupplier", null);
__decorate([
    (0, common_1.Patch)('suppliers/:id'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], InventoryController.prototype, "updateSupplier", null);
__decorate([
    (0, common_1.Delete)('suppliers/:id'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], InventoryController.prototype, "deleteSupplier", null);
__decorate([
    (0, access_guard_1.RequireCapability)('adjust_stock'),
    (0, common_1.Post)('purchases'),
    __param(0, (0, common_1.Request)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], InventoryController.prototype, "recordPurchaseReceipt", null);
__decorate([
    (0, access_guard_1.RequirePage)('inventory', 'products'),
    (0, common_1.Post)('recipes'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], InventoryController.prototype, "updateRecipe", null);
__decorate([
    (0, access_guard_1.RequireCapability)('adjust_stock'),
    (0, common_1.Post)('adjust'),
    __param(0, (0, common_1.Request)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], InventoryController.prototype, "adjustStock", null);
__decorate([
    (0, common_1.Post)('transfers/direct-dispatch'),
    __param(0, (0, common_1.Request)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], InventoryController.prototype, "directDispatch", null);
__decorate([
    (0, access_guard_1.RequirePage)('inventory', 'products'),
    (0, common_1.Get)('ingredients'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], InventoryController.prototype, "getIngredients", null);
__decorate([
    (0, access_guard_1.RequirePage)('inventory', 'products'),
    (0, common_1.Get)('units'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], InventoryController.prototype, "getUnits", null);
__decorate([
    (0, access_guard_1.RequireCapability)('adjust_stock'),
    (0, common_1.Post)('ingredients'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], InventoryController.prototype, "createIngredient", null);
__decorate([
    (0, access_guard_1.RequireCapability)('adjust_stock'),
    (0, common_1.Patch)('ingredients/:id'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], InventoryController.prototype, "updateIngredient", null);
__decorate([
    (0, access_guard_1.RequireCapability)('adjust_stock'),
    (0, common_1.Delete)('ingredients/:id'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], InventoryController.prototype, "deleteIngredient", null);
exports.InventoryController = InventoryController = __decorate([
    (0, common_1.UseGuards)((0, passport_1.AuthGuard)('jwt'), access_guard_1.AccessGuard),
    (0, access_guard_1.RequirePage)('inventory'),
    (0, common_1.Controller)('inventory'),
    __metadata("design:paramtypes", [inventory_service_1.InventoryService,
        resell_service_1.ResellService])
], InventoryController);
//# sourceMappingURL=inventory.controller.js.map