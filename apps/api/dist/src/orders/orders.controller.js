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
exports.OrdersController = void 0;
const common_1 = require("@nestjs/common");
const passport_1 = require("@nestjs/passport");
const access_guard_1 = require("../auth/access.guard");
const orders_service_1 = require("./orders.service");
let OrdersController = class OrdersController {
    constructor(ordersService) {
        this.ordersService = ordersService;
    }
    async getOrders(req, statuses, tableId, waiterId, limit) {
        const statusArray = statuses ? statuses.split(',') : undefined;
        const parsedLimit = limit ? parseInt(limit, 10) : undefined;
        return this.ordersService.getOrders({
            statuses: statusArray,
            tableId,
            waiterId,
            limit: parsedLimit,
            includeBatch: req.access.role === 'OWNER',
        });
    }
    async createBatchOrder(req, body) {
        if (req.access.role !== 'OWNER') {
            throw new common_1.ForbiddenException('Only the Owner can record a batch order.');
        }
        return this.ordersService.createBatchOrder({ ...body, userId: req.user.id });
    }
    async createBeuOrder(req, body) {
        return this.ordersService.createBeuOrder({ ...body, userId: req.user.id });
    }
    async getBeuOrders(timeframe) {
        return this.ordersService.getBeuOrders(timeframe);
    }
    async getBeuSettings() {
        return this.ordersService.getBeuSettings();
    }
    async updateBeuSettings(req, body) {
        if (req.access.role !== 'OWNER') {
            throw new common_1.ForbiddenException('Only the Owner can change the beU discount.');
        }
        return this.ordersService.updateBeuSettings(body.discountPercent, req.user.id);
    }
    async getWaiterSlips() {
        return this.ordersService.getWaiterDraftSlips();
    }
    async createWaiterDraftNote(req, body) {
        try {
            return await this.ordersService.createWaiterDraftNote({
                ...body,
                waiterId: req.access.hasPage('pos') ? body.waiterId : req.user.id,
                access: req.access,
            });
        }
        catch (err) {
            if (err instanceof common_1.HttpException)
                throw err;
            console.error('ERROR in createWaiterDraftNote:', err);
            throw new common_1.BadRequestException(err?.message || 'Failed to create waiter draft note');
        }
    }
    async updateWaiterDraftNotePut(id, body) {
        try {
            return await this.ordersService.updateWaiterDraftNote(id, body);
        }
        catch (err) {
            if (err instanceof common_1.HttpException)
                throw err;
            console.error('ERROR in updateWaiterDraftNotePut:', err);
            throw new common_1.BadRequestException(err?.message || 'Failed to update waiter draft note');
        }
    }
    async updateWaiterDraftNotePatch(id, body) {
        try {
            return await this.ordersService.updateWaiterDraftNote(id, body);
        }
        catch (err) {
            if (err instanceof common_1.HttpException)
                throw err;
            console.error('ERROR in updateWaiterDraftNotePatch:', err);
            throw new common_1.BadRequestException(err?.message || 'Failed to update waiter draft note');
        }
    }
    async createPosOrder(req, body) {
        return this.ordersService.createPosOrder({ ...body, cashierId: req.user.id }, req.access);
    }
    async confirmOrder(req, id) {
        return this.ordersService.confirmOrder(id, req.user.id);
    }
    async updateAndConfirmOrderPut(req, id, body) {
        try {
            return await this.ordersService.updateAndConfirmDraftNote(id, { ...body, cashierId: req.user.id }, req.access);
        }
        catch (err) {
            if (err instanceof common_1.HttpException)
                throw err;
            console.error('ERROR in updateAndConfirmOrderPut:', err);
            throw new common_1.BadRequestException(err?.message || 'Failed to update and confirm order');
        }
    }
    async updateAndConfirmOrderPost(req, id, body) {
        try {
            return await this.ordersService.updateAndConfirmDraftNote(id, { ...body, cashierId: req.user.id }, req.access);
        }
        catch (err) {
            if (err instanceof common_1.HttpException)
                throw err;
            console.error('ERROR in updateAndConfirmOrderPost:', err);
            throw new common_1.BadRequestException(err?.message || 'Failed to update and confirm order');
        }
    }
    async appendItems(req, id, body) {
        return this.ordersService.appendItemsToOrder(id, {
            ...body,
            cashierId: req.user.id,
            fromPos: req.access.hasPage('pos'),
        });
    }
    async updateStatus(req, id, body) {
        return this.ordersService.updateOrderStatus(id, body.status, req.user.id, req.access, body.reason);
    }
    async updateStationStatus(req, id, body) {
        if (!req.access.hasPage(body.station === 'BARISTA' ? 'barista' : 'kds')) {
            throw new common_1.ForbiddenException('Your role does not run this station.');
        }
        return this.ordersService.updateStationOrderStatus(id, body.station, body.status, req.user.id);
    }
    async recordCookingWaste(req, id, body) {
        return this.ordersService.recordCookingStageWaste(id, { ...body, userId: req.user.id });
    }
    async recordPayment(id, body) {
        return this.ordersService.recordPayment(id, body);
    }
};
exports.OrdersController = OrdersController;
__decorate([
    (0, access_guard_1.RequirePage)('pos', 'kds', 'barista', 'waiter', 'tables'),
    (0, common_1.Get)(),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Query)('statuses')),
    __param(2, (0, common_1.Query)('tableId')),
    __param(3, (0, common_1.Query)('waiterId')),
    __param(4, (0, common_1.Query)('limit')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String, String, String]),
    __metadata("design:returntype", Promise)
], OrdersController.prototype, "getOrders", null);
__decorate([
    (0, access_guard_1.RequirePage)('pos'),
    (0, common_1.Post)('batch'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], OrdersController.prototype, "createBatchOrder", null);
__decorate([
    (0, access_guard_1.RequirePage)('kds', 'pos'),
    (0, common_1.Post)('beu'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], OrdersController.prototype, "createBeuOrder", null);
__decorate([
    (0, access_guard_1.RequirePage)('profit'),
    (0, common_1.Get)('beu'),
    __param(0, (0, common_1.Query)('timeframe')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], OrdersController.prototype, "getBeuOrders", null);
__decorate([
    (0, access_guard_1.RequirePage)('profit', 'kds', 'pos'),
    (0, common_1.Get)('beu-settings'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], OrdersController.prototype, "getBeuSettings", null);
__decorate([
    (0, access_guard_1.RequirePage)('profit'),
    (0, common_1.Patch)('beu-settings'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], OrdersController.prototype, "updateBeuSettings", null);
__decorate([
    (0, access_guard_1.RequirePage)('pos', 'waiter'),
    (0, common_1.Get)('waiter-slips'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], OrdersController.prototype, "getWaiterSlips", null);
__decorate([
    (0, access_guard_1.RequirePage)('waiter', 'pos'),
    (0, common_1.Post)('waiter-note'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], OrdersController.prototype, "createWaiterDraftNote", null);
__decorate([
    (0, access_guard_1.RequirePage)('waiter', 'pos'),
    (0, common_1.Put)(':id/draft-note'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], OrdersController.prototype, "updateWaiterDraftNotePut", null);
__decorate([
    (0, access_guard_1.RequirePage)('waiter', 'pos'),
    (0, common_1.Patch)(':id/draft-note'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], OrdersController.prototype, "updateWaiterDraftNotePatch", null);
__decorate([
    (0, access_guard_1.RequirePage)('pos'),
    (0, common_1.Post)('pos'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], OrdersController.prototype, "createPosOrder", null);
__decorate([
    (0, access_guard_1.RequirePage)('pos'),
    (0, common_1.Post)(':id/confirm'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], OrdersController.prototype, "confirmOrder", null);
__decorate([
    (0, access_guard_1.RequirePage)('pos'),
    (0, common_1.Put)(':id/update-and-confirm'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], OrdersController.prototype, "updateAndConfirmOrderPut", null);
__decorate([
    (0, access_guard_1.RequirePage)('pos'),
    (0, common_1.Post)(':id/update-and-confirm'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], OrdersController.prototype, "updateAndConfirmOrderPost", null);
__decorate([
    (0, access_guard_1.RequirePage)('pos', 'waiter'),
    (0, common_1.Post)(':id/append-items'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], OrdersController.prototype, "appendItems", null);
__decorate([
    (0, access_guard_1.RequirePage)('pos', 'kds', 'barista', 'waiter'),
    (0, common_1.Patch)(':id/status'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], OrdersController.prototype, "updateStatus", null);
__decorate([
    (0, access_guard_1.RequirePage)('kds', 'barista'),
    (0, common_1.Patch)(':id/station-status'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], OrdersController.prototype, "updateStationStatus", null);
__decorate([
    (0, access_guard_1.RequirePage)('kds'),
    (0, common_1.Post)(':id/cooking-waste'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], OrdersController.prototype, "recordCookingWaste", null);
__decorate([
    (0, access_guard_1.RequirePage)('pos'),
    (0, common_1.Post)(':id/payment'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], OrdersController.prototype, "recordPayment", null);
exports.OrdersController = OrdersController = __decorate([
    (0, common_1.UseGuards)((0, passport_1.AuthGuard)('jwt'), access_guard_1.AccessGuard),
    (0, common_1.Controller)('orders'),
    __metadata("design:paramtypes", [orders_service_1.OrdersService])
], OrdersController);
//# sourceMappingURL=orders.controller.js.map