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
exports.OrdersService = void 0;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../prisma.service");
const events_gateway_1 = require("../events/events.gateway");
const shared_types_1 = require("@cafe/shared-types");
const client_1 = require("@prisma/client");
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function isUuid(val) {
    return Boolean(val && UUID_REGEX.test(val));
}
let OrdersService = class OrdersService {
    constructor(prisma, eventsGateway) {
        this.prisma = prisma;
        this.eventsGateway = eventsGateway;
        this.recentOrderSubmissions = new Map();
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
        if (data.orderType === shared_types_1.OrderType.DINE_IN && !data.tableId) {
            throw new common_1.BadRequestException('A dining table is required for Dine-In orders.');
        }
        const itemsKey = (data.items || [])
            .map((i) => `${i.menuItemId}:${i.quantity}:${i.specialInstructions || ''}:${(i.selectedAddonIds || []).sort().join(',')}`)
            .sort()
            .join('|');
        const idempotencyKey = `draft_${data.waiterId || 'any'}_${data.tableId || 'takeaway'}_${data.orderType || 'DINE_IN'}_${itemsKey}`;
        this.cleanOldSubmissions();
        const existingSubmission = this.recentOrderSubmissions.get(idempotencyKey);
        if (existingSubmission && (Date.now() - existingSubmission.timestamp < 4000)) {
            return existingSubmission.promise;
        }
        const task = this.executeCreateWaiterDraftNote(data);
        this.recentOrderSubmissions.set(idempotencyKey, { timestamp: Date.now(), promise: task });
        return task;
    }
    async executeCreateWaiterDraftNote(data) {
        let resolvedTableId = isUuid(data.tableId) ? data.tableId : null;
        if (data.tableId && !resolvedTableId) {
            try {
                const table = await this.prisma.diningTable.findFirst({
                    where: {
                        OR: [
                            { tableNumber: data.tableId },
                            { tableNumber: { startsWith: data.tableId } },
                        ],
                    },
                });
                resolvedTableId = table ? table.id : null;
            }
            catch (_) { }
        }
        let waiter = null;
        if (isUuid(data.waiterId)) {
            try {
                waiter = await this.prisma.user.findUnique({ where: { id: data.waiterId } });
            }
            catch (_) { }
        }
        if (!waiter) {
            waiter = await this.prisma.user.findFirst({ where: { role: 'WAITER', isActive: true } });
        }
        let cashier = await this.prisma.user.findFirst({
            where: { role: 'CASHIER', isActive: true },
        });
        if (!cashier) {
            cashier = waiter || (await this.prisma.user.findFirst({ where: { isActive: true } })) || (await this.prisma.user.findFirst());
        }
        const itemIds = data.items.map((i) => i.menuItemId);
        const menuItems = await this.prisma.menuItem.findMany({
            where: { id: { in: itemIds } },
            include: {
                recipe: {
                    include: {
                        ingredients: {
                            include: { ingredient: true },
                        },
                    },
                },
                directIngredient: true,
            },
        });
        const allAddonIds = [];
        for (const itm of data.items) {
            if (Array.isArray(itm.selectedAddonIds)) {
                allAddonIds.push(...itm.selectedAddonIds);
            }
            if (Array.isArray(itm.selectedAddons)) {
                for (const a of itm.selectedAddons) {
                    if (a?.id)
                        allAddonIds.push(a.id);
                }
            }
        }
        const dbAddons = allAddonIds.length > 0
            ? await this.prisma.menuItemAddon.findMany({
                where: { id: { in: Array.from(new Set(allAddonIds)) } },
                include: { ingredient: { include: { baseUnit: true } }, unit: true },
            })
            : [];
        let subtotal = 0;
        let totalTip = 0;
        const orderItemsCreate = data.items.map((cartItem) => {
            const mi = menuItems.find((m) => m.id === cartItem.menuItemId);
            if (!mi)
                throw new common_1.NotFoundException(`Item not found`);
            const selectedAddonsSnapshot = [];
            let addonsPriceTotal = 0;
            let addonsCostTotal = 0;
            const itemAddonIds = [
                ...(cartItem.selectedAddonIds || []),
                ...(cartItem.selectedAddons?.map((a) => a.id) || []),
            ];
            const uniqueAddonIds = Array.from(new Set(itemAddonIds.filter(Boolean)));
            for (const addonId of uniqueAddonIds) {
                const addon = dbAddons.find((a) => a.id === addonId);
                if (addon) {
                    const aPrice = Number(addon.price);
                    const aQty = Number(addon.quantity || 0);
                    const aCost = addon.ingredient
                        ? Number(addon.ingredient.currentCostPerBaseUnit) * aQty
                        : 0;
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
            }
            const unitPrice = Number(mi.price) + addonsPriceTotal;
            const tipPerItem = Number(cartItem.tip || 0);
            const lineSubtotal = unitPrice * cartItem.quantity;
            const lineTip = tipPerItem * cartItem.quantity;
            subtotal += lineSubtotal;
            totalTip += lineTip;
            let costPerPortion = 0;
            if (mi.isDirectSale && mi.directIngredient) {
                costPerPortion = Number(mi.directIngredient.currentCostPerBaseUnit);
            }
            else if (mi.recipe) {
                for (const ri of mi.recipe.ingredients) {
                    costPerPortion += Number(ri.ingredient.currentCostPerBaseUnit) * Number(ri.quantity);
                }
            }
            costPerPortion += addonsCostTotal;
            return {
                menuItemId: mi.id,
                quantity: cartItem.quantity,
                unitPrice: unitPrice,
                tip: tipPerItem,
                subtotal: lineSubtotal,
                specialInstructions: cartItem.specialInstructions,
                status: shared_types_1.ItemPrepStatus.PENDING,
                costAtSale: Number(costPerPortion.toFixed(4)),
                selectedAddons: selectedAddonsSnapshot.length > 0 ? selectedAddonsSnapshot : undefined,
            };
        });
        if (!waiter && data.waiterId) {
            waiter = await this.prisma.user.findUnique({ where: { id: data.waiterId } });
        }
        if (!waiter) {
            waiter = await this.prisma.user.findFirst({ where: { role: 'WAITER', isActive: true } });
        }
        if (!cashier) {
            cashier = await this.prisma.user.findFirst({ where: { role: 'CASHIER', isActive: true } });
        }
        const resolvedCashierId = cashier?.id || waiter?.id || (await this.prisma.user.findFirst())?.id || '';
        const discountAmount = data.discount != null && !isNaN(Number(data.discount))
            ? Number(data.discount)
            : (data.discountPercent ? (subtotal * Number(data.discountPercent)) / 100 : 0);
        const taxableAmount = Math.max(0, subtotal - discountAmount);
        const tax = taxableAmount > 0 ? Number(((taxableAmount * 0.15) / 1.15).toFixed(2)) : 0;
        const totalAmount = taxableAmount + totalTip;
        const incomingItemsSig = orderItemsCreate
            .map((i) => `${i.menuItemId}:${i.quantity}:${i.specialInstructions || ''}`)
            .sort()
            .join('|');
        const resolvedOrderType = data.orderType || shared_types_1.OrderType.DINE_IN;
        const resolvedWaiterId = waiter ? waiter.id : null;
        const { order, isDuplicateHit } = await this.prisma.$transaction(async (tx) => {
            await tx.$executeRaw `SELECT pg_advisory_xact_lock(90421001)`;
            const twentySecondsAgo = new Date(Date.now() - 20000);
            const recentCandidates = await tx.order.findMany({
                where: {
                    status: shared_types_1.OrderStatus.DRAFT_NOTE,
                    orderType: resolvedOrderType,
                    tableId: resolvedTableId || null,
                    waiterId: resolvedWaiterId,
                    createdAt: { gte: twentySecondsAgo },
                },
                include: {
                    table: true,
                    waiter: { select: { id: true, name: true } },
                    cashier: { select: { id: true, name: true } },
                    items: { include: { menuItem: true } },
                },
                orderBy: { createdAt: 'desc' },
                take: 5,
            });
            for (const candidate of recentCandidates) {
                const candidateSig = (candidate.items || [])
                    .map((i) => `${i.menuItemId}:${i.quantity}:${i.specialInstructions || ''}`)
                    .sort()
                    .join('|');
                if (candidateSig === incomingItemsSig &&
                    Math.abs(Number(candidate.totalAmount) - totalAmount) < 0.01) {
                    return { order: candidate, isDuplicateHit: true };
                }
            }
            if (resolvedTableId && resolvedOrderType !== shared_types_1.OrderType.TAKEAWAY) {
                const table = await tx.diningTable.findUnique({
                    where: { id: resolvedTableId },
                });
                const existingActiveOrder = await tx.order.findFirst({
                    where: {
                        tableId: resolvedTableId,
                        status: { in: ['DRAFT_NOTE', 'CONFIRMED', 'IN_PREPARATION', 'READY', 'SERVED'] },
                        paymentStatus: { not: shared_types_1.PaymentStatus.PAID },
                    },
                    select: { id: true, orderNumber: true },
                });
                if ((table && table.status === client_1.TableStatus.OCCUPIED) || existingActiveOrder) {
                    throw new common_1.BadRequestException(`Table "${table?.tableNumber || resolvedTableId}" is currently seated with an active bill. The cashier must settle the bill to free the table before a new order can be placed.`);
                }
            }
            const EAT_OFFSET_MS = 3 * 60 * 60 * 1000;
            const nowUtc = new Date();
            const eatNow = new Date(nowUtc.getTime() + EAT_OFFSET_MS);
            const startOfEatDay = new Date(Date.UTC(eatNow.getUTCFullYear(), eatNow.getUTCMonth(), eatNow.getUTCDate(), 0, 0, 0, 0) - EAT_OFFSET_MS);
            const endOfEatDay = new Date(Date.UTC(eatNow.getUTCFullYear(), eatNow.getUTCMonth(), eatNow.getUTCDate(), 23, 59, 59, 999) - EAT_OFFSET_MS);
            const todayOrders = await tx.order.findMany({
                where: {
                    createdAt: {
                        gte: startOfEatDay,
                        lte: endOfEatDay,
                    },
                },
                select: { orderNumber: true },
            });
            let maxDailySeq = 0;
            for (const o of todayOrders) {
                if (!o.orderNumber)
                    continue;
                const cleaned = String(o.orderNumber).replace(/^[^\d]+/, '').trim();
                const parsed = parseInt(cleaned, 10);
                if (!isNaN(parsed) && parsed < 10000 && parsed > maxDailySeq) {
                    maxDailySeq = parsed;
                }
            }
            const nextOrderSeq = maxDailySeq + 1;
            const orderNumber = `#${nextOrderSeq}`;
            const created = await tx.order.create({
                data: {
                    orderNumber,
                    orderType: resolvedOrderType,
                    tableId: resolvedTableId || null,
                    customerName: data.customerName || 'Guest',
                    waiterId: resolvedWaiterId,
                    cashierId: resolvedCashierId,
                    status: shared_types_1.OrderStatus.DRAFT_NOTE,
                    subtotal,
                    tip: totalTip,
                    tax,
                    discount: discountAmount,
                    totalAmount,
                    paymentStatus: shared_types_1.PaymentStatus.UNPAID,
                    notes: data.notes || null,
                    items: {
                        create: orderItemsCreate,
                    },
                },
                include: {
                    table: true,
                    waiter: { select: { id: true, name: true } },
                    cashier: { select: { id: true, name: true } },
                    items: { include: { menuItem: true } },
                },
            });
            if (resolvedTableId) {
                await tx.diningTable.update({
                    where: { id: resolvedTableId },
                    data: { status: client_1.TableStatus.OCCUPIED },
                });
            }
            return { order: created, isDuplicateHit: false };
        });
        if (isDuplicateHit) {
            return order;
        }
        if (resolvedTableId) {
            try {
                const allTables = await this.prisma.diningTable.findMany({
                    orderBy: { tableNumber: 'asc' },
                    include: {
                        orders: {
                            where: {
                                status: { in: ['DRAFT_NOTE', 'CONFIRMED', 'IN_PREPARATION', 'READY', 'SERVED'] },
                                paymentStatus: { not: shared_types_1.PaymentStatus.PAID },
                            },
                            select: { id: true, orderNumber: true, totalAmount: true, status: true, paymentStatus: true },
                        },
                    },
                });
                this.eventsGateway.broadcastTablesUpdated(allTables);
            }
            catch (tableErr) {
                console.error('Failed to broadcast table status update:', tableErr);
            }
        }
        this.eventsGateway.broadcastWaiterNote(order);
        return order;
    }
    async updateWaiterDraftNote(orderId, data) {
        const existing = await this.prisma.order.findUnique({
            where: { id: orderId },
            include: { items: true, table: true },
        });
        if (!existing) {
            throw new common_1.NotFoundException(`Order with id ${orderId} not found`);
        }
        if (existing.status !== shared_types_1.OrderStatus.DRAFT_NOTE) {
            throw new common_1.BadRequestException('This order has already been fired to the kitchen. You can append new items, but cannot edit already-fired items.');
        }
        let resolvedTableId = data.tableId !== undefined ? data.tableId : existing.tableId;
        if (resolvedTableId && !isUuid(resolvedTableId)) {
            try {
                const table = await this.prisma.diningTable.findFirst({
                    where: {
                        OR: [
                            { tableNumber: resolvedTableId },
                            { tableNumber: { startsWith: resolvedTableId } },
                        ],
                    },
                });
                resolvedTableId = table ? table.id : existing.tableId;
            }
            catch (_) {
                resolvedTableId = existing.tableId;
            }
        }
        const itemIds = data.items.map((i) => i.menuItemId);
        const menuItems = await this.prisma.menuItem.findMany({
            where: { id: { in: itemIds } },
            include: {
                recipe: {
                    include: {
                        ingredients: {
                            include: { ingredient: true },
                        },
                    },
                },
                directIngredient: true,
            },
        });
        const allAddonIds = [];
        for (const itm of data.items) {
            if (Array.isArray(itm.selectedAddonIds)) {
                allAddonIds.push(...itm.selectedAddonIds);
            }
            if (Array.isArray(itm.selectedAddons)) {
                for (const a of itm.selectedAddons) {
                    if (a?.id)
                        allAddonIds.push(a.id);
                }
            }
        }
        const dbAddons = allAddonIds.length > 0
            ? await this.prisma.menuItemAddon.findMany({
                where: { id: { in: Array.from(new Set(allAddonIds)) } },
                include: { ingredient: { include: { baseUnit: true } }, unit: true },
            })
            : [];
        let subtotal = 0;
        let totalTip = 0;
        const orderItemsCreate = data.items.map((cartItem) => {
            const mi = menuItems.find((m) => m.id === cartItem.menuItemId);
            if (!mi)
                throw new common_1.NotFoundException(`Item not found`);
            const selectedAddonsSnapshot = [];
            let addonsPriceTotal = 0;
            let addonsCostTotal = 0;
            const itemAddonIds = [
                ...(cartItem.selectedAddonIds || []),
                ...(cartItem.selectedAddons?.map((a) => a.id) || []),
            ];
            const uniqueAddonIds = Array.from(new Set(itemAddonIds.filter(Boolean)));
            for (const addonId of uniqueAddonIds) {
                const addon = dbAddons.find((a) => a.id === addonId);
                if (addon) {
                    const aPrice = Number(addon.price);
                    const aQty = Number(addon.quantity || 0);
                    const aCost = addon.ingredient
                        ? Number(addon.ingredient.currentCostPerBaseUnit) * aQty
                        : 0;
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
            }
            const unitPrice = Number(mi.price) + addonsPriceTotal;
            const tipPerItem = Number(cartItem.tip || 0);
            const lineSubtotal = unitPrice * cartItem.quantity;
            const lineTip = tipPerItem * cartItem.quantity;
            subtotal += lineSubtotal;
            totalTip += lineTip;
            let costPerPortion = 0;
            if (mi.isDirectSale && mi.directIngredient) {
                costPerPortion = Number(mi.directIngredient.currentCostPerBaseUnit);
            }
            else if (mi.recipe) {
                for (const ri of mi.recipe.ingredients) {
                    costPerPortion += Number(ri.ingredient.currentCostPerBaseUnit) * Number(ri.quantity);
                }
            }
            costPerPortion += addonsCostTotal;
            return {
                menuItemId: mi.id,
                quantity: cartItem.quantity,
                unitPrice: unitPrice,
                tip: tipPerItem,
                subtotal: lineSubtotal,
                specialInstructions: cartItem.specialInstructions,
                status: shared_types_1.ItemPrepStatus.PENDING,
                costAtSale: Number(costPerPortion.toFixed(4)),
                selectedAddons: selectedAddonsSnapshot.length > 0 ? selectedAddonsSnapshot : undefined,
            };
        });
        const discountAmount = Number(existing.discount || 0);
        const taxableAmount = Math.max(0, subtotal - discountAmount);
        const tax = taxableAmount > 0 ? Number(((taxableAmount * 0.15) / 1.15).toFixed(2)) : 0;
        const totalAmount = taxableAmount + totalTip;
        await this.prisma.$transaction(async (tx) => {
            await tx.orderItem.deleteMany({ where: { orderId } });
            for (const item of orderItemsCreate) {
                await tx.orderItem.create({
                    data: {
                        orderId,
                        ...item,
                    },
                });
            }
        });
        const updatePayload = {
            subtotal,
            tip: totalTip,
            tax,
            totalAmount,
            customerName: data.customerName || existing.customerName,
            tableId: resolvedTableId,
        };
        if (data.notes !== undefined) {
            updatePayload.notes = data.notes || null;
        }
        let updated;
        try {
            updated = await this.prisma.order.update({
                where: { id: orderId },
                data: updatePayload,
                include: {
                    table: true,
                    waiter: { select: { id: true, name: true } },
                    cashier: { select: { id: true, name: true } },
                    items: { include: { menuItem: true } },
                },
            });
        }
        catch (_) {
            delete updatePayload.notes;
            updated = await this.prisma.order.update({
                where: { id: orderId },
                data: updatePayload,
                include: {
                    table: true,
                    waiter: { select: { id: true, name: true } },
                    cashier: { select: { id: true, name: true } },
                    items: { include: { menuItem: true } },
                },
            });
        }
        if (resolvedTableId) {
            try {
                await this.prisma.diningTable.update({
                    where: { id: resolvedTableId },
                    data: { status: client_1.TableStatus.OCCUPIED },
                });
                const allTables = await this.prisma.diningTable.findMany({
                    orderBy: { tableNumber: 'asc' },
                    include: {
                        orders: {
                            where: {
                                status: { in: ['DRAFT_NOTE', 'CONFIRMED', 'IN_PREPARATION', 'READY', 'SERVED'] },
                                paymentStatus: { not: shared_types_1.PaymentStatus.PAID },
                            },
                            select: { id: true, orderNumber: true, totalAmount: true, status: true, paymentStatus: true },
                        },
                    },
                });
                this.eventsGateway.broadcastTablesUpdated(allTables);
            }
            catch (tableErr) {
                console.error('Failed to update table status in updateWaiterDraftNote:', tableErr);
            }
        }
        this.eventsGateway.broadcastWaiterNote(updated);
        this.eventsGateway.broadcastOrderUpdated(updated);
        return updated;
    }
    async confirmOrder(orderId, cashierId) {
        let validCashier = isUuid(cashierId)
            ? await this.prisma.user.findUnique({ where: { id: cashierId } })
            : null;
        if (!validCashier) {
            validCashier = await this.prisma.user.findFirst({ where: { role: 'CASHIER', isActive: true } });
        }
        if (!validCashier) {
            validCashier = await this.prisma.user.findFirst({ where: { isActive: true } });
        }
        const resolvedCashierId = validCashier ? validCashier.id : (await this.prisma.user.findFirst())?.id || '';
        const existing = await this.prisma.order.findUnique({
            where: { id: orderId },
            include: {
                items: {
                    include: {
                        menuItem: {
                            include: { directIngredient: true },
                        },
                    },
                },
            },
        });
        if (!existing)
            throw new common_1.NotFoundException('Order not found');
        const updated = await this.prisma.order.update({
            where: { id: orderId },
            data: {
                cashierId: resolvedCashierId,
                status: shared_types_1.OrderStatus.CONFIRMED,
            },
            include: {
                table: true,
                waiter: { select: { id: true, name: true } },
                cashier: { select: { id: true, name: true } },
                items: { include: { menuItem: true } },
            },
        });
        const kitchenStore = await this.prisma.inventoryLocation.findUnique({
            where: { type: shared_types_1.LocationType.KITCHEN_STORE },
        });
        if (kitchenStore) {
            for (const itm of existing.items) {
                if (itm.menuItem.isDirectSale && itm.menuItem.directIngredientId) {
                    const qty = itm.quantity;
                    const ingId = itm.menuItem.directIngredientId;
                    const unitCost = itm.menuItem.directIngredient?.currentCostPerBaseUnit || 0;
                    await this.prisma.$transaction(async (tx) => {
                        await tx.inventoryBalance.updateMany({
                            where: { locationId: kitchenStore.id, ingredientId: ingId },
                            data: { quantity: { decrement: qty } },
                        });
                        await tx.inventoryTransaction.create({
                            data: {
                                transactionType: shared_types_1.InventoryTransactionType.DIRECT_SALE_DEDUCT,
                                sourceLocationId: kitchenStore.id,
                                ingredientId: ingId,
                                quantity: qty,
                                unitCost,
                                totalCost: new client_1.Prisma.Decimal(qty).mul(unitCost),
                                referenceId: updated.orderNumber,
                                reason: `Direct sale: ${itm.menuItem.name} x${qty}`,
                                userId: resolvedCashierId,
                            },
                        });
                    });
                }
            }
        }
        if (updated.tableId) {
            await this.prisma.diningTable.update({
                where: { id: updated.tableId },
                data: { status: client_1.TableStatus.OCCUPIED },
            });
            const allTables = await this.prisma.diningTable.findMany({
                orderBy: { tableNumber: 'asc' },
                include: {
                    orders: {
                        where: {
                            status: { in: ['CONFIRMED', 'IN_PREPARATION', 'READY', 'SERVED'] },
                            paymentStatus: { not: shared_types_1.PaymentStatus.PAID },
                        },
                        select: { id: true, orderNumber: true, totalAmount: true, status: true, paymentStatus: true },
                    },
                },
            });
            this.eventsGateway.broadcastTablesUpdated(allTables);
        }
        this.eventsGateway.broadcastOrderConfirmed(updated);
        this.eventsGateway.broadcastOrderUpdated(updated);
        return updated;
    }
    async updateAndConfirmDraftNote(orderId, data) {
        const existing = await this.prisma.order.findUnique({
            where: { id: orderId },
            include: { items: true },
        });
        if (!existing) {
            throw new common_1.NotFoundException(`Order with id ${orderId} not found`);
        }
        const orderType = data.orderType || existing.orderType || shared_types_1.OrderType.DINE_IN;
        const isTakeaway = orderType === shared_types_1.OrderType.TAKEAWAY;
        const rawTableId = isTakeaway ? null : (data.tableId !== undefined ? data.tableId : existing.tableId);
        let resolvedTableId = isUuid(rawTableId) ? rawTableId : null;
        if (rawTableId && !resolvedTableId) {
            try {
                const t = await this.prisma.diningTable.findFirst({
                    where: {
                        OR: [
                            { tableNumber: rawTableId },
                            { tableNumber: { startsWith: rawTableId } },
                        ],
                    },
                });
                resolvedTableId = t ? t.id : existing.tableId;
            }
            catch (_) {
                resolvedTableId = existing.tableId;
            }
        }
        if (orderType === shared_types_1.OrderType.DINE_IN && !resolvedTableId) {
            resolvedTableId = existing.tableId;
        }
        if (orderType === shared_types_1.OrderType.DINE_IN && !resolvedTableId) {
            throw new common_1.BadRequestException('A dining table is required for Dine-In orders.');
        }
        let validCashier = isUuid(data.cashierId)
            ? await this.prisma.user.findUnique({ where: { id: data.cashierId } })
            : null;
        if (!validCashier) {
            validCashier = await this.prisma.user.findFirst({ where: { role: 'CASHIER', isActive: true } });
        }
        if (!validCashier) {
            validCashier = await this.prisma.user.findFirst({ where: { isActive: true } });
        }
        const resolvedCashierId = validCashier ? validCashier.id : (await this.prisma.user.findFirst())?.id || '';
        const itemIds = data.items.map((i) => i.menuItemId);
        const menuItems = await this.prisma.menuItem.findMany({
            where: { id: { in: itemIds } },
            include: {
                recipe: {
                    include: {
                        ingredients: {
                            include: { ingredient: true },
                        },
                    },
                },
                directIngredient: true,
            },
        });
        const allAddonIds = [];
        for (const itm of data.items) {
            if (Array.isArray(itm.selectedAddonIds)) {
                allAddonIds.push(...itm.selectedAddonIds);
            }
            if (Array.isArray(itm.selectedAddons)) {
                for (const a of itm.selectedAddons) {
                    if (a?.id)
                        allAddonIds.push(a.id);
                }
            }
        }
        const dbAddons = allAddonIds.length > 0
            ? await this.prisma.menuItemAddon.findMany({
                where: { id: { in: Array.from(new Set(allAddonIds)) } },
                include: { ingredient: { include: { baseUnit: true } }, unit: true },
            })
            : [];
        let subtotal = 0;
        let totalTip = 0;
        const orderItemsCreate = data.items.map((cartItem) => {
            const mi = menuItems.find((m) => m.id === cartItem.menuItemId);
            if (!mi)
                throw new common_1.NotFoundException(`Item not found`);
            const selectedAddonsSnapshot = [];
            let addonsPriceTotal = 0;
            let addonsCostTotal = 0;
            const itemAddonIds = [
                ...(cartItem.selectedAddonIds || []),
                ...(cartItem.selectedAddons?.map((a) => a.id) || []),
            ];
            const uniqueAddonIds = Array.from(new Set(itemAddonIds.filter(Boolean)));
            for (const addonId of uniqueAddonIds) {
                const addon = dbAddons.find((a) => a.id === addonId);
                if (addon) {
                    const aPrice = Number(addon.price);
                    const aQty = Number(addon.quantity || 0);
                    const aCost = addon.ingredient
                        ? Number(addon.ingredient.currentCostPerBaseUnit) * aQty
                        : 0;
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
            }
            const unitPrice = Number(mi.price) + addonsPriceTotal;
            const tipPerItem = Number(cartItem.tip || 0);
            const lineSubtotal = unitPrice * cartItem.quantity;
            const lineTip = tipPerItem * cartItem.quantity;
            subtotal += lineSubtotal;
            totalTip += lineTip;
            let costPerPortion = 0;
            if (mi.isDirectSale && mi.directIngredient) {
                costPerPortion = Number(mi.directIngredient.currentCostPerBaseUnit);
            }
            else if (mi.recipe) {
                for (const ri of mi.recipe.ingredients) {
                    costPerPortion += Number(ri.ingredient.currentCostPerBaseUnit) * Number(ri.quantity);
                }
            }
            costPerPortion += addonsCostTotal;
            return {
                menuItemId: mi.id,
                quantity: cartItem.quantity,
                unitPrice: unitPrice,
                tip: tipPerItem,
                subtotal: lineSubtotal,
                specialInstructions: cartItem.specialInstructions,
                status: shared_types_1.ItemPrepStatus.PENDING,
                costAtSale: Number(costPerPortion.toFixed(4)),
                selectedAddons: selectedAddonsSnapshot.length > 0 ? selectedAddonsSnapshot : undefined,
            };
        });
        const discountAmount = data.discount != null && !isNaN(Number(data.discount))
            ? Number(data.discount)
            : (data.discountPercent ? (subtotal * Number(data.discountPercent)) / 100 : 0);
        const taxableAmount = Math.max(0, subtotal - discountAmount);
        const tax = taxableAmount > 0 ? Number(((taxableAmount * 0.15) / 1.15).toFixed(2)) : 0;
        const totalAmount = taxableAmount + totalTip;
        await this.prisma.$transaction(async (tx) => {
            await tx.orderItem.deleteMany({
                where: { orderId },
            });
            await tx.order.update({
                where: { id: orderId },
                data: {
                    orderType,
                    tableId: resolvedTableId || null,
                    customerName: isTakeaway ? (data.customerName || 'Takeaway Customer') : (data.customerName || existing.customerName || 'Guest'),
                    subtotal,
                    tip: totalTip,
                    tax,
                    discount: discountAmount,
                    totalAmount,
                    items: {
                        create: orderItemsCreate,
                    },
                },
            });
        });
        if (data.confirm === false) {
            const updatedOrder = await this.prisma.order.findUnique({
                where: { id: orderId },
                include: {
                    items: {
                        include: {
                            menuItem: true,
                        },
                    },
                    table: true,
                    waiter: true,
                    cashier: true,
                },
            });
            if (updatedOrder) {
                this.eventsGateway.broadcastWaiterNote(updatedOrder);
                this.eventsGateway.broadcastOrderUpdated(updatedOrder);
            }
            return updatedOrder;
        }
        return this.confirmOrder(orderId, resolvedCashierId);
    }
    async createPosOrder(data) {
        if (data.tableId && data.orderType === shared_types_1.OrderType.DINE_IN) {
            const activeOrder = await this.prisma.order.findFirst({
                where: {
                    tableId: data.tableId,
                    paymentStatus: { not: shared_types_1.PaymentStatus.PAID },
                    status: {
                        in: [
                            shared_types_1.OrderStatus.DRAFT_NOTE,
                            shared_types_1.OrderStatus.CONFIRMED,
                            shared_types_1.OrderStatus.IN_PREPARATION,
                            shared_types_1.OrderStatus.READY,
                            shared_types_1.OrderStatus.SERVED,
                        ],
                    },
                },
                orderBy: { createdAt: 'desc' },
            });
            if (activeOrder) {
                return this.appendItemsToOrder(activeOrder.id, {
                    cashierId: data.cashierId,
                    items: data.items,
                });
            }
        }
        const draft = await this.createWaiterDraftNote({
            tableId: data.tableId,
            customerName: data.customerName,
            waiterId: data.waiterId || data.cashierId,
            orderType: data.orderType,
            discount: data.discount,
            discountPercent: data.discountPercent,
            items: data.items,
        });
        if (data.confirm === false) {
            return draft;
        }
        return this.confirmOrder(draft.id, data.cashierId);
    }
    async deductKitchenInventoryForOrder(order, status, resolvedUserId) {
        const kitchenStore = await this.prisma.inventoryLocation.findUnique({
            where: { type: shared_types_1.LocationType.KITCHEN_STORE },
        });
        if (!kitchenStore || !order?.items?.length)
            return;
        const allIngredients = await this.prisma.ingredient.findMany({
            where: { isActive: true },
            include: { baseUnit: true },
        });
        const ingByName = (matchStr) => allIngredients.find((i) => i.name.toLowerCase().includes(matchStr.toLowerCase()) ||
            (i.sku && i.sku.toLowerCase().includes(matchStr.toLowerCase())));
        let deductedAny = false;
        await this.prisma.$transaction(async (tx) => {
            for (const itm of order.items) {
                if (itm.status === shared_types_1.ItemPrepStatus.READY ||
                    itm.status === shared_types_1.ItemPrepStatus.SERVED ||
                    itm.status === shared_types_1.ItemPrepStatus.CANCELLED) {
                    continue;
                }
                const portionQty = Number(itm.quantity || 1);
                const itemDeductions = [];
                if (itm.menuItem?.recipe && itm.menuItem.recipe.ingredients?.length > 0) {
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
                else if (itm.menuItem?.isDirectSale && itm.menuItem?.directIngredientId) {
                    const alreadyDeductedDirect = await tx.inventoryTransaction.findFirst({
                        where: {
                            referenceId: order.orderNumber,
                            ingredientId: itm.menuItem.directIngredientId,
                            transactionType: shared_types_1.InventoryTransactionType.DIRECT_SALE_DEDUCT,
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
                else if (itm.menuItem) {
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
            }
        });
        if (deductedAny) {
            this.eventsGateway.broadcastInventoryUpdated();
        }
    }
    async updateOrderStatus(orderId, status, actorUserId) {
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
                        if (itm.menuItem.recipe) {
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
        const updated = await this.prisma.order.update({
            where: { id: orderId },
            data: { status },
            include: {
                table: true,
                waiter: { select: { id: true, name: true } },
                cashier: { select: { id: true, name: true } },
                items: { include: { menuItem: true } },
            },
        });
        if (order.tableId && (status === shared_types_1.OrderStatus.CANCELLED || status === shared_types_1.OrderStatus.COMPLETED)) {
            const otherActiveOrders = await this.prisma.order.findFirst({
                where: {
                    tableId: order.tableId,
                    id: { not: orderId },
                    status: { in: [shared_types_1.OrderStatus.CONFIRMED, shared_types_1.OrderStatus.IN_PREPARATION, shared_types_1.OrderStatus.READY, shared_types_1.OrderStatus.SERVED] },
                },
            });
            if (!otherActiveOrders) {
                await this.prisma.diningTable.update({
                    where: { id: order.tableId },
                    data: { status: client_1.TableStatus.AVAILABLE },
                });
                const allTables = await this.prisma.diningTable.findMany({
                    orderBy: { tableNumber: 'asc' },
                    include: {
                        orders: {
                            where: {
                                status: { in: ['CONFIRMED', 'IN_PREPARATION', 'READY', 'SERVED'] },
                                paymentStatus: { not: shared_types_1.PaymentStatus.PAID },
                            },
                            select: { id: true, orderNumber: true, totalAmount: true, status: true, paymentStatus: true },
                        },
                    },
                });
                this.eventsGateway.broadcastTablesUpdated(allTables);
            }
        }
        this.eventsGateway.broadcastOrderStatus(updated);
        return updated;
    }
    async updateStationOrderStatus(orderId, station, itemStatus, actorUserId) {
        const order = await this.prisma.order.findUnique({
            where: { id: orderId },
            include: {
                items: {
                    include: {
                        menuItem: true,
                    },
                },
            },
        });
        if (!order)
            throw new common_1.NotFoundException('Order not found');
        const isBaristaItem = (prepSection) => prepSection === 'BAR_COFFEE';
        const targetItemIds = order.items
            .filter((itm) => itm.status !== shared_types_1.ItemPrepStatus.CANCELLED &&
            (station === 'BARISTA' ? isBaristaItem(itm.menuItem?.prepSection) : !isBaristaItem(itm.menuItem?.prepSection)))
            .map((itm) => itm.id);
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
        }
        return updated;
    }
    async recordPayment(orderId, data) {
        const order = await this.prisma.order.findUnique({
            where: { id: orderId },
            include: {
                payments: true,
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
        const payment = await this.prisma.payment.create({
            data: {
                orderId,
                amount: data.amount,
                paymentMethod: data.paymentMethod,
                transactionRef: data.transactionRef,
            },
        });
        const totalPaid = order.payments.reduce((sum, p) => sum + Number(p.amount), 0) + data.amount;
        const isFullyPaid = totalPaid >= Number(order.totalAmount);
        if (isFullyPaid) {
            const actorId = order.cashierId || order.waiterId || '';
            await this.deductKitchenInventoryForOrder(order, shared_types_1.OrderStatus.COMPLETED, actorId);
        }
        const updatedOrder = await this.prisma.order.update({
            where: { id: orderId },
            data: {
                paymentStatus: isFullyPaid ? shared_types_1.PaymentStatus.PAID : shared_types_1.PaymentStatus.PARTIALLY_PAID,
                status: isFullyPaid ? shared_types_1.OrderStatus.COMPLETED : order.status,
            },
            include: {
                payments: true,
                table: true,
                cashier: { select: { id: true, name: true } },
                waiter: { select: { id: true, name: true } },
                items: { include: { menuItem: true } },
            },
        });
        if (isFullyPaid && updatedOrder.tableId) {
            await this.prisma.diningTable.update({
                where: { id: updatedOrder.tableId },
                data: { status: client_1.TableStatus.AVAILABLE },
            });
            const allTables = await this.prisma.diningTable.findMany({
                orderBy: { tableNumber: 'asc' },
                include: {
                    orders: {
                        where: {
                            status: { in: ['CONFIRMED', 'IN_PREPARATION', 'READY', 'SERVED'] },
                            paymentStatus: { not: shared_types_1.PaymentStatus.PAID },
                        },
                        select: { id: true, orderNumber: true, totalAmount: true, status: true, paymentStatus: true },
                    },
                },
            });
            this.eventsGateway.broadcastTablesUpdated(allTables);
        }
        this.eventsGateway.broadcastOrderUpdated(updatedOrder);
        return { payment, order: updatedOrder };
    }
    async appendItemsToOrder(orderId, data) {
        const itemsKey = (data.items || [])
            .map((i) => `${i.menuItemId}:${i.quantity}:${i.specialInstructions || ''}:${(i.selectedAddonIds || []).sort().join(',')}`)
            .sort()
            .join('|');
        const idempotencyKey = `append_${orderId}_${itemsKey}`;
        this.cleanOldSubmissions();
        const existingSubmission = this.recentOrderSubmissions.get(idempotencyKey);
        if (existingSubmission && (Date.now() - existingSubmission.timestamp < 4000)) {
            return existingSubmission.promise;
        }
        const task = this.executeAppendItemsToOrder(orderId, data);
        this.recentOrderSubmissions.set(idempotencyKey, { timestamp: Date.now(), promise: task });
        return task;
    }
    async executeAppendItemsToOrder(orderId, data) {
        const order = await this.prisma.order.findUnique({
            where: { id: orderId },
            include: { items: true },
        });
        if (!order)
            throw new common_1.NotFoundException('Order not found');
        if (order.paymentStatus === shared_types_1.PaymentStatus.PAID) {
            throw new common_1.BadRequestException('Cannot append items to an already settled order.');
        }
        const itemIds = data.items.map((i) => i.menuItemId);
        const menuItems = await this.prisma.menuItem.findMany({
            where: { id: { in: itemIds } },
            include: {
                recipe: { include: { ingredients: { include: { ingredient: true } } } },
                directIngredient: true,
            },
        });
        const allAddonIds = [];
        for (const itm of data.items) {
            if (Array.isArray(itm.selectedAddonIds)) {
                allAddonIds.push(...itm.selectedAddonIds);
            }
            if (Array.isArray(itm.selectedAddons)) {
                for (const a of itm.selectedAddons) {
                    if (a?.id)
                        allAddonIds.push(a.id);
                }
            }
        }
        const dbAddons = allAddonIds.length > 0
            ? await this.prisma.menuItemAddon.findMany({
                where: { id: { in: Array.from(new Set(allAddonIds)) } },
                include: { ingredient: { include: { baseUnit: true } }, unit: true },
            })
            : [];
        let addedSubtotal = 0;
        let addedTip = 0;
        for (const cartItem of data.items) {
            const mi = menuItems.find((m) => m.id === cartItem.menuItemId);
            if (!mi)
                continue;
            const selectedAddonsSnapshot = [];
            let addonsPriceTotal = 0;
            let addonsCostTotal = 0;
            const itemAddonIds = [
                ...(cartItem.selectedAddonIds || []),
                ...(cartItem.selectedAddons?.map((a) => a.id) || []),
            ];
            const uniqueAddonIds = Array.from(new Set(itemAddonIds.filter(Boolean)));
            for (const addonId of uniqueAddonIds) {
                const addon = dbAddons.find((a) => a.id === addonId);
                if (addon) {
                    const aPrice = Number(addon.price);
                    const aQty = Number(addon.quantity || 0);
                    const aCost = addon.ingredient
                        ? Number(addon.ingredient.currentCostPerBaseUnit) * aQty
                        : 0;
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
            }
            const unitPrice = Number(mi.price) + addonsPriceTotal;
            const tipPerItem = Number(cartItem.tip || 0);
            const lineSubtotal = unitPrice * cartItem.quantity;
            const lineTip = tipPerItem * cartItem.quantity;
            addedSubtotal += lineSubtotal;
            addedTip += lineTip;
            let costPerPortion = 0;
            if (mi.isDirectSale && mi.directIngredient) {
                costPerPortion = Number(mi.directIngredient.currentCostPerBaseUnit);
            }
            else if (mi.recipe) {
                for (const ri of mi.recipe.ingredients) {
                    costPerPortion += Number(ri.ingredient.currentCostPerBaseUnit) * Number(ri.quantity);
                }
            }
            costPerPortion += addonsCostTotal;
            await this.prisma.orderItem.create({
                data: {
                    orderId,
                    menuItemId: mi.id,
                    quantity: cartItem.quantity,
                    unitPrice: unitPrice,
                    tip: tipPerItem,
                    subtotal: lineSubtotal,
                    specialInstructions: cartItem.specialInstructions,
                    status: shared_types_1.ItemPrepStatus.PENDING,
                    costAtSale: Number(costPerPortion.toFixed(4)),
                    selectedAddons: selectedAddonsSnapshot.length > 0 ? selectedAddonsSnapshot : undefined,
                },
            });
        }
        const kitchenStore = await this.prisma.inventoryLocation.findUnique({
            where: { type: shared_types_1.LocationType.KITCHEN_STORE },
        });
        let validUserId = isUuid(data.cashierId) ? data.cashierId : null;
        if (validUserId) {
            try {
                const userExists = await this.prisma.user.findUnique({ where: { id: validUserId } });
                if (!userExists)
                    validUserId = null;
            }
            catch (_) {
                validUserId = null;
            }
        }
        if (!validUserId) {
            const anyUser = await this.prisma.user.findFirst();
            validUserId = anyUser ? anyUser.id : order.cashierId;
        }
        if (kitchenStore) {
            for (const cartItem of data.items) {
                const mi = menuItems.find((m) => m.id === cartItem.menuItemId);
                if (mi?.isDirectSale && mi.directIngredientId) {
                    const qty = cartItem.quantity;
                    const ingId = mi.directIngredientId;
                    const unitCost = mi.directIngredient?.currentCostPerBaseUnit || 0;
                    await this.prisma.$transaction(async (tx) => {
                        await tx.inventoryBalance.updateMany({
                            where: { locationId: kitchenStore.id, ingredientId: ingId },
                            data: { quantity: { decrement: qty } },
                        });
                        await tx.inventoryTransaction.create({
                            data: {
                                transactionType: shared_types_1.InventoryTransactionType.DIRECT_SALE_DEDUCT,
                                sourceLocationId: kitchenStore.id,
                                ingredientId: ingId,
                                quantity: qty,
                                unitCost,
                                totalCost: new client_1.Prisma.Decimal(qty).mul(unitCost),
                                referenceId: order.orderNumber,
                                reason: `Direct sale item appended to ${order.orderNumber}: ${mi.name} x${qty}`,
                                userId: validUserId,
                            },
                        });
                    });
                }
            }
        }
        const newSubtotal = Number(order.subtotal) + addedSubtotal;
        const newTip = Number(order.tip || 0) + addedTip;
        const discount = Number(order.discount || 0);
        const taxable = Math.max(0, newSubtotal - discount);
        const newTax = taxable > 0 ? Number(((taxable * 0.15) / 1.15).toFixed(2)) : 0;
        const newTotal = taxable + newTip;
        const orderUpdatePayload = {
            subtotal: newSubtotal,
            tip: newTip,
            tax: newTax,
            totalAmount: newTotal,
            status: order.status === shared_types_1.OrderStatus.DRAFT_NOTE ? shared_types_1.OrderStatus.DRAFT_NOTE : shared_types_1.OrderStatus.CONFIRMED,
        };
        if (data.notes) {
            orderUpdatePayload.notes = order.notes
                ? `${order.notes} | ${data.notes}`
                : data.notes;
        }
        let updated;
        try {
            updated = await this.prisma.order.update({
                where: { id: orderId },
                data: orderUpdatePayload,
                include: {
                    table: true,
                    waiter: { select: { id: true, name: true } },
                    cashier: { select: { id: true, name: true } },
                    items: { include: { menuItem: true } },
                    payments: true,
                },
            });
        }
        catch (updateErr) {
            delete orderUpdatePayload.notes;
            updated = await this.prisma.order.update({
                where: { id: orderId },
                data: orderUpdatePayload,
                include: {
                    table: true,
                    waiter: { select: { id: true, name: true } },
                    cashier: { select: { id: true, name: true } },
                    items: { include: { menuItem: true } },
                    payments: true,
                },
            });
        }
        if (updated.tableId) {
            try {
                await this.prisma.diningTable.update({
                    where: { id: updated.tableId },
                    data: { status: client_1.TableStatus.OCCUPIED },
                });
                const allTables = await this.prisma.diningTable.findMany({
                    orderBy: { tableNumber: 'asc' },
                    include: {
                        orders: {
                            where: {
                                status: { in: ['DRAFT_NOTE', 'CONFIRMED', 'IN_PREPARATION', 'READY', 'SERVED'] },
                                paymentStatus: { not: shared_types_1.PaymentStatus.PAID },
                            },
                            select: { id: true, orderNumber: true, totalAmount: true, status: true, paymentStatus: true },
                        },
                    },
                });
                this.eventsGateway.broadcastTablesUpdated(allTables);
            }
            catch (_) { }
        }
        if (order.status === shared_types_1.OrderStatus.DRAFT_NOTE) {
            this.eventsGateway.broadcastWaiterNote(updated);
        }
        else {
            this.eventsGateway.broadcastOrderConfirmed(updated);
        }
        this.eventsGateway.broadcastOrderUpdated(updated);
        return updated;
    }
    async getOrders(params) {
        return this.prisma.order.findMany({
            where: {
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
};
exports.OrdersService = OrdersService;
exports.OrdersService = OrdersService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        events_gateway_1.EventsGateway])
], OrdersService);
//# sourceMappingURL=orders.service.js.map