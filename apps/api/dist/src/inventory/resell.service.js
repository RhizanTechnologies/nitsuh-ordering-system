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
Object.defineProperty(exports, "__esModule", { value: true });
exports.ResellService = void 0;
const common_1 = require("@nestjs/common");
const shared_types_1 = require("@cafe/shared-types");
const prisma_service_1 = require("../prisma.service");
const events_gateway_1 = require("../events/events.gateway");
const inventory_service_1 = require("./inventory.service");
const MAX = 9_999_999;
function amount(value, label, min = 0) {
    const n = value === null || value === '' ? NaN : Number(value);
    if (!Number.isFinite(n) || n < min || n > MAX) {
        throw new common_1.BadRequestException(`${label} is not a valid number.`);
    }
    return n;
}
let ResellService = class ResellService {
    constructor(prisma, eventsGateway, inventoryService) {
        this.prisma = prisma;
        this.eventsGateway = eventsGateway;
        this.inventoryService = inventoryService;
    }
    assertAllowed(actor) {
        if (actor.role !== 'OWNER' && actor.role !== 'MANAGER') {
            throw new common_1.ForbiddenException('Only the Owner or Manager can change resell items.');
        }
    }
    async setup(menuItemId, data, actor) {
        this.assertAllowed(actor);
        const buyingPrice = amount(data.buyingPrice, 'Buying price');
        const sellingPrice = amount(data.sellingPrice, 'Selling price', 0.01);
        const counts = [
            { type: shared_types_1.LocationType.MAIN_STORE, qty: data.mainQty },
            { type: shared_types_1.LocationType.KITCHEN_STORE, qty: data.kitchenQty },
        ]
            .filter((c) => c.qty !== undefined)
            .map((c) => ({ type: c.type, qty: amount(c.qty, 'Amount in stock') }));
        const ingredientId = await this.prisma.$transaction(async (tx) => {
            const product = await tx.menuItem.findUnique({ where: { id: menuItemId } });
            if (!product)
                throw new common_1.NotFoundException('Menu item not found');
            let stockId = data.ingredientId;
            if (stockId) {
                const stock = await tx.ingredient.findUnique({ where: { id: stockId } });
                if (!stock || !stock.isActive)
                    throw new common_1.NotFoundException('Stock item not found');
                await tx.ingredient.update({ where: { id: stockId }, data: { currentCostPerBaseUnit: buyingPrice } });
            }
            else {
                const pieces = await tx.unit.findUniqueOrThrow({ where: { symbol: 'pcs' } });
                const created = await tx.ingredient.create({
                    data: {
                        name: product.name,
                        sku: `RES-${product.id.replace(/[^a-zA-Z0-9]/g, '').slice(0, 8).toUpperCase()}-${Date.now().toString(36).toUpperCase()}`,
                        category: 'Beverage Retail',
                        baseUnitId: pieces.id,
                        currentCostPerBaseUnit: buyingPrice,
                        reorderThresholdMain: 0,
                        reorderThresholdKitchen: 10,
                    },
                });
                stockId = created.id;
            }
            for (const count of counts) {
                await this.setCount(tx, stockId, count.type, count.qty, buyingPrice, actor);
            }
            await tx.menuItem.update({
                where: { id: menuItemId },
                data: { isDirectSale: true, directIngredientId: stockId, price: sellingPrice },
            });
            return stockId;
        });
        const meta = (await this.inventoryService.getIngredientMetaMap()).get(ingredientId);
        if (meta?.isCountable === false) {
            await this.inventoryService.setIngredientMeta(ingredientId, { isCountable: true }, actor.id);
        }
        this.eventsGateway.broadcastInventoryUpdated();
        return { success: true, ingredientId };
    }
    async setCount(tx, ingredientId, type, qty, unitCost, actor) {
        const store = await tx.inventoryLocation.findUniqueOrThrow({ where: { type } });
        const key = { locationId_ingredientId: { locationId: store.id, ingredientId } };
        const before = Number((await tx.inventoryBalance.findUnique({ where: key }))?.quantity || 0);
        const change = Number((qty - before).toFixed(4));
        if (change === 0)
            return;
        if (change < 0 && actor.role !== 'OWNER') {
            throw new common_1.ForbiddenException('Only the Owner can lower a stock amount. Record spoiled items under Wastage.');
        }
        await tx.inventoryBalance.upsert({
            where: key,
            update: { quantity: qty },
            create: { locationId: store.id, ingredientId, quantity: qty },
        });
        await tx.inventoryTransaction.create({
            data: {
                transactionType: shared_types_1.InventoryTransactionType.ADJUSTMENT,
                sourceLocationId: store.id,
                ingredientId,
                quantity: change,
                unitCost,
                totalCost: Math.abs(change) * unitCost,
                reason: 'Resell item counted',
                userId: actor.id,
            },
        });
    }
    async receive(menuItemId, data, actor) {
        this.assertAllowed(actor);
        if (data.store !== shared_types_1.LocationType.MAIN_STORE && data.store !== shared_types_1.LocationType.KITCHEN_STORE) {
            throw new common_1.BadRequestException('Choose the store that received the delivery.');
        }
        const quantity = amount(data.quantity, 'Quantity', 0.0001);
        const newPrice = data.buyingPrice === undefined ? undefined : amount(data.buyingPrice, 'Buying price');
        await this.prisma.$transaction(async (tx) => {
            const product = await tx.menuItem.findUnique({ where: { id: menuItemId }, include: { directIngredient: true } });
            if (!product?.directIngredient)
                throw new common_1.BadRequestException('Set up this resell item first.');
            const ingredientId = product.directIngredient.id;
            const unitCost = newPrice ?? Number(product.directIngredient.currentCostPerBaseUnit);
            const store = await tx.inventoryLocation.findUniqueOrThrow({ where: { type: data.store } });
            await tx.inventoryBalance.upsert({
                where: { locationId_ingredientId: { locationId: store.id, ingredientId } },
                update: { quantity: { increment: quantity } },
                create: { locationId: store.id, ingredientId, quantity },
            });
            if (newPrice !== undefined) {
                await tx.ingredient.update({ where: { id: ingredientId }, data: { currentCostPerBaseUnit: newPrice } });
            }
            await tx.inventoryTransaction.create({
                data: {
                    transactionType: shared_types_1.InventoryTransactionType.PURCHASE_RECEIPT,
                    destLocationId: store.id,
                    ingredientId,
                    quantity,
                    unitCost,
                    totalCost: quantity * unitCost,
                    reason: 'Resell item delivery',
                    userId: actor.id,
                },
            });
        });
        this.eventsGateway.broadcastInventoryUpdated();
        return { success: true };
    }
};
exports.ResellService = ResellService;
exports.ResellService = ResellService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        events_gateway_1.EventsGateway,
        inventory_service_1.InventoryService])
], ResellService);
//# sourceMappingURL=resell.service.js.map