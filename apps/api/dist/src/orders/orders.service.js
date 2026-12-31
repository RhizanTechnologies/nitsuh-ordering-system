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
exports.OrdersService = exports.BATCH_PREFIX = void 0;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../prisma.service");
const recipe_units_1 = require("../inventory/recipe-units");
const events_gateway_1 = require("../events/events.gateway");
const notifications_service_1 = require("../notifications/notifications.service");
const shared_types_1 = require("@cafe/shared-types");
const client_1 = require("@prisma/client");
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function isUuid(val) {
    return Boolean(val && UUID_REGEX.test(val));
}
const ORDER_INCLUDE = {
    table: true,
    waiter: { select: { id: true, name: true } },
    cashier: { select: { id: true, name: true } },
    items: { include: { menuItem: true } },
    payments: true,
};
const OPEN_STATUSES = [
    shared_types_1.OrderStatus.DRAFT_NOTE,
    shared_types_1.OrderStatus.CONFIRMED,
    shared_types_1.OrderStatus.IN_PREPARATION,
    shared_types_1.OrderStatus.READY,
    shared_types_1.OrderStatus.SERVED,
];
const MAX_STAFF_DISCOUNT_PERCENT = 15;
exports.BATCH_PREFIX = 'BATCH-';
const TX_OPTIONS = { maxWait: 10000, timeout: 20000 };
let OrdersService = class OrdersService {
    constructor(prisma, eventsGateway, notificationsService) {
        this.prisma = prisma;
        this.eventsGateway = eventsGateway;
        this.notificationsService = notificationsService;
        this.recentOrderSubmissions = new Map();
    }
    formatOrderRef(order) {
        const orderNum = order?.orderNumber ? `#${String(order.orderNumber).replace(/^#+/, '')}` : 'Order';
        const tbl = order?.table?.tableNumber
            ? `Table ${order.table.tableNumber}`
            : order?.orderType === 'TAKEAWAY'
                ? 'Takeaway'
                : order?.orderType === 'DELIVERY'
                    ? 'beU Delivery'
                    : 'Dining';
        return { orderNum, tbl };
    }
    async notifyOrderConfirmedRoles(order, excludeUserId) {
        const { orderNum, tbl } = this.formatOrderRef(order);
        const items = Array.isArray(order?.items) ? order.items.filter((i) => i.status !== 'CANCELLED') : [];
        const hasKitchen = items.length === 0 || items.some((i) => i.menuItem?.prepSection !== 'BAR_COFFEE');
        const hasBarista = items.some((i) => i.menuItem?.prepSection === 'BAR_COFFEE');
        if (hasKitchen) {
            await this.notificationsService.notifyRoles({
                type: 'ORDER_CREATED',
                title: 'New Kitchen Order!',
                message: `${orderNum} (${tbl}) is queued for Kitchen preparation.`,
                url: '/kds',
                targetRoles: ['HEAD_CHEF', 'KITCHEN_STAFF'],
                orderNumber: orderNum,
                tableNumber: tbl,
                excludeUserId,
                dedupKey: `CONFIRMED-KDS-${order.id}`,
            });
        }
        if (hasBarista) {
            await this.notificationsService.notifyRoles({
                type: 'ORDER_CREATED',
                title: 'New Barista Order!',
                message: `${orderNum} (${tbl}) is queued for Barista preparation.`,
                url: '/barista',
                targetRoles: ['BARISTA'],
                orderNumber: orderNum,
                tableNumber: tbl,
                excludeUserId,
                dedupKey: `CONFIRMED-BAR-${order.id}`,
            });
        }
        if (order?.orderType !== 'DELIVERY') {
            await this.notificationsService.notifyRoles({
                type: 'ORDER_CREATED',
                title: 'Order Confirmed & Sent to Kitchen',
                message: `${orderNum} (${tbl}) is now queued for preparation.`,
                url: '/waiter#tracker',
                targetRoles: ['WAITER'],
                orderNumber: orderNum,
                tableNumber: tbl,
                excludeUserId,
                dedupKey: `CONFIRMED-WAITER-${order.id}`,
            });
        }
    }
    async buildOrderItems(items) {
        if (!Array.isArray(items) || items.length === 0) {
            throw new common_1.BadRequestException('Add at least one item to the order.');
        }
        for (const item of items) {
            if (!Number.isInteger(item?.quantity) || item.quantity < 1 || item.quantity > 999) {
                throw new common_1.BadRequestException('Each item quantity must be a whole number of 1 or more.');
            }
            const tip = Number(item.tip || 0);
            if (!Number.isFinite(tip) || tip < 0) {
                throw new common_1.BadRequestException('Tips cannot be negative.');
            }
        }
        const menuItems = await this.prisma.menuItem.findMany({
            where: { id: { in: items.map((i) => i.menuItemId) } },
            include: {
                recipe: { include: { ingredients: { include: { ingredient: { include: { baseUnit: true } }, unit: true } } } },
                directIngredient: true,
            },
        });
        const addonIdsOf = (item) => Array.from(new Set([...(item.selectedAddonIds || []), ...(item.selectedAddons || []).map((a) => a?.id)].filter(Boolean)));
        const allAddonIds = Array.from(new Set(items.flatMap(addonIdsOf)));
        const dbAddons = allAddonIds.length
            ? await this.prisma.menuItemAddon.findMany({
                where: { id: { in: allAddonIds } },
                include: { ingredient: { include: { baseUnit: true } }, unit: true },
            })
            : [];
        let subtotal = 0;
        let totalTip = 0;
        const lines = items.map((cartItem) => {
            const mi = menuItems.find((m) => m.id === cartItem.menuItemId);
            if (!mi)
                throw new common_1.NotFoundException('Item not found');
            const selectedAddonsSnapshot = [];
            let addonsPriceTotal = 0;
            let addonsCostTotal = 0;
            for (const addonId of addonIdsOf(cartItem)) {
                const addon = dbAddons.find((a) => a.id === addonId);
                if (!addon)
                    continue;
                const aPrice = Number(addon.price);
                const aQty = Number(addon.quantity || 0);
                const aCost = addon.ingredient ? Number(addon.ingredient.currentCostPerBaseUnit) * aQty : 0;
                addonsPriceTotal += aPrice;
                addonsCostTotal += aCost;
                selectedAddonsSnapshot.push({
                    id: addon.id,
                    name: addon.name,
                    price: aPrice,
                    ingredientId: addon.ingredientId,
                    ingredientName: addon.ingredient?.name,
                    quantity: aQty,
                    unitSymbol: addon.ingredient?.baseUnit?.symbol || addon.unit?.symbol || 'g',
                    costAtSale: Number(aCost.toFixed(4)),
                });
            }
            const unitPrice = Number(mi.price) + addonsPriceTotal;
            const tipPerItem = Number(cartItem.tip || 0);
            const lineSubtotal = unitPrice * cartItem.quantity;
            subtotal += lineSubtotal;
            totalTip += tipPerItem * cartItem.quantity;
            const costPerPortion = (0, recipe_units_1.productCost)(mi) + addonsCostTotal;
            return {
                menuItemId: mi.id,
                quantity: cartItem.quantity,
                unitPrice,
                tip: tipPerItem,
                subtotal: lineSubtotal,
                specialInstructions: cartItem.specialInstructions,
                status: shared_types_1.ItemPrepStatus.PENDING,
                costAtSale: Number(costPerPortion.toFixed(4)),
                selectedAddons: selectedAddonsSnapshot.length > 0 ? selectedAddonsSnapshot : undefined,
            };
        });
        return { lines, menuItems, subtotal, totalTip };
    }
    resolveDiscount(subtotal, data, access) {
        const raw = data.discount != null ? Number(data.discount) : (subtotal * Number(data.discountPercent || 0)) / 100;
        if (!Number.isFinite(raw) || raw < 0 || raw > subtotal + 0.01) {
            throw new common_1.BadRequestException('The discount must be between 0 and the order subtotal.');
        }
        if (raw < 0.005)
            return 0;
        const isManagement = access?.role === 'OWNER' || access?.role === 'MANAGER';
        if (!access?.can('apply_discounts')) {
            throw new common_1.ForbiddenException('Your role is not allowed to give discounts.');
        }
        if (!isManagement && raw > (subtotal * MAX_STAFF_DISCOUNT_PERCENT) / 100 + 0.01) {
            throw new common_1.ForbiddenException(`Discounts above ${MAX_STAFF_DISCOUNT_PERCENT}% need the Owner or Manager.`);
        }
        return Math.min(raw, subtotal);
    }
    computeTotals(subtotal, discount, tip) {
        const taxable = Math.max(0, subtotal - discount);
        return {
            tax: taxable > 0 ? Number(((taxable * 0.15) / 1.15).toFixed(2)) : 0,
            totalAmount: taxable + tip,
        };
    }
    startOfAddisDay() {
        const offsetMs = 3 * 60 * 60 * 1000;
        const now = new Date(Date.now() + offsetMs);
        return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - offsetMs);
    }
    resolveBatchDay(day) {
        const start = typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day) ? new Date(`${day}T00:00:00+03:00`) : null;
        const exists = start && !isNaN(start.getTime()) && new Date(start.getTime() + 3 * 3600_000).toISOString().startsWith(day);
        if (!start || !exists)
            throw new common_1.BadRequestException('Choose the day of this batch order.');
        const today = this.startOfAddisDay();
        if (start > today)
            throw new common_1.BadRequestException('The day of a batch order cannot be in the future.');
        const isToday = start.getTime() === today.getTime();
        return {
            start,
            end: new Date(start.getTime() + 24 * 3600_000),
            at: isToday ? new Date() : new Date(start.getTime() + 12 * 3600_000),
            isToday,
        };
    }
    async lockOrder(tx, orderId) {
        if (!isUuid(orderId))
            throw new common_1.NotFoundException('Order not found');
        await tx.$queryRaw `SELECT "id" FROM "Order" WHERE "id" = ${orderId} FOR UPDATE`;
        const order = await tx.order.findUnique({ where: { id: orderId }, include: { items: true, payments: true } });
        if (!order)
            throw new common_1.NotFoundException('Order not found');
        return order;
    }
    async lockTables(tx) {
        await tx.$executeRaw `SELECT pg_advisory_xact_lock(90421001)`;
    }
    async assertTableIsFree(tx, tableId, exceptOrderId) {
        const table = await tx.diningTable.findUnique({ where: { id: tableId } });
        if (!table)
            throw new common_1.BadRequestException('The selected table was not found.');
        const activeOrder = await tx.order.findFirst({
            where: {
                tableId,
                ...(exceptOrderId ? { id: { not: exceptOrderId } } : {}),
                status: { in: OPEN_STATUSES },
                paymentStatus: { not: shared_types_1.PaymentStatus.PAID },
            },
            select: { orderNumber: true },
        });
        if (activeOrder || table.status === client_1.TableStatus.OCCUPIED) {
            throw new common_1.BadRequestException(`Table "${table.tableNumber}" already has an open bill${activeOrder ? ` (${activeOrder.orderNumber})` : ''}. Add the items to that bill, or settle it first.`);
        }
    }
    async releaseTableIfFree(tx, tableId) {
        if (!tableId)
            return;
        const stillOpen = await tx.order.findFirst({
            where: { tableId, status: { in: OPEN_STATUSES }, paymentStatus: { not: shared_types_1.PaymentStatus.PAID } },
            select: { id: true },
        });
        if (!stillOpen) {
            await tx.diningTable.updateMany({
                where: { id: tableId, status: client_1.TableStatus.OCCUPIED },
                data: { status: client_1.TableStatus.AVAILABLE },
            });
        }
    }
    async resolveTableId(tableId) {
        if (!tableId)
            return null;
        if (isUuid(tableId))
            return tableId;
        const table = await this.prisma.diningTable.findFirst({
            where: { OR: [{ tableNumber: tableId }, { tableNumber: { startsWith: tableId } }] },
        });
        if (!table)
            throw new common_1.BadRequestException('The selected table was not found.');
        return table.id;
    }
    async broadcastTables() {
        try {
            const allTables = await this.prisma.diningTable.findMany({
                orderBy: { tableNumber: 'asc' },
                include: {
                    orders: {
                        where: { status: { in: OPEN_STATUSES }, paymentStatus: { not: shared_types_1.PaymentStatus.PAID } },
                        select: { id: true, orderNumber: true, totalAmount: true, status: true, paymentStatus: true },
                    },
                },
            });
            this.eventsGateway.broadcastTablesUpdated(allTables);
        }
        catch (err) {
            console.error('Failed to broadcast table status update:', err);
        }
    }
    async findOrderForRequest(tx, clientRequestId) {
        if (!clientRequestId)
            return null;
        const log = await tx.auditLog.findFirst({
            where: { entityName: 'ORDER_REQUEST', entityId: clientRequestId },
            orderBy: { createdAt: 'desc' },
        });
        const orderId = log?.newValue?.orderId;
        return orderId ? tx.order.findUnique({ where: { id: orderId }, include: ORDER_INCLUDE }) : null;
    }
    async rememberRequest(tx, clientRequestId, orderId, userId) {
        if (!clientRequestId)
            return;
        await tx.auditLog.create({
            data: {
                userId,
                action: 'ORDER_REQUEST',
                entityName: 'ORDER_REQUEST',
                entityId: clientRequestId,
                newValue: { orderId },
            },
        });
    }
    async deductDirectSaleItems(tx, orderNumber, items, userId) {
        const directItems = items.filter((i) => i.menuItem?.isDirectSale && i.menuItem?.directIngredientId);
        if (directItems.length === 0)
            return;
        const kitchenStore = await tx.inventoryLocation.findUnique({ where: { type: shared_types_1.LocationType.KITCHEN_STORE } });
        if (!kitchenStore)
            return;
        for (const { quantity, menuItem } of directItems) {
            const unitCost = menuItem.directIngredient?.currentCostPerBaseUnit || 0;
            await tx.inventoryBalance.upsert({
                where: {
                    locationId_ingredientId: { locationId: kitchenStore.id, ingredientId: menuItem.directIngredientId },
                },
                update: { quantity: { decrement: quantity } },
                create: { locationId: kitchenStore.id, ingredientId: menuItem.directIngredientId, quantity: -quantity },
            });
            await tx.inventoryTransaction.create({
                data: {
                    transactionType: shared_types_1.InventoryTransactionType.DIRECT_SALE_DEDUCT,
                    sourceLocationId: kitchenStore.id,
                    ingredientId: menuItem.directIngredientId,
                    quantity,
                    unitCost,
                    totalCost: new client_1.Prisma.Decimal(quantity).mul(unitCost),
                    referenceId: orderNumber,
                    reason: `Direct sale: ${menuItem.name} x${quantity}`,
                    userId,
                },
            });
        }
    }
    async returnDirectSaleItems(tx, order, items, userId) {
        for (const { quantity, menuItem } of items) {
            if (!menuItem.isDirectSale || !menuItem.directIngredientId)
                continue;
            const taken = await tx.inventoryTransaction.findFirst({
                where: {
                    referenceId: order.orderNumber,
                    ingredientId: menuItem.directIngredientId,
                    transactionType: shared_types_1.InventoryTransactionType.DIRECT_SALE_DEDUCT,
                    createdAt: { gte: order.createdAt },
                },
            });
            if (!taken?.sourceLocationId)
                continue;
            await tx.inventoryBalance.updateMany({
                where: { locationId: taken.sourceLocationId, ingredientId: menuItem.directIngredientId },
                data: { quantity: { increment: quantity } },
            });
            await tx.inventoryTransaction.create({
                data: {
                    transactionType: shared_types_1.InventoryTransactionType.ADJUSTMENT,
                    sourceLocationId: taken.sourceLocationId,
                    ingredientId: menuItem.directIngredientId,
                    quantity,
                    unitCost: taken.unitCost,
                    totalCost: new client_1.Prisma.Decimal(quantity).mul(taken.unitCost),
                    referenceId: order.orderNumber,
                    reason: `Returned to stock, not sold: ${menuItem.name} x${quantity}`,
                    userId,
                },
            });
        }
    }
    async logFired(userId, orderId) {
        const firedAt = new Date().toISOString();
        await this.prisma.auditLog
            .create({
            data: {
                userId,
                action: 'FIRED',
                entityName: 'ORDER_TIMING',
                entityId: orderId,
                reason: 'Order fired to kitchen',
                newValue: { firedAt },
            },
        })
            .catch(() => { });
        return firedAt;
    }
    cleanOldSubmissions() {
        const now = Date.now();
        if (this.recentOrderSubmissions.size > 50) {
            for (const [k, v] of this.recentOrderSubmissions.entries()) {
                if (now - v.timestamp > 15000) {
                    this.recentOrderSubmissions.delete(k);
                }
            }
        }
    }
    async createWaiterDraftNote(data) {
        if ((data.orderType || shared_types_1.OrderType.DINE_IN) === shared_types_1.OrderType.DINE_IN && !data.tableId) {
            throw new common_1.BadRequestException('A dining table is required for Dine-In orders.');
        }
        const itemsKey = (Array.isArray(data.items) ? data.items : [])
            .map((i) => `${i.menuItemId}:${i.quantity}:${i.specialInstructions || ''}:${[...(i.selectedAddonIds || [])].sort().join(',')}`)
            .sort()
            .join('|');
        const key = data.clientRequestId
            ? `request_${data.clientRequestId}`
            : `draft_${data.waiterId || 'any'}_${data.tableId || 'takeaway'}_${data.orderType || 'DINE_IN'}_${itemsKey}`;
        return this.runOnce(key, () => this.executeCreateWaiterDraftNote(data));
    }
    runOnce(key, run) {
        this.cleanOldSubmissions();
        const existing = this.recentOrderSubmissions.get(key);
        if (existing && Date.now() - existing.timestamp < 4000)
            return existing.promise;
        const promise = run();
        this.recentOrderSubmissions.set(key, { timestamp: Date.now(), promise });
        promise.catch(() => this.recentOrderSubmissions.delete(key));
        return promise;
    }
    async executeCreateWaiterDraftNote(data) {
        const orderType = data.orderType || shared_types_1.OrderType.DINE_IN;
        const tableId = orderType === shared_types_1.OrderType.DINE_IN ? await this.resolveTableId(data.tableId) : null;
        let waiter = isUuid(data.waiterId)
            ? await this.prisma.user.findUnique({ where: { id: data.waiterId } })
            : null;
        if (!waiter) {
            waiter = await this.prisma.user.findFirst({ where: { role: 'WAITER', isActive: true } });
        }
        const cashierId = data.cashierId ||
            (await this.prisma.user.findFirst({ where: { role: 'CASHIER', isActive: true } }))?.id ||
            waiter?.id ||
            (await this.prisma.user.findFirst({ where: { isActive: true } }))?.id;
        const waiterId = waiter?.id || null;
        const { lines, subtotal, totalTip } = await this.buildOrderItems(data.items);
        const discount = this.resolveDiscount(subtotal, data, data.access);
        const { tax, totalAmount } = this.computeTotals(subtotal, discount, totalTip);
        const signatureOf = (items) => items.map((i) => `${i.menuItemId}:${i.quantity}:${i.specialInstructions || ''}`).sort().join('|');
        const incomingSignature = signatureOf(lines);
        const { order, isRepeat } = await this.prisma.$transaction(async (tx) => {
            await this.lockTables(tx);
            if (data.clientRequestId) {
                const existing = await this.findOrderForRequest(tx, data.clientRequestId);
                if (existing)
                    return { order: existing, isRepeat: true };
            }
            else {
                const recentDrafts = await tx.order.findMany({
                    where: {
                        status: shared_types_1.OrderStatus.DRAFT_NOTE,
                        orderType,
                        tableId,
                        waiterId,
                        createdAt: { gte: new Date(Date.now() - 20000) },
                    },
                    include: ORDER_INCLUDE,
                    orderBy: { createdAt: 'desc' },
                    take: 5,
                });
                const same = recentDrafts.find((d) => signatureOf(d.items) === incomingSignature && Math.abs(Number(d.totalAmount) - totalAmount) < 0.01);
                if (same)
                    return { order: same, isRepeat: true };
            }
            if (tableId)
                await this.assertTableIsFree(tx, tableId);
            const todayOrders = await tx.order.findMany({
                where: { createdAt: { gte: this.startOfAddisDay() }, orderNumber: { not: { startsWith: exports.BATCH_PREFIX } } },
                select: { orderNumber: true },
            });
            let maxDailySeq = 0;
            for (const o of todayOrders) {
                const parsed = parseInt(String(o.orderNumber || '').replace(/^[^\d]+/, '').trim(), 10);
                if (!isNaN(parsed) && parsed < 10000 && parsed > maxDailySeq)
                    maxDailySeq = parsed;
            }
            const created = await tx.order.create({
                data: {
                    orderNumber: `#${maxDailySeq + 1}`,
                    orderType,
                    tableId,
                    customerName: data.customerName || 'Guest',
                    waiterId,
                    cashierId,
                    status: shared_types_1.OrderStatus.DRAFT_NOTE,
                    subtotal,
                    tip: totalTip,
                    tax,
                    discount,
                    totalAmount,
                    paymentStatus: shared_types_1.PaymentStatus.UNPAID,
                    notes: data.notes || null,
                    items: { create: lines },
                },
                include: ORDER_INCLUDE,
            });
            if (tableId) {
                await tx.diningTable.update({ where: { id: tableId }, data: { status: client_1.TableStatus.OCCUPIED } });
            }
            await this.rememberRequest(tx, data.clientRequestId, created.id, cashierId);
            return { order: created, isRepeat: false };
        }, TX_OPTIONS);
        if (isRepeat)
            return order;
        if (tableId)
            await this.broadcastTables();
        if (data.enteredAtPos) {
            if (data.enteredAtPos === 'draft')
                this.eventsGateway.broadcastWaiterNote(order, true);
            return order;
        }
        this.eventsGateway.broadcastWaiterNote(order);
        const { orderNum, tbl } = this.formatOrderRef(order);
        await this.notificationsService.notifyRoles({
            type: 'WAITER_NOTE',
            title: 'New Waiter Slip Submitted',
            message: `${orderNum} (${tbl}) received from Waiter. Ready for cashier review.`,
            url: '/pos',
            targetRoles: ['CASHIER', 'MANAGER'],
            orderNumber: orderNum,
            tableNumber: tbl,
            dedupKey: `WAITER_NOTE-${order.id}`,
        });
        return order;
    }
    async replaceDraftContents(orderId, data, access) {
        const { lines, subtotal, totalTip } = await this.buildOrderItems(data.items);
        const requestedTableId = data.tableId ? await this.resolveTableId(data.tableId) : null;
        const updated = await this.prisma.$transaction(async (tx) => {
            await this.lockTables(tx);
            const existing = await this.lockOrder(tx, orderId);
            if (existing.status !== shared_types_1.OrderStatus.DRAFT_NOTE) {
                throw new common_1.BadRequestException('This order has already been sent to the kitchen. You can add new items, but cannot edit the items already sent.');
            }
            const orderType = (data.orderType || existing.orderType);
            const tableId = orderType === shared_types_1.OrderType.DINE_IN ? requestedTableId || existing.tableId : null;
            if (orderType === shared_types_1.OrderType.DINE_IN && !tableId) {
                throw new common_1.BadRequestException('A dining table is required for Dine-In orders.');
            }
            const keepsDiscount = data.discount == null && data.discountPercent == null;
            const discount = keepsDiscount
                ? Math.min(Number(existing.discount || 0), subtotal)
                : this.resolveDiscount(subtotal, data, access);
            if (tableId && tableId !== existing.tableId) {
                await this.assertTableIsFree(tx, tableId, orderId);
                await tx.diningTable.update({ where: { id: tableId }, data: { status: client_1.TableStatus.OCCUPIED } });
            }
            await tx.orderItem.deleteMany({ where: { orderId } });
            const saved = await tx.order.update({
                where: { id: orderId },
                data: {
                    orderType: orderType,
                    tableId,
                    customerName: data.customerName ||
                        (orderType === shared_types_1.OrderType.TAKEAWAY ? 'Takeaway Customer' : existing.customerName || 'Guest'),
                    subtotal,
                    tip: totalTip,
                    discount,
                    ...this.computeTotals(subtotal, discount, totalTip),
                    ...(data.notes !== undefined ? { notes: data.notes || null } : {}),
                    items: { create: lines },
                },
                include: ORDER_INCLUDE,
            });
            if (existing.tableId && existing.tableId !== tableId) {
                await this.releaseTableIfFree(tx, existing.tableId);
            }
            return saved;
        }, TX_OPTIONS);
        await this.broadcastTables();
        return updated;
    }
    async updateWaiterDraftNote(orderId, data) {
        const { tableId, customerName, notes, items } = data;
        const updated = await this.replaceDraftContents(orderId, { tableId, customerName, notes, items });
        this.eventsGateway.broadcastWaiterNote(updated);
        this.eventsGateway.broadcastOrderUpdated(updated);
        return updated;
    }
    async confirmOrder(orderId, cashierId) {
        const { order, alreadySent } = await this.prisma.$transaction(async (tx) => {
            const existing = await this.lockOrder(tx, orderId);
            if (existing.status === shared_types_1.OrderStatus.CANCELLED || existing.status === shared_types_1.OrderStatus.COMPLETED) {
                throw new common_1.BadRequestException(existing.status === shared_types_1.OrderStatus.CANCELLED
                    ? 'This order was cancelled and cannot be sent to the kitchen.'
                    : 'This order is already completed.');
            }
            if (existing.status !== shared_types_1.OrderStatus.DRAFT_NOTE) {
                const current = await tx.order.findUnique({ where: { id: orderId }, include: ORDER_INCLUDE });
                return { order: current, alreadySent: true };
            }
            if (existing.items.length === 0) {
                throw new common_1.BadRequestException('Add at least one item to the order.');
            }
            const confirmed = await tx.order.update({
                where: { id: orderId },
                data: { cashierId, status: shared_types_1.OrderStatus.CONFIRMED },
                include: { ...ORDER_INCLUDE, items: { include: { menuItem: { include: { directIngredient: true } } } } },
            });
            await this.deductDirectSaleItems(tx, confirmed.orderNumber, confirmed.items, cashierId);
            if (confirmed.tableId) {
                await tx.diningTable.update({ where: { id: confirmed.tableId }, data: { status: client_1.TableStatus.OCCUPIED } });
            }
            return { order: confirmed, alreadySent: false };
        }, TX_OPTIONS);
        if (alreadySent)
            return order;
        if (order.tableId)
            await this.broadcastTables();
        const orderWithFired = { ...order, firedAt: await this.logFired(cashierId, order.id) };
        this.eventsGateway.broadcastOrderConfirmed(orderWithFired);
        this.eventsGateway.broadcastOrderUpdated(orderWithFired);
        await this.notifyOrderConfirmedRoles(orderWithFired, cashierId);
        return orderWithFired;
    }
    async updateAndConfirmDraftNote(orderId, data, access) {
        const updated = await this.replaceDraftContents(orderId, data, access);
        if (data.confirm === false) {
            this.eventsGateway.broadcastWaiterNote(updated, true);
            this.eventsGateway.broadcastOrderUpdated(updated);
            return updated;
        }
        return this.confirmOrder(orderId, data.cashierId);
    }
    async createPosOrder(data, access) {
        const draft = await this.createWaiterDraftNote({
            tableId: data.tableId,
            customerName: data.customerName,
            waiterId: data.waiterId || data.cashierId,
            cashierId: data.cashierId,
            enteredAtPos: data.confirm === false ? 'draft' : 'fire',
            orderType: data.orderType,
            discount: data.discount,
            discountPercent: data.discountPercent,
            clientRequestId: data.clientRequestId,
            items: data.items,
            access,
        });
        return data.confirm === false ? draft : this.confirmOrder(draft.id, data.cashierId);
    }
    async getNonCountableIds() {
        const metaLogs = await this.prisma.auditLog.findMany({
            where: { entityName: 'INGREDIENT_META' },
            orderBy: { createdAt: 'asc' },
        });
        const ids = new Set();
        for (const m of metaLogs) {
            const val = m.newValue || {};
            if (val.isCountable === false)
                ids.add(m.entityId);
            else
                ids.delete(m.entityId);
        }
        return ids;
    }
    async createBatchOrder(data) {
        if (typeof data.countRevenue !== 'boolean') {
            throw new common_1.BadRequestException('Choose whether this batch order counts as sales.');
        }
        const day = this.resolveBatchDay(data.day);
        const items = (Array.isArray(data.items) ? data.items : []).map(({ menuItemId, quantity }) => ({ menuItemId, quantity }));
        const { lines, menuItems, subtotal } = await this.buildOrderItems(items);
        const total = data.countRevenue ? subtotal : 0;
        const nonCountableIds = await this.getNonCountableIds();
        const kitchen = await this.prisma.inventoryLocation.findUnique({ where: { type: shared_types_1.LocationType.KITCHEN_STORE } });
        if (!kitchen)
            throw new common_1.BadRequestException('Kitchen store not found.');
        const { order, usedIds, isRepeat } = await this.prisma.$transaction(async (tx) => {
            await this.lockTables(tx);
            const existing = await this.findOrderForRequest(tx, data.clientRequestId);
            if (existing)
                return { order: existing, usedIds: [], isRepeat: true };
            const sameDay = await tx.order.findMany({
                where: { createdAt: { gte: day.start, lt: day.end }, orderNumber: { startsWith: exports.BATCH_PREFIX } },
                select: { orderNumber: true },
            });
            const last = Math.max(0, ...sameDay.map((o) => Number(o.orderNumber.slice(exports.BATCH_PREFIX.length)) || 0));
            const orderNumber = `${exports.BATCH_PREFIX}${last + 1}`;
            const label = day.isToday ? orderNumber : `${orderNumber} (${data.day})`;
            const created = await tx.order.create({
                data: {
                    orderNumber,
                    createdAt: day.at,
                    orderType: shared_types_1.OrderType.TAKEAWAY,
                    customerName: data.countRevenue ? 'Batch order' : 'Owner (not paid)',
                    cashierId: data.userId,
                    status: shared_types_1.OrderStatus.COMPLETED,
                    paymentStatus: shared_types_1.PaymentStatus.PAID,
                    subtotal: total,
                    ...this.computeTotals(total, 0, 0),
                    items: {
                        create: lines.map((line) => ({
                            ...line,
                            ...(data.countRevenue ? {} : { unitPrice: 0, subtotal: 0 }),
                            status: shared_types_1.ItemPrepStatus.SERVED,
                        })),
                    },
                    ...(total > 0 ? { payments: { create: { amount: total, paymentMethod: shared_types_1.PaymentMethod.CASH, createdAt: day.at } } } : {}),
                },
                include: ORDER_INCLUDE,
            });
            const uses = created.items.flatMap((line) => (0, recipe_units_1.recipeStockUse)(menuItems.find((m) => m.id === line.menuItemId), line.quantity)
                .filter((use) => use.isResell || !nonCountableIds.has(use.ingredientId))
                .map((use) => ({ ...use, reason: `Batch order ${label}: ${line.menuItem.name} x${line.quantity}` })));
            await tx.inventoryTransaction.createMany({
                data: uses.map((use) => ({
                    transactionType: use.isResell
                        ? shared_types_1.InventoryTransactionType.DIRECT_SALE_DEDUCT
                        : shared_types_1.InventoryTransactionType.PRODUCTION_CONSUMPTION,
                    sourceLocationId: kitchen.id,
                    ingredientId: use.ingredientId,
                    quantity: use.quantity,
                    unitCost: use.unitCost,
                    totalCost: new client_1.Prisma.Decimal(use.quantity).mul(use.unitCost),
                    referenceId: orderNumber,
                    reason: use.reason,
                    userId: data.userId,
                })),
            });
            const totals = new Map();
            for (const use of uses) {
                totals.set(use.ingredientId, (totals.get(use.ingredientId) || new client_1.Prisma.Decimal(0)).plus(use.quantity));
            }
            const byId = Array.from(totals).sort(([a], [b]) => a.localeCompare(b));
            for (const [ingredientId, quantity] of byId) {
                await tx.inventoryBalance.upsert({
                    where: { locationId_ingredientId: { locationId: kitchen.id, ingredientId } },
                    update: { quantity: { decrement: quantity } },
                    create: { locationId: kitchen.id, ingredientId, quantity: quantity.negated() },
                });
            }
            await tx.auditLog.createMany({
                data: created.items.map((line) => ({
                    userId: data.userId,
                    action: 'DEDUCTED',
                    entityName: 'ORDER_ITEM_DEDUCTED',
                    entityId: line.id,
                    reason: `Stock deducted for order ${orderNumber}`,
                    newValue: { orderId: created.id, orderNumber },
                })),
            });
            await this.rememberRequest(tx, data.clientRequestId, created.id, data.userId);
            return { order: created, usedIds: byId.map(([id]) => id), isRepeat: false };
        }, TX_OPTIONS);
        if (!isRepeat && usedIds.length > 0) {
            this.eventsGateway.broadcastInventoryUpdated();
            await this.alertLowKitchenStock(kitchen.id, usedIds);
        }
        return order;
    }
    async deductKitchenInventoryForOrder(order, status, resolvedUserId, onlyItemIds) {
        const kitchenStore = await this.prisma.inventoryLocation.findUnique({
            where: { type: shared_types_1.LocationType.KITCHEN_STORE },
        });
        if (!kitchenStore || !order?.items?.length)
            return;
        const alreadyDeductedLogs = await this.prisma.auditLog.findMany({
            where: {
                entityName: 'ORDER_ITEM_DEDUCTED',
                entityId: { in: order.items.map((i) => i.id) },
            },
            select: { entityId: true },
        }).catch(() => []);
        const deductedItemIds = new Set(alreadyDeductedLogs.map((l) => l.entityId));
        const allIngredients = await this.prisma.ingredient.findMany({
            where: { isActive: true },
            include: { baseUnit: true },
            orderBy: { createdAt: 'asc' },
        });
        const ingByName = (matchStr) => allIngredients.find((i) => i.name.toLowerCase().includes(matchStr.toLowerCase()) ||
            (i.sku && i.sku.toLowerCase().includes(matchStr.toLowerCase())));
        const nonCountableIds = await this.getNonCountableIds();
        let deductedAny = false;
        const touchedIngredientIds = new Set();
        await this.prisma.$transaction(async (tx) => {
            for (const itm of order.items) {
                if (onlyItemIds && !onlyItemIds.includes(itm.id)) {
                    continue;
                }
                if (itm.status === shared_types_1.ItemPrepStatus.CANCELLED || deductedItemIds.has(itm.id)) {
                    continue;
                }
                const portionQty = Number(itm.quantity || 1);
                const itemDeductions = [];
                const isResell = !!itm.menuItem?.isDirectSale;
                if (!isResell && itm.menuItem?.recipe && itm.menuItem.recipe.ingredients?.length > 0) {
                    const yieldPortions = Math.max(1, Number(itm.menuItem.recipe.yieldPortions || 1));
                    for (const ri of itm.menuItem.recipe.ingredients) {
                        const recipeUnitMult = Number(ri.unit?.baseMultiplier || 1);
                        const ingBaseMult = Math.max(0.000001, Number(ri.ingredient?.baseUnit?.baseMultiplier || 1));
                        const baseQtyPerYield = Number(ri.quantity || 0) * (recipeUnitMult / ingBaseMult);
                        const qtyToDeduct = Number(((baseQtyPerYield / yieldPortions) * portionQty).toFixed(4));
                        if (qtyToDeduct > 0) {
                            itemDeductions.push({
                                ingredientId: ri.ingredientId,
                                quantity: qtyToDeduct,
                                unitCost: ri.ingredient.currentCostPerBaseUnit,
                                name: ri.ingredient.name,
                            });
                        }
                    }
                }
                else if (isResell && itm.menuItem.directIngredientId) {
                    const alreadyDeductedDirect = await tx.inventoryTransaction.findFirst({
                        where: {
                            referenceId: order.orderNumber,
                            ingredientId: itm.menuItem.directIngredientId,
                            transactionType: shared_types_1.InventoryTransactionType.DIRECT_SALE_DEDUCT,
                            createdAt: { gte: order.createdAt },
                        },
                        select: { id: true },
                    });
                    if (!alreadyDeductedDirect) {
                        const directIng = allIngredients.find((i) => i.id === itm.menuItem.directIngredientId);
                        if (directIng) {
                            itemDeductions.push({
                                ingredientId: directIng.id,
                                quantity: portionQty,
                                unitCost: directIng.currentCostPerBaseUnit,
                                name: directIng.name,
                            });
                        }
                    }
                }
                else if (itm.menuItem && !isResell) {
                    const nameLower = (itm.menuItem.name || '').toLowerCase();
                    const catLower = (itm.menuItem.category?.name || '').toLowerCase();
                    if (nameLower.includes('burger') || catLower.includes('burger')) {
                        const bun = ingByName('bun') || ingByName('brioche');
                        if (bun)
                            itemDeductions.push({ ingredientId: bun.id, quantity: 1 * portionQty, unitCost: bun.currentCostPerBaseUnit, name: bun.name });
                        if (nameLower.includes('chicken')) {
                            const chicken = ingByName('chicken');
                            if (chicken)
                                itemDeductions.push({ ingredientId: chicken.id, quantity: 150 * portionQty, unitCost: chicken.currentCostPerBaseUnit, name: chicken.name });
                        }
                        else if (!nameLower.includes('fasting') && !nameLower.includes('vegi')) {
                            const beef = ingByName('ground beef') || ingByName('beef');
                            if (beef)
                                itemDeductions.push({ ingredientId: beef.id, quantity: 150 * portionQty, unitCost: beef.currentCostPerBaseUnit, name: beef.name });
                        }
                        if (nameLower.includes('cheese')) {
                            const cheese = ingByName('mozzarella') || ingByName('cheese');
                            if (cheese)
                                itemDeductions.push({ ingredientId: cheese.id, quantity: 30 * portionQty, unitCost: cheese.currentCostPerBaseUnit, name: cheese.name });
                        }
                    }
                    else if (nameLower.includes('pizza') || catLower.includes('pizza')) {
                        const flour = ingByName('flour');
                        if (flour)
                            itemDeductions.push({ ingredientId: flour.id, quantity: 200 * portionQty, unitCost: flour.currentCostPerBaseUnit, name: flour.name });
                        const cheese = ingByName('mozzarella') || ingByName('cheese');
                        if (cheese)
                            itemDeductions.push({ ingredientId: cheese.id, quantity: 100 * portionQty, unitCost: cheese.currentCostPerBaseUnit, name: cheese.name });
                        const tomato = ingByName('tomato');
                        if (tomato)
                            itemDeductions.push({ ingredientId: tomato.id, quantity: 60 * portionQty, unitCost: tomato.currentCostPerBaseUnit, name: tomato.name });
                        if (nameLower.includes('chicken')) {
                            const chicken = ingByName('chicken');
                            if (chicken)
                                itemDeductions.push({ ingredientId: chicken.id, quantity: 100 * portionQty, unitCost: chicken.currentCostPerBaseUnit, name: chicken.name });
                        }
                        else if (nameLower.includes('meet') || nameLower.includes('beef') || nameLower.includes('meat')) {
                            const beef = ingByName('ground beef') || ingByName('beef');
                            if (beef)
                                itemDeductions.push({ ingredientId: beef.id, quantity: 100 * portionQty, unitCost: beef.currentCostPerBaseUnit, name: beef.name });
                        }
                    }
                    else if (nameLower.includes('pasta') || catLower.includes('pasta')) {
                        const pasta = ingByName('pasta');
                        if (pasta)
                            itemDeductions.push({ ingredientId: pasta.id, quantity: 120 * portionQty, unitCost: pasta.currentCostPerBaseUnit, name: pasta.name });
                        const tomato = ingByName('tomato');
                        if (tomato)
                            itemDeductions.push({ ingredientId: tomato.id, quantity: 50 * portionQty, unitCost: tomato.currentCostPerBaseUnit, name: tomato.name });
                        if (nameLower.includes('chicken')) {
                            const chicken = ingByName('chicken');
                            if (chicken)
                                itemDeductions.push({ ingredientId: chicken.id, quantity: 100 * portionQty, unitCost: chicken.currentCostPerBaseUnit, name: chicken.name });
                        }
                        else if (nameLower.includes('meat') || nameLower.includes('bolognese')) {
                            const beef = ingByName('ground beef') || ingByName('beef');
                            if (beef)
                                itemDeductions.push({ ingredientId: beef.id, quantity: 80 * portionQty, unitCost: beef.currentCostPerBaseUnit, name: beef.name });
                        }
                    }
                    else if (nameLower.includes('chicken') || catLower.includes('chicken')) {
                        const chicken = ingByName('chicken');
                        if (chicken)
                            itemDeductions.push({ ingredientId: chicken.id, quantity: 180 * portionQty, unitCost: chicken.currentCostPerBaseUnit, name: chicken.name });
                        const oil = ingByName('oil');
                        if (oil)
                            itemDeductions.push({ ingredientId: oil.id, quantity: 25 * portionQty, unitCost: oil.currentCostPerBaseUnit, name: oil.name });
                    }
                    else if (nameLower.includes('coffee') ||
                        nameLower.includes('americano') ||
                        nameLower.includes('espresso') ||
                        nameLower.includes('latte') ||
                        nameLower.includes('cappuccino') ||
                        nameLower.includes('macchiato') ||
                        catLower.includes('coffee') ||
                        catLower.includes('hot drink')) {
                        const coffee = ingByName('coffee') || ingByName('arabica');
                        if (coffee)
                            itemDeductions.push({ ingredientId: coffee.id, quantity: 18 * portionQty, unitCost: coffee.currentCostPerBaseUnit, name: coffee.name });
                        if (nameLower.includes('latte') || nameLower.includes('cappuccino') || nameLower.includes('macchiato')) {
                            const milk = ingByName('milk');
                            if (milk)
                                itemDeductions.push({ ingredientId: milk.id, quantity: 180 * portionQty, unitCost: milk.currentCostPerBaseUnit, name: milk.name });
                        }
                    }
                    else if (nameLower.includes('tea') || catLower.includes('tea')) {
                        const tea = ingByName('tea');
                        if (tea)
                            itemDeductions.push({ ingredientId: tea.id, quantity: 5 * portionQty, unitCost: tea.currentCostPerBaseUnit, name: tea.name });
                    }
                    else if (nameLower.includes('coke') || nameLower.includes('coca') || nameLower.includes('soft drink')) {
                        const coke = ingByName('coca') || ingByName('coke');
                        if (coke)
                            itemDeductions.push({ ingredientId: coke.id, quantity: 1 * portionQty, unitCost: coke.currentCostPerBaseUnit, name: coke.name });
                    }
                    else if (nameLower.includes('water') || nameLower.includes('ውሃ')) {
                        const water = ingByName('water') || ingByName('yes');
                        if (water)
                            itemDeductions.push({ ingredientId: water.id, quantity: 1 * portionQty, unitCost: water.currentCostPerBaseUnit, name: water.name });
                    }
                }
                const decrementKitchenBalance = async (ingredientId, qty) => {
                    touchedIngredientIds.add(ingredientId);
                    const existingBal = await tx.inventoryBalance.findUnique({
                        where: {
                            locationId_ingredientId: {
                                locationId: kitchenStore.id,
                                ingredientId,
                            },
                        },
                    });
                    if (existingBal) {
                        await tx.inventoryBalance.update({
                            where: { id: existingBal.id },
                            data: { quantity: { decrement: qty } },
                        });
                    }
                    else {
                        await tx.inventoryBalance.create({
                            data: {
                                locationId: kitchenStore.id,
                                ingredientId,
                                quantity: -qty,
                            },
                        });
                    }
                };
                for (const d of itemDeductions) {
                    if (nonCountableIds.has(d.ingredientId))
                        continue;
                    await decrementKitchenBalance(d.ingredientId, d.quantity);
                    await tx.inventoryTransaction.create({
                        data: {
                            transactionType: shared_types_1.InventoryTransactionType.PRODUCTION_CONSUMPTION,
                            sourceLocationId: kitchenStore.id,
                            ingredientId: d.ingredientId,
                            quantity: d.quantity,
                            unitCost: d.unitCost,
                            totalCost: new client_1.Prisma.Decimal(d.quantity).mul(d.unitCost),
                            referenceId: order.orderNumber,
                            reason: `Plate Served for Order ${order.orderNumber}: ${itm.menuItem.name} x${portionQty}`,
                            userId: resolvedUserId,
                        },
                    });
                    deductedAny = true;
                }
                const itmAddons = itm.selectedAddons || [];
                if (Array.isArray(itmAddons) && itmAddons.length > 0) {
                    for (const addon of itmAddons) {
                        if (addon.ingredientId && Number(addon.quantity) > 0) {
                            const totalAddonGrams = Number(addon.quantity) * portionQty;
                            const addonIng = allIngredients.find((i) => i.id === addon.ingredientId);
                            const unitCost = addonIng ? addonIng.currentCostPerBaseUnit : new client_1.Prisma.Decimal(0);
                            await decrementKitchenBalance(addon.ingredientId, totalAddonGrams);
                            await tx.inventoryTransaction.create({
                                data: {
                                    transactionType: shared_types_1.InventoryTransactionType.PRODUCTION_CONSUMPTION,
                                    sourceLocationId: kitchenStore.id,
                                    ingredientId: addon.ingredientId,
                                    quantity: totalAddonGrams,
                                    unitCost,
                                    totalCost: new client_1.Prisma.Decimal(totalAddonGrams).mul(unitCost),
                                    referenceId: order.orderNumber,
                                    reason: `Add-on Plate Served for Order ${order.orderNumber}: ${addon.name} for ${itm.menuItem.name} x${portionQty}`,
                                    userId: resolvedUserId,
                                },
                            });
                            deductedAny = true;
                        }
                    }
                }
                const targetItemStatus = status === shared_types_1.OrderStatus.SERVED || status === shared_types_1.OrderStatus.COMPLETED
                    ? shared_types_1.ItemPrepStatus.SERVED
                    : shared_types_1.ItemPrepStatus.READY;
                await tx.orderItem.update({
                    where: { id: itm.id },
                    data: { status: targetItemStatus },
                });
                await tx.auditLog.create({
                    data: {
                        userId: resolvedUserId,
                        action: 'DEDUCTED',
                        entityName: 'ORDER_ITEM_DEDUCTED',
                        entityId: itm.id,
                        reason: `Stock deducted for order ${order.orderNumber}`,
                        newValue: { orderId: order.id, orderNumber: order.orderNumber },
                    },
                });
            }
        });
        if (deductedAny) {
            this.eventsGateway.broadcastInventoryUpdated();
            if (touchedIngredientIds.size > 0) {
                await this.alertLowKitchenStock(kitchenStore.id, Array.from(touchedIngredientIds));
            }
        }
    }
    async alertLowKitchenStock(kitchenStoreId, ingredientIds) {
        const balances = await this.prisma.inventoryBalance.findMany({
            where: { locationId: kitchenStoreId, ingredientId: { in: ingredientIds } },
            include: { ingredient: { include: { baseUnit: true } }, location: true },
        });
        for (const bal of balances) {
            const threshold = Number(bal.ingredient.reorderThresholdKitchen);
            const currentQty = Number(bal.quantity);
            if (threshold > 0 && currentQty <= threshold) {
                this.eventsGateway.broadcastStockAlert({
                    ingredientId: bal.ingredientId,
                    itemName: bal.ingredient.name,
                    currentStock: currentQty,
                    minThreshold: threshold,
                    unit: bal.ingredient.baseUnit?.symbol || '',
                    locationName: bal.location.name,
                });
            }
        }
    }
    assertStatusChangeAllowed(order, next, access) {
        if (access) {
            const isDraft = order.status === shared_types_1.OrderStatus.DRAFT_NOTE;
            const allowed = next === shared_types_1.OrderStatus.CANCELLED
                ? access.hasPage('pos') && (isDraft || access.can('cancel_orders'))
                : next === shared_types_1.OrderStatus.SERVED
                    ? access.hasPage('pos', 'kds', 'barista', 'waiter')
                    : next === shared_types_1.OrderStatus.COMPLETED
                        ? access.hasPage('pos')
                        : access.hasPage('kds', 'barista');
            if (!allowed) {
                throw new common_1.ForbiddenException(next === shared_types_1.OrderStatus.CANCELLED
                    ? 'Your role is not allowed to cancel orders. Please ask the Owner or Manager.'
                    : 'Your role is not allowed to change this order.');
            }
        }
        if (order.status === next)
            return;
        if (next === shared_types_1.OrderStatus.DRAFT_NOTE) {
            throw new common_1.BadRequestException('An order cannot be turned back into a draft.');
        }
        if (order.status === shared_types_1.OrderStatus.CANCELLED) {
            throw new common_1.BadRequestException('This order was cancelled and cannot be changed.');
        }
        if (order.status === shared_types_1.OrderStatus.DRAFT_NOTE && next !== shared_types_1.OrderStatus.CANCELLED) {
            throw new common_1.BadRequestException('Send this order to the kitchen first.');
        }
        if (order.status === shared_types_1.OrderStatus.COMPLETED && next !== shared_types_1.OrderStatus.READY) {
            throw new common_1.BadRequestException('This order is already completed and cannot be changed.');
        }
        if (next === shared_types_1.OrderStatus.COMPLETED && order.paymentStatus !== shared_types_1.PaymentStatus.PAID) {
            throw new common_1.BadRequestException('Settle the bill before completing this order.');
        }
        const hasMoney = order.paymentStatus === shared_types_1.PaymentStatus.PAID || order.paymentStatus === shared_types_1.PaymentStatus.PARTIALLY_PAID;
        if (next === shared_types_1.OrderStatus.CANCELLED && hasMoney && order.orderType !== shared_types_1.OrderType.DELIVERY) {
            throw new common_1.BadRequestException('This order has already been paid, so it cannot be cancelled.');
        }
    }
    async updateOrderStatus(orderId, status, actorUserId, access, reason) {
        if (!Object.values(shared_types_1.OrderStatus).includes(status)) {
            throw new common_1.BadRequestException('Unknown order status.');
        }
        let validUser = null;
        if (actorUserId) {
            validUser = await this.prisma.user.findUnique({ where: { id: actorUserId } });
        }
        if (!validUser) {
            validUser = await this.prisma.user.findFirst({
                where: {
                    role: { in: ['HEAD_CHEF', 'KITCHEN_STAFF', 'MANAGER', 'OWNER'] },
                    isActive: true,
                },
            });
        }
        const resolvedUserId = validUser ? validUser.id : (actorUserId || '');
        const order = await this.prisma.order.findUnique({
            where: { id: orderId },
            include: {
                items: {
                    include: {
                        menuItem: {
                            include: {
                                category: true,
                                recipe: {
                                    include: {
                                        ingredients: {
                                            include: {
                                                ingredient: { include: { baseUnit: true } },
                                                unit: true,
                                            },
                                        },
                                    },
                                },
                            },
                        },
                    },
                },
            },
        });
        if (!order)
            throw new common_1.NotFoundException('Order not found');
        this.assertStatusChangeAllowed(order, status, access);
        if (status === shared_types_1.OrderStatus.READY ||
            status === shared_types_1.OrderStatus.SERVED ||
            status === shared_types_1.OrderStatus.COMPLETED) {
            await this.deductKitchenInventoryForOrder(order, status, resolvedUserId);
        }
        if (status === shared_types_1.OrderStatus.SERVED) {
            await this.prisma.orderItem.updateMany({
                where: { orderId: order.id, status: { not: shared_types_1.ItemPrepStatus.CANCELLED } },
                data: { status: shared_types_1.ItemPrepStatus.SERVED },
            });
        }
        if (status === shared_types_1.OrderStatus.CANCELLED && (order.status === shared_types_1.OrderStatus.IN_PREPARATION || order.status === shared_types_1.OrderStatus.READY)) {
            const kitchenStore = await this.prisma.inventoryLocation.findUnique({
                where: { type: shared_types_1.LocationType.KITCHEN_STORE },
            });
            if (kitchenStore) {
                await this.prisma.$transaction(async (tx) => {
                    for (const itm of order.items) {
                        if (itm.menuItem.recipe && !itm.menuItem.isDirectSale) {
                            for (const ri of itm.menuItem.recipe.ingredients) {
                                const totalGramsNeeded = Number(ri.quantity) * itm.quantity;
                                const unitCost = ri.ingredient.currentCostPerBaseUnit;
                                await tx.inventoryTransaction.create({
                                    data: {
                                        transactionType: shared_types_1.InventoryTransactionType.WASTAGE,
                                        sourceLocationId: kitchenStore.id,
                                        ingredientId: ri.ingredientId,
                                        quantity: totalGramsNeeded,
                                        unitCost,
                                        totalCost: new client_1.Prisma.Decimal(totalGramsNeeded).mul(unitCost),
                                        referenceId: order.orderNumber,
                                        reason: `Cancelled In-Prep Order Wastage: ${order.orderNumber} - ${itm.menuItem.name} x${itm.quantity}`,
                                        userId: resolvedUserId,
                                    },
                                });
                            }
                        }
                    }
                });
            }
        }
        const updated = await this.prisma.$transaction(async (tx) => {
            const current = await this.lockOrder(tx, orderId);
            this.assertStatusChangeAllowed(current, status, access);
            const finalStatus = status === shared_types_1.OrderStatus.SERVED && current.paymentStatus === shared_types_1.PaymentStatus.PAID ? shared_types_1.OrderStatus.COMPLETED : status;
            if (status === shared_types_1.OrderStatus.READY && ['SERVED', 'COMPLETED'].includes(current.status)) {
                await tx.orderItem.updateMany({
                    where: { orderId, status: shared_types_1.ItemPrepStatus.SERVED },
                    data: { status: shared_types_1.ItemPrepStatus.READY },
                });
            }
            const saved = await tx.order.update({
                where: { id: orderId },
                data: {
                    status: finalStatus,
                    ...(status === shared_types_1.OrderStatus.CANCELLED
                        ? {
                            cancellationReason: reason?.trim() || null,
                            ...(current.paymentStatus === shared_types_1.PaymentStatus.PAID ? { paymentStatus: shared_types_1.PaymentStatus.REFUNDED } : {}),
                        }
                        : {}),
                },
                include: ORDER_INCLUDE,
            });
            if (finalStatus === shared_types_1.OrderStatus.CANCELLED && ['CONFIRMED', 'IN_PREPARATION', 'READY'].includes(current.status)) {
                const notCancelled = saved.items.filter((i) => i.status !== shared_types_1.ItemPrepStatus.CANCELLED);
                await this.returnDirectSaleItems(tx, saved, notCancelled, resolvedUserId);
            }
            if (finalStatus === shared_types_1.OrderStatus.CANCELLED || finalStatus === shared_types_1.OrderStatus.COMPLETED) {
                await this.releaseTableIfFree(tx, saved.tableId);
            }
            return saved;
        }, TX_OPTIONS);
        if (status === shared_types_1.OrderStatus.READY) {
            await this.prisma.auditLog.create({
                data: {
                    userId: validUser?.id || updated.waiterId,
                    action: 'READY',
                    entityName: 'ORDER_TIMING',
                    entityId: updated.id,
                    reason: 'Order marked ready',
                    newValue: { readyAt: new Date().toISOString() },
                },
            }).catch(() => { });
        }
        if (updated.tableId && (updated.status === shared_types_1.OrderStatus.CANCELLED || updated.status === shared_types_1.OrderStatus.COMPLETED)) {
            await this.broadcastTables();
        }
        this.eventsGateway.broadcastOrderStatus(updated);
        const { orderNum, tbl } = this.formatOrderRef(updated);
        if (status === shared_types_1.OrderStatus.IN_PREPARATION) {
            await this.notificationsService.notifyRoles({
                type: 'STATUS_UPDATE',
                title: 'Order Now Preparing',
                message: `${orderNum} (${tbl}) is now being prepared.`,
                url: '/waiter#tracker',
                targetRoles: ['WAITER'],
                orderNumber: orderNum,
                tableNumber: tbl,
                excludeUserId: resolvedUserId,
                dedupKey: `PREP-${updated.id}`,
            });
        }
        else if (status === shared_types_1.OrderStatus.READY) {
            await this.notificationsService.notifyRoles({
                type: 'ORDER_READY',
                title: 'Order Ready for Pickup!',
                message: `${orderNum} (${tbl}) is marked READY.`,
                url: '/waiter#tracker',
                targetRoles: ['WAITER', 'CASHIER', 'MANAGER', 'OWNER'],
                orderNumber: orderNum,
                tableNumber: tbl,
                excludeUserId: resolvedUserId,
                dedupKey: `READY-${updated.id}`,
            });
        }
        else if (status === shared_types_1.OrderStatus.SERVED) {
            await this.notificationsService.notifyRoles({
                type: 'STATUS_UPDATE',
                title: 'Order Served',
                message: `${orderNum} (${tbl}) has been served to the customer.`,
                url: '/pos',
                targetRoles: ['CASHIER', 'MANAGER'],
                orderNumber: orderNum,
                tableNumber: tbl,
                excludeUserId: resolvedUserId,
                dedupKey: `SERVED-${updated.id}`,
            });
        }
        else if (status === shared_types_1.OrderStatus.CANCELLED) {
            const items = Array.isArray(updated.items) ? updated.items : [];
            const hasKitchen = items.length === 0 || items.some((i) => i.menuItem?.prepSection !== 'BAR_COFFEE');
            const hasBarista = items.some((i) => i.menuItem?.prepSection === 'BAR_COFFEE');
            const targetRoles = [
                'WAITER',
                'CASHIER',
                'MANAGER',
                'OWNER',
                ...(hasKitchen ? ['HEAD_CHEF', 'KITCHEN_STAFF'] : []),
                ...(hasBarista ? ['BARISTA'] : []),
            ];
            await this.notificationsService.notifyRoles({
                type: 'STATUS_UPDATE',
                title: 'Order Cancelled',
                message: `${orderNum} (${tbl}) was cancelled.`,
                url: '/pos',
                targetRoles,
                orderNumber: orderNum,
                tableNumber: tbl,
                excludeUserId: resolvedUserId,
                dedupKey: `CANCELLED-${updated.id}`,
            });
        }
        return updated;
    }
    async updateStationOrderStatus(orderId, station, itemStatus, actorUserId) {
        const order = await this.prisma.order.findUnique({
            where: { id: orderId },
            include: {
                items: {
                    include: {
                        menuItem: {
                            include: {
                                category: true,
                                recipe: {
                                    include: {
                                        ingredients: {
                                            include: {
                                                ingredient: { include: { baseUnit: true } },
                                                unit: true,
                                            },
                                        },
                                    },
                                },
                            },
                        },
                    },
                },
            },
        });
        if (!order)
            throw new common_1.NotFoundException('Order not found');
        if (!['PENDING', 'PREPARING', 'READY', 'SERVED'].includes(itemStatus)) {
            throw new common_1.BadRequestException('Unknown item status.');
        }
        if (order.status === shared_types_1.OrderStatus.DRAFT_NOTE || order.status === shared_types_1.OrderStatus.CANCELLED || order.status === shared_types_1.OrderStatus.COMPLETED) {
            throw new common_1.BadRequestException('This order is not in the kitchen any more. Please refresh.');
        }
        const isBaristaItem = (prepSection) => prepSection === 'BAR_COFFEE';
        const targetItemIds = order.items
            .filter((itm) => itm.status !== shared_types_1.ItemPrepStatus.CANCELLED &&
            (station === 'BARISTA' ? isBaristaItem(itm.menuItem?.prepSection) : !isBaristaItem(itm.menuItem?.prepSection)))
            .map((itm) => itm.id);
        if (targetItemIds.length > 0 &&
            (itemStatus === shared_types_1.ItemPrepStatus.READY || itemStatus === shared_types_1.ItemPrepStatus.SERVED)) {
            let resolvedUserId = actorUserId;
            if (resolvedUserId) {
                const validUser = await this.prisma.user.findUnique({
                    where: { id: resolvedUserId },
                    select: { id: true },
                });
                if (!validUser)
                    resolvedUserId = undefined;
            }
            if (!resolvedUserId) {
                resolvedUserId = order.cashierId || order.waiterId || undefined;
            }
            if (resolvedUserId) {
                await this.deductKitchenInventoryForOrder(order, itemStatus === shared_types_1.ItemPrepStatus.SERVED ? shared_types_1.OrderStatus.SERVED : shared_types_1.OrderStatus.READY, resolvedUserId, targetItemIds);
            }
        }
        if (targetItemIds.length > 0) {
            await this.prisma.orderItem.updateMany({
                where: { id: { in: targetItemIds } },
                data: { status: itemStatus },
            });
        }
        const refreshedItems = await this.prisma.orderItem.findMany({
            where: { orderId, status: { not: shared_types_1.ItemPrepStatus.CANCELLED } },
        });
        let nextOrderStatus = order.status;
        if (refreshedItems.length > 0) {
            const allServed = refreshedItems.every((i) => i.status === shared_types_1.ItemPrepStatus.SERVED);
            const allReadyOrServed = refreshedItems.every((i) => i.status === shared_types_1.ItemPrepStatus.READY || i.status === shared_types_1.ItemPrepStatus.SERVED);
            const anyPreparingOrReady = refreshedItems.some((i) => i.status === shared_types_1.ItemPrepStatus.PREPARING || i.status === shared_types_1.ItemPrepStatus.READY);
            if (allServed) {
                nextOrderStatus = shared_types_1.OrderStatus.SERVED;
            }
            else if (allReadyOrServed) {
                nextOrderStatus = shared_types_1.OrderStatus.READY;
            }
            else if (anyPreparingOrReady && order.status === shared_types_1.OrderStatus.CONFIRMED) {
                nextOrderStatus = shared_types_1.OrderStatus.IN_PREPARATION;
            }
            else if (itemStatus === shared_types_1.ItemPrepStatus.PENDING &&
                !anyPreparingOrReady &&
                order.status === shared_types_1.OrderStatus.IN_PREPARATION) {
                nextOrderStatus = shared_types_1.OrderStatus.CONFIRMED;
            }
        }
        if (nextOrderStatus !== order.status) {
            return this.updateOrderStatus(orderId, nextOrderStatus, actorUserId);
        }
        const updated = await this.prisma.order.findUnique({
            where: { id: orderId },
            include: {
                table: true,
                waiter: { select: { id: true, name: true } },
                cashier: { select: { id: true, name: true } },
                items: { include: { menuItem: true } },
            },
        });
        if (updated) {
            this.eventsGateway.broadcastOrderUpdated(updated);
            if (itemStatus === shared_types_1.ItemPrepStatus.READY) {
                const { orderNum, tbl } = this.formatOrderRef(updated);
                const isBar = station === 'BARISTA';
                await this.notificationsService.notifyRoles({
                    type: 'ORDER_READY',
                    title: isBar ? 'Barista Ready for Pickup!' : 'Kitchen Ready for Pickup!',
                    message: isBar
                        ? `Drink items on ${orderNum} (${tbl}) are READY.`
                        : `Food items on ${orderNum} (${tbl}) are READY.`,
                    url: '/waiter#tracker',
                    targetRoles: ['WAITER'],
                    orderNumber: orderNum,
                    tableNumber: tbl,
                    excludeUserId: actorUserId,
                    dedupKey: `STATION-READY-${station}-${updated.id}`,
                });
            }
        }
        return updated;
    }
    async recordPayment(orderId, data) {
        const amount = Number(data.amount);
        if (!Number.isFinite(amount) || amount < 0) {
            throw new common_1.BadRequestException('Enter a valid payment amount.');
        }
        if (!Object.values(shared_types_1.PaymentMethod).includes(data.paymentMethod)) {
            throw new common_1.BadRequestException('Choose a valid payment method.');
        }
        const { payment, order } = await this.prisma.$transaction(async (tx) => {
            const current = await this.lockOrder(tx, orderId);
            if (current.paymentStatus === shared_types_1.PaymentStatus.PAID || current.paymentStatus === shared_types_1.PaymentStatus.REFUNDED) {
                throw new common_1.BadRequestException(`Order ${current.orderNumber} is already paid. No second payment was recorded.`);
            }
            if (current.status === shared_types_1.OrderStatus.CANCELLED) {
                throw new common_1.BadRequestException('This order was cancelled and cannot be paid.');
            }
            if (current.status === shared_types_1.OrderStatus.DRAFT_NOTE) {
                throw new common_1.BadRequestException('Send this order to the kitchen before taking payment.');
            }
            const alreadyPaid = current.payments.reduce((sum, p) => sum + Number(p.amount), 0);
            const due = Number(current.totalAmount) - alreadyPaid;
            if (amount === 0 && due > 0.005) {
                throw new common_1.BadRequestException('Enter a valid payment amount.');
            }
            const created = await tx.payment.create({
                data: {
                    orderId,
                    amount,
                    paymentMethod: data.paymentMethod,
                    transactionRef: data.transactionRef,
                },
            });
            const isFullyPaid = amount >= due - 0.005;
            const saved = await tx.order.update({
                where: { id: orderId },
                data: {
                    paymentStatus: isFullyPaid ? shared_types_1.PaymentStatus.PAID : shared_types_1.PaymentStatus.PARTIALLY_PAID,
                    ...(isFullyPaid && current.status === shared_types_1.OrderStatus.SERVED ? { status: shared_types_1.OrderStatus.COMPLETED } : {}),
                },
                include: ORDER_INCLUDE,
            });
            if (isFullyPaid)
                await this.releaseTableIfFree(tx, saved.tableId);
            return { payment: created, order: saved };
        }, TX_OPTIONS);
        if (order.tableId)
            await this.broadcastTables();
        this.eventsGateway.broadcastOrderUpdated(order);
        return { payment, order };
    }
    async appendItemsToOrder(orderId, data) {
        const itemsKey = (Array.isArray(data.items) ? data.items : [])
            .map((i) => `${i.menuItemId}:${i.quantity}:${i.specialInstructions || ''}:${[...(i.selectedAddonIds || [])].sort().join(',')}`)
            .sort()
            .join('|');
        const key = data.clientRequestId ? `request_${data.clientRequestId}` : `append_${orderId}_${itemsKey}`;
        return this.runOnce(key, () => this.executeAppendItemsToOrder(orderId, data));
    }
    async executeAppendItemsToOrder(orderId, data) {
        const { lines, menuItems, subtotal: addedSubtotal, totalTip: addedTip } = await this.buildOrderItems(data.items);
        const { order, isRepeat } = await this.prisma.$transaction(async (tx) => {
            const current = await this.lockOrder(tx, orderId);
            const existing = await this.findOrderForRequest(tx, data.clientRequestId);
            if (existing)
                return { order: existing, isRepeat: true };
            if (current.paymentStatus === shared_types_1.PaymentStatus.PAID || current.paymentStatus === shared_types_1.PaymentStatus.REFUNDED) {
                throw new common_1.BadRequestException('This bill is already paid. Please start a new order.');
            }
            if (current.status === shared_types_1.OrderStatus.CANCELLED || current.status === shared_types_1.OrderStatus.COMPLETED) {
                throw new common_1.BadRequestException('This order is closed. Please start a new order.');
            }
            const isDraft = current.status === shared_types_1.OrderStatus.DRAFT_NOTE;
            const subtotal = Number(current.subtotal) + addedSubtotal;
            const tip = Number(current.tip || 0) + addedTip;
            const saved = await tx.order.update({
                where: { id: orderId },
                data: {
                    subtotal,
                    tip,
                    ...this.computeTotals(subtotal, Number(current.discount || 0), tip),
                    status: isDraft ? shared_types_1.OrderStatus.DRAFT_NOTE : shared_types_1.OrderStatus.CONFIRMED,
                    ...(data.notes ? { notes: current.notes ? `${current.notes} | ${data.notes}` : data.notes } : {}),
                    items: { create: lines },
                },
                include: ORDER_INCLUDE,
            });
            if (!isDraft) {
                const added = lines.map((l) => ({
                    quantity: l.quantity,
                    menuItem: menuItems.find((m) => m.id === l.menuItemId),
                }));
                await this.deductDirectSaleItems(tx, saved.orderNumber, added, data.cashierId);
            }
            if (saved.tableId) {
                await tx.diningTable.update({ where: { id: saved.tableId }, data: { status: client_1.TableStatus.OCCUPIED } });
            }
            await this.rememberRequest(tx, data.clientRequestId, orderId, data.cashierId);
            return { order: saved, isRepeat: false };
        }, TX_OPTIONS);
        if (isRepeat)
            return order;
        if (order.tableId)
            await this.broadcastTables();
        let resultOrder = order;
        if (order.status === shared_types_1.OrderStatus.DRAFT_NOTE) {
            this.eventsGateway.broadcastWaiterNote(order, data.fromPos);
        }
        else {
            resultOrder = { ...order, firedAt: await this.logFired(data.cashierId, order.id) };
            this.eventsGateway.broadcastOrderConfirmed(resultOrder);
            await this.notifyOrderConfirmedRoles(resultOrder, data.cashierId);
        }
        this.eventsGateway.broadcastOrderUpdated(resultOrder);
        return resultOrder;
    }
    async getOrders(params) {
        const orders = await this.prisma.order.findMany({
            where: {
                ...(params?.includeBatch ? {} : { orderNumber: { not: { startsWith: exports.BATCH_PREFIX } } }),
                ...(params?.statuses ? { status: { in: params.statuses } } : {}),
                ...(params?.tableId ? { tableId: params.tableId } : {}),
                ...(params?.waiterId ? { waiterId: params.waiterId } : {}),
            },
            include: {
                table: true,
                waiter: { select: { id: true, name: true } },
                cashier: { select: { id: true, name: true } },
                items: { include: { menuItem: true } },
                payments: true,
            },
            orderBy: { createdAt: 'desc' },
            take: params?.limit || 100,
        });
        if (orders.length === 0)
            return [];
        const timingLogs = await this.prisma.auditLog.findMany({
            where: {
                entityName: 'ORDER_TIMING',
                action: 'FIRED',
                entityId: { in: orders.map((o) => o.id) },
            },
            orderBy: { createdAt: 'desc' },
        }).catch(() => []);
        const firedMap = new Map();
        for (const log of timingLogs) {
            if (!firedMap.has(log.entityId)) {
                const val = log.newValue?.firedAt || log.createdAt.toISOString();
                firedMap.set(log.entityId, val);
            }
        }
        return orders.map((o) => ({
            ...o,
            firedAt: firedMap.get(o.id) || o.createdAt,
        }));
    }
    async getWaiterDraftSlips() {
        return this.prisma.order.findMany({
            where: { status: shared_types_1.OrderStatus.DRAFT_NOTE },
            include: {
                table: true,
                waiter: { select: { id: true, name: true, avatarUrl: true } },
                items: { include: { menuItem: true } },
            },
            orderBy: { createdAt: 'asc' },
        });
    }
    async createBeuOrder(dto) {
        if (!dto.items || dto.items.length === 0) {
            throw new common_1.BadRequestException('At least one item is required for beU order');
        }
        if (dto.items.some((i) => !Number.isInteger(i.quantity) || i.quantity < 1 || i.quantity > 999)) {
            throw new common_1.BadRequestException('Each item quantity must be a whole number of 1 or more.');
        }
        const menuItems = await this.prisma.menuItem.findMany({
            where: { id: { in: dto.items.map((i) => i.menuItemId) } },
            include: {
                recipe: { include: { ingredients: { include: { ingredient: { include: { baseUnit: true } }, unit: true } } } },
                directIngredient: true,
            },
        });
        const menuMap = new Map(menuItems.map((m) => [m.id, m]));
        let totalAmount = 0;
        const itemsData = dto.items.map((i) => {
            const m = menuMap.get(i.menuItemId);
            if (!m)
                throw new common_1.NotFoundException(`Menu item ${i.menuItemId} not found`);
            const unitPrice = Number(m.price);
            const qty = Number(i.quantity || 1);
            const lineTotal = unitPrice * qty;
            totalAmount += lineTotal;
            return {
                menuItemId: m.id,
                quantity: qty,
                unitPrice,
                costAtSale: Number((0, recipe_units_1.productCost)(m).toFixed(4)),
                subtotal: lineTotal,
                specialInstructions: i.notes || undefined,
                status: shared_types_1.ItemPrepStatus.PENDING,
            };
        });
        let actor = dto.userId
            ? await this.prisma.user.findUnique({ where: { id: dto.userId } })
            : null;
        if (!actor) {
            actor = await this.prisma.user.findFirst({ where: { isActive: true } });
        }
        if (!actor) {
            throw new common_1.BadRequestException('No active staff user found to record order');
        }
        const { discountPercent } = await this.getBeuSettings();
        const subtotal = Number(totalAmount.toFixed(2));
        const discount = Number(((subtotal * discountPercent) / 100).toFixed(2));
        const netTotal = Number((subtotal - discount).toFixed(2));
        const orderNumber = `BEU-${Date.now().toString().slice(-5)}`;
        const beuTag = `[beU Delivery${dto.externalRef ? ` Ref:${dto.externalRef}` : ''}]`;
        const order = await this.prisma.order.create({
            data: {
                orderNumber,
                orderType: shared_types_1.OrderType.DELIVERY,
                status: shared_types_1.OrderStatus.CONFIRMED,
                paymentStatus: shared_types_1.PaymentStatus.PAID,
                waiter: { connect: { id: actor.id } },
                cashier: { connect: { id: actor.id } },
                customerName: dto.customerName || 'beU Delivery',
                notes: `${beuTag} ${dto.notes || ''}`.trim(),
                subtotal,
                discount,
                totalAmount: netTotal,
                items: { create: itemsData },
            },
            include: {
                waiter: { select: { id: true, name: true } },
                items: { include: { menuItem: true } },
            },
        });
        const orderWithFired = { ...order, firedAt: order.createdAt };
        try {
            this.eventsGateway.broadcastOrderConfirmed(orderWithFired);
        }
        catch { }
        const { orderNum, tbl } = this.formatOrderRef(orderWithFired);
        await this.notificationsService.notifyRoles({
            type: 'BEU_ORDER',
            title: 'New beU Delivery Order',
            message: `${orderNum} (${order.customerName || 'beU Delivery'}) • ${Number(order.totalAmount || 0).toFixed(2)} ETB`,
            url: '/dashboard',
            targetRoles: ['OWNER', 'MANAGER'],
            orderNumber: orderNum,
            tableNumber: tbl,
            excludeUserId: actor.id,
            dedupKey: `BEU-${order.id}`,
        });
        await this.notifyOrderConfirmedRoles(orderWithFired, actor.id);
        return orderWithFired;
    }
    async recordCookingStageWaste(orderId, dto) {
        const qty = Number(dto.quantity || 1);
        if (!Number.isInteger(qty) || qty < 1) {
            throw new common_1.BadRequestException('Enter a whole number of 1 or more.');
        }
        const reasonText = (dto.reason || 'Overcooked / Removed').trim();
        const order = await this.prisma.order.findUnique({
            where: { id: orderId },
            include: {
                items: {
                    include: {
                        menuItem: {
                            include: {
                                recipe: {
                                    include: {
                                        ingredients: {
                                            include: {
                                                ingredient: { include: { baseUnit: true } },
                                                unit: true,
                                            },
                                        },
                                    },
                                },
                            },
                        },
                    },
                },
            },
        });
        if (!order)
            throw new common_1.NotFoundException('Order not found');
        const targetItem = order.items.find((i) => i.id === dto.orderItemId);
        if (!targetItem)
            throw new common_1.NotFoundException('Order item not found');
        if (!['CONFIRMED', 'IN_PREPARATION', 'READY'].includes(order.status) || targetItem.status === shared_types_1.ItemPrepStatus.CANCELLED) {
            throw new common_1.BadRequestException('This dish is not being cooked any more. Please refresh.');
        }
        if (qty > targetItem.quantity) {
            throw new common_1.BadRequestException(`Only ${targetItem.quantity} of this dish is on the order.`);
        }
        const isPaidByGuest = order.paymentStatus === shared_types_1.PaymentStatus.PAID && order.orderType !== shared_types_1.OrderType.DELIVERY;
        const removeFromCooking = dto.removeFromCooking !== false && !isPaidByGuest;
        let resolvedUserId = dto.userId;
        if (resolvedUserId) {
            const u = await this.prisma.user.findUnique({ where: { id: resolvedUserId }, select: { id: true } });
            if (!u)
                resolvedUserId = undefined;
        }
        if (!resolvedUserId) {
            resolvedUserId = order.cashierId || order.waiterId || undefined;
        }
        if (!resolvedUserId) {
            const fallback = await this.prisma.user.findFirst({ where: { isActive: true }, select: { id: true } });
            resolvedUserId = fallback?.id;
        }
        if (!resolvedUserId)
            throw new common_1.BadRequestException('No active user found');
        const kitchenStore = await this.prisma.inventoryLocation.findUnique({
            where: { type: shared_types_1.LocationType.KITCHEN_STORE },
        });
        const metaLogs = await this.prisma.auditLog.findMany({
            where: { entityName: 'INGREDIENT_META' },
            orderBy: { createdAt: 'asc' },
        });
        const nonCountableIds = new Set();
        for (const m of metaLogs) {
            const val = m.newValue || {};
            if (val.isCountable === false)
                nonCountableIds.add(m.entityId);
            else
                nonCountableIds.delete(m.entityId);
        }
        const deductions = [];
        if (!targetItem.menuItem?.isDirectSale && targetItem.menuItem?.recipe && targetItem.menuItem.recipe.ingredients.length > 0) {
            const yieldPortions = Math.max(1, Number(targetItem.menuItem.recipe.yieldPortions || 1));
            for (const ri of targetItem.menuItem.recipe.ingredients) {
                if (nonCountableIds.has(ri.ingredientId))
                    continue;
                const recipeUnitMult = Number(ri.unit?.baseMultiplier || 1);
                const ingBaseMult = Math.max(0.000001, Number(ri.ingredient?.baseUnit?.baseMultiplier || 1));
                const baseQtyPerYield = Number(ri.quantity || 0) * (recipeUnitMult / ingBaseMult);
                const qtyToDeduct = Number(((baseQtyPerYield / yieldPortions) * qty).toFixed(4));
                if (qtyToDeduct > 0) {
                    deductions.push({
                        ingredientId: ri.ingredientId,
                        quantity: qtyToDeduct,
                        unitCost: ri.ingredient.currentCostPerBaseUnit,
                    });
                }
            }
        }
        else if (targetItem.menuItem?.isDirectSale &&
            targetItem.menuItem?.directIngredientId &&
            !nonCountableIds.has(targetItem.menuItem.directIngredientId)) {
            const ing = await this.prisma.ingredient.findUnique({
                where: { id: targetItem.menuItem.directIngredientId },
            });
            if (ing) {
                deductions.push({
                    ingredientId: ing.id,
                    quantity: qty,
                    unitCost: ing.currentCostPerBaseUnit,
                });
            }
        }
        let orderCancelled = false;
        await this.prisma.$transaction(async (tx) => {
            if (removeFromCooking) {
                await this.returnDirectSaleItems(tx, order, [{ quantity: qty, menuItem: targetItem.menuItem }], resolvedUserId);
            }
            if (kitchenStore && deductions.length > 0) {
                for (const d of deductions) {
                    const existingBal = await tx.inventoryBalance.findUnique({
                        where: {
                            locationId_ingredientId: {
                                locationId: kitchenStore.id,
                                ingredientId: d.ingredientId,
                            },
                        },
                    });
                    if (existingBal) {
                        await tx.inventoryBalance.update({
                            where: { id: existingBal.id },
                            data: { quantity: { decrement: d.quantity } },
                        });
                    }
                    else {
                        await tx.inventoryBalance.create({
                            data: {
                                locationId: kitchenStore.id,
                                ingredientId: d.ingredientId,
                                quantity: -d.quantity,
                            },
                        });
                    }
                    await tx.inventoryTransaction.create({
                        data: {
                            transactionType: shared_types_1.InventoryTransactionType.WASTAGE,
                            sourceLocationId: kitchenStore.id,
                            ingredientId: d.ingredientId,
                            quantity: d.quantity,
                            unitCost: d.unitCost,
                            totalCost: new client_1.Prisma.Decimal(d.quantity).mul(d.unitCost),
                            referenceId: order.orderNumber,
                            reason: `Cooking ${reasonText}: ${targetItem.menuItem?.name || 'Dish'} x${qty} (${order.orderNumber})`,
                            userId: resolvedUserId,
                        },
                    });
                }
            }
            if (removeFromCooking) {
                if (qty >= targetItem.quantity) {
                    await tx.orderItem.update({
                        where: { id: targetItem.id },
                        data: { status: shared_types_1.ItemPrepStatus.CANCELLED },
                    });
                }
                else {
                    const remainingQty = targetItem.quantity - qty;
                    const unitPrice = Number(targetItem.unitPrice || 0);
                    await tx.orderItem.update({
                        where: { id: targetItem.id },
                        data: {
                            quantity: remainingQty,
                            subtotal: new client_1.Prisma.Decimal(unitPrice * remainingQty),
                        },
                    });
                }
                const activeItems = await tx.orderItem.findMany({
                    where: { orderId: order.id, status: { not: shared_types_1.ItemPrepStatus.CANCELLED } },
                });
                const newSubtotal = activeItems.reduce((sum, i) => sum + Number(i.subtotal || 0), 0);
                const newTip = activeItems.reduce((sum, i) => sum + Number(i.tip || 0) * i.quantity, 0);
                const newTotals = this.computeTotals(newSubtotal, Number(order.discount || 0), newTip);
                if (activeItems.length === 0) {
                    orderCancelled = true;
                    await tx.order.update({
                        where: { id: order.id },
                        data: {
                            status: shared_types_1.OrderStatus.CANCELLED,
                            cancellationReason: `Kitchen ${reasonText}`,
                            subtotal: new client_1.Prisma.Decimal(0),
                            totalAmount: new client_1.Prisma.Decimal(0),
                        },
                    });
                }
                else {
                    await tx.order.update({
                        where: { id: order.id },
                        data: {
                            subtotal: newSubtotal,
                            tip: newTip,
                            ...newTotals,
                        },
                    });
                }
            }
        });
        if (orderCancelled && order.tableId) {
            await this.releaseTableIfFree(this.prisma, order.tableId);
            await this.broadcastTables();
        }
        const updatedOrder = await this.prisma.order.findUnique({
            where: { id: order.id },
            include: {
                table: true,
                waiter: { select: { id: true, name: true } },
                cashier: { select: { id: true, name: true } },
                items: { include: { menuItem: true } },
            },
        });
        if (updatedOrder) {
            this.eventsGateway.broadcastOrderUpdated(updatedOrder);
        }
        if (deductions.length > 0) {
            this.eventsGateway.broadcastInventoryUpdated();
        }
        const { orderNum, tbl } = this.formatOrderRef(order);
        await this.notificationsService.notifyRoles({
            type: 'COOKING_WASTE',
            title: 'Dish Removed from Cooking (Wastage)',
            message: `${qty}x ${targetItem.menuItem?.name || 'Dish'} removed from ${orderNum} (${reasonText}) — ${deductions.length} ingredient(s) reduced.`,
            url: '/inventory#wastage',
            targetRoles: ['OWNER', 'MANAGER', 'CASHIER', 'WAITER'],
            orderNumber: orderNum,
            tableNumber: tbl,
            excludeUserId: resolvedUserId,
            dedupKey: `COOK-WASTE-${order.id}-${targetItem.id}-${Date.now()}`,
        });
        return {
            dishName: targetItem.menuItem?.name || 'Dish',
            quantity: qty,
            deductedCount: deductions.length,
            orderCancelled,
            keptOnPaidOrder: isPaidByGuest,
        };
    }
    async getBeuSettings() {
        const existing = await this.prisma.auditLog.findFirst({
            where: { entityName: 'SYSTEM_CONFIG', entityId: 'BEU_DISCOUNT' },
            orderBy: { createdAt: 'desc' },
        }).catch(() => null);
        const val = existing?.newValue || {};
        const pct = Number(val.discountPercent);
        return {
            discountPercent: Number.isFinite(pct) && pct >= 0 && pct <= 100 ? pct : 14,
        };
    }
    async updateBeuSettings(discountPercent, userId) {
        const pct = Number(discountPercent);
        if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
            throw new common_1.BadRequestException('Discount percent must be between 0 and 100');
        }
        const actor = (userId ? await this.prisma.user.findUnique({ where: { id: userId }, select: { id: true } }) : null) ||
            (await this.prisma.user.findFirst({ where: { isActive: true }, select: { id: true } }));
        if (!actor)
            throw new common_1.BadRequestException('No active user found');
        await this.prisma.auditLog.create({
            data: {
                userId: actor.id,
                action: 'UPDATE_BEU_DISCOUNT',
                entityName: 'SYSTEM_CONFIG',
                entityId: 'BEU_DISCOUNT',
                reason: `beU delivery commission/discount updated to ${pct}%`,
                newValue: { discountPercent: pct },
            },
        });
        return { discountPercent: pct };
    }
    async getBeuOrders(timeframe) {
        let startDate;
        if (timeframe) {
            const now = new Date();
            startDate = new Date(now);
            if (timeframe === 'day') {
                startDate.setHours(0, 0, 0, 0);
            }
            else if (timeframe === 'week') {
                startDate.setDate(now.getDate() - 6);
                startDate.setHours(0, 0, 0, 0);
            }
            else if (timeframe === 'month') {
                startDate.setDate(now.getDate() - 29);
                startDate.setHours(0, 0, 0, 0);
            }
            else if (timeframe === 'year') {
                startDate.setFullYear(now.getFullYear() - 1);
                startDate.setHours(0, 0, 0, 0);
            }
        }
        return this.prisma.order.findMany({
            where: {
                ...(startDate ? { createdAt: { gte: startDate } } : {}),
                OR: [
                    { orderType: shared_types_1.OrderType.DELIVERY },
                    { orderNumber: { startsWith: 'BEU-' } },
                    { notes: { contains: '[beU Delivery' } },
                ],
            },
            include: {
                waiter: { select: { id: true, name: true } },
                items: { include: { menuItem: true } },
            },
            orderBy: { createdAt: 'desc' },
            take: 250,
        });
    }
};
exports.OrdersService = OrdersService;
exports.OrdersService = OrdersService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        events_gateway_1.EventsGateway,
        notifications_service_1.NotificationsService])
], OrdersService);
//# sourceMappingURL=orders.service.js.map