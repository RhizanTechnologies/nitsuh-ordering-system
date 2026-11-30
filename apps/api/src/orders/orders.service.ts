import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { EventsGateway } from '../events/events.gateway';
import {
  OrderStatus,
  OrderType,
  PaymentStatus,
  PaymentMethod,
  ItemPrepStatus,
  LocationType,
  InventoryTransactionType,
} from '@cafe/shared-types';
import { Prisma, TableStatus } from '@prisma/client';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function isUuid(val?: string | null): boolean {
  return Boolean(val && UUID_REGEX.test(val));
}

@Injectable()
export class OrdersService {
  // Concurrency & deduplication guard to prevent duplicate order submissions (4-second window)
  private recentOrderSubmissions = new Map<string, { timestamp: number; promise: Promise<any> }>();

  constructor(
    private prisma: PrismaService,
    private eventsGateway: EventsGateway,
  ) {}

  private cleanOldSubmissions() {
    const now = Date.now();
    if (this.recentOrderSubmissions.size > 50) {
      for (const [k, v] of this.recentOrderSubmissions.entries()) {
        if (now - v.timestamp > 15000) {
          this.recentOrderSubmissions.delete(k);
        }
      }
    }
  }

  // 1. Waiter creates Digital Order Note (Draft slip sent to cashier)
  async createWaiterDraftNote(data: {
    tableId?: string;
    customerName?: string;
    waiterId?: string;
    orderType?: OrderType;
    notes?: string;
    discount?: number;
    discountPercent?: number;
    items: {
      menuItemId: string;
      quantity: number;
      specialInstructions?: string;
      selectedAddonIds?: string[];
      selectedAddons?: any[];
    }[];
  }) {
    if (data.orderType === OrderType.DINE_IN && !data.tableId) {
      throw new BadRequestException('A dining table is required for Dine-In orders.');
    }

    // Deduplication check: if identical items for same table/takeaway submitted within 4s, return the in-flight or completed order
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

  private async executeCreateWaiterDraftNote(data: {
    tableId?: string;
    customerName?: string;
    waiterId?: string;
    orderType?: OrderType;
    notes?: string;
    discount?: number;
    discountPercent?: number;
    items: {
      menuItemId: string;
      quantity: number;
      specialInstructions?: string;
      selectedAddonIds?: string[];
      selectedAddons?: any[];
    }[];
  }) {

    // Resolve table safely (support both UUID and tableNumber)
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
      } catch (_) {}
    }

    // Ensure valid user foreign keys safely (avoid querying non-UUIDs)
    let waiter = null;
    if (isUuid(data.waiterId)) {
      try {
        waiter = await this.prisma.user.findUnique({ where: { id: data.waiterId! } });
      } catch (_) {}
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

    // If dine-in and table specified, automatically append to active unsettled bill if guests order more items!
    if (resolvedTableId && data.orderType !== OrderType.TAKEAWAY) {
      const activeUnsettledOrder = await this.prisma.order.findFirst({
        where: {
          tableId: resolvedTableId,
          paymentStatus: { not: PaymentStatus.PAID },
          status: { in: [OrderStatus.DRAFT_NOTE, OrderStatus.CONFIRMED, OrderStatus.IN_PREPARATION, OrderStatus.READY, OrderStatus.SERVED] },
        },
        orderBy: { createdAt: 'desc' },
      });

      if (activeUnsettledOrder) {
        return this.appendItemsToOrder(activeUnsettledOrder.id, {
          cashierId: waiter?.id || cashier?.id || activeUnsettledOrder.cashierId,
          notes: data.notes,
          items: data.items,
        });
      }
    }

    // Generate daily sequential order number starting at 1 each day
    // Daily order IDs reset every day (East Africa Time UTC+3 / local date)
    const EAT_OFFSET_MS = 3 * 60 * 60 * 1000;
    const nowUtc = new Date();
    const eatNow = new Date(nowUtc.getTime() + EAT_OFFSET_MS);
    const startOfEatDay = new Date(
      Date.UTC(eatNow.getUTCFullYear(), eatNow.getUTCMonth(), eatNow.getUTCDate(), 0, 0, 0, 0) - EAT_OFFSET_MS,
    );
    const endOfEatDay = new Date(
      Date.UTC(eatNow.getUTCFullYear(), eatNow.getUTCMonth(), eatNow.getUTCDate(), 23, 59, 59, 999) - EAT_OFFSET_MS,
    );

    const todayOrders = await this.prisma.order.findMany({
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
      if (!o.orderNumber) continue;
      const cleaned = String(o.orderNumber).replace(/^[^\d]+/, '').trim();
      const parsed = parseInt(cleaned, 10);
      // Exclude legacy un-reset numbers (e.g. >= 10000 like 27004) from the daily sequence
      if (!isNaN(parsed) && parsed < 10000 && parsed > maxDailySeq) {
        maxDailySeq = parsed;
      }
    }

    const nextOrderSeq = maxDailySeq + 1; // Starts at 1 each day, incrementing sequentially (1, 2, 3, ...)
    const orderNumber = `#${nextOrderSeq}`;

    // Fetch items with price and recipes to compute subtotal and portion cost snapshot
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

    // Fetch any referenced addons to ensure exact pricing & ingredient deduction
    const allAddonIds: string[] = [];
    for (const itm of data.items) {
      if (Array.isArray(itm.selectedAddonIds)) {
        allAddonIds.push(...itm.selectedAddonIds);
      }
      if (Array.isArray(itm.selectedAddons)) {
        for (const a of itm.selectedAddons) {
          if (a?.id) allAddonIds.push(a.id);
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
      if (!mi) throw new NotFoundException(`Item not found`);

      // Resolve selected addons
      const selectedAddonsSnapshot: any[] = [];
      let addonsPriceTotal = 0;
      let addonsCostTotal = 0;

      const itemAddonIds = [
        ...(cartItem.selectedAddonIds || []),
        ...(cartItem.selectedAddons?.map((a: any) => a.id) || []),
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
      const tipPerItem = Number((cartItem as any).tip || 0);
      const lineSubtotal = unitPrice * cartItem.quantity;
      const lineTip = tipPerItem * cartItem.quantity;
      subtotal += lineSubtotal;
      totalTip += lineTip;

      // Calculate cost at sale (base recipe + addon ingredients)
      let costPerPortion = 0;
      if (mi.isDirectSale && mi.directIngredient) {
        costPerPortion = Number(mi.directIngredient.currentCostPerBaseUnit);
      } else if (mi.recipe) {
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
        status: ItemPrepStatus.PENDING,
        costAtSale: Number(costPerPortion.toFixed(4)),
        selectedAddons: selectedAddonsSnapshot.length > 0 ? selectedAddonsSnapshot : undefined,
      };
    });

    // Ensure valid user foreign keys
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
    // Menu prices already include tax (tax-inclusive): do not add extra tax on top
    const tax = taxableAmount > 0 ? Number(((taxableAmount * 0.15) / 1.15).toFixed(2)) : 0;
    const totalAmount = taxableAmount + totalTip;

    let order;
    try {
      order = await this.prisma.order.create({
        data: {
          orderNumber,
          orderType: data.orderType || OrderType.DINE_IN,
          tableId: resolvedTableId || null,
          customerName: data.customerName || 'Guest',
          waiterId: waiter ? waiter.id : null,
          cashierId: resolvedCashierId,
          status: OrderStatus.DRAFT_NOTE,
          subtotal,
          tip: totalTip,
          tax,
          discount: discountAmount,
          totalAmount,
          paymentStatus: PaymentStatus.UNPAID,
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
    } catch (err: any) {
      // In case column "notes" is missing in production DB, execute ALTER TABLE and retry or fallback
      try {
        await this.prisma.$executeRawUnsafe(`ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "notes" TEXT;`);
        order = await this.prisma.order.create({
          data: {
            orderNumber,
            orderType: data.orderType || OrderType.DINE_IN,
            tableId: resolvedTableId || null,
            customerName: data.customerName || 'Guest',
            waiterId: waiter ? waiter.id : null,
            cashierId: resolvedCashierId,
            status: OrderStatus.DRAFT_NOTE,
            subtotal,
            tip: totalTip,
            tax,
            discount: discountAmount,
            totalAmount,
            paymentStatus: PaymentStatus.UNPAID,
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
      } catch (retryErr: any) {
        const fallbackData: any = {
          orderNumber,
          orderType: data.orderType || OrderType.DINE_IN,
          tableId: resolvedTableId || null,
          customerName: data.customerName || 'Guest',
          waiterId: waiter ? waiter.id : null,
          cashierId: resolvedCashierId,
          status: OrderStatus.DRAFT_NOTE,
          subtotal,
          tip: totalTip,
          tax,
          discount: discountAmount,
          totalAmount,
          paymentStatus: PaymentStatus.UNPAID,
          items: {
            create: orderItemsCreate,
          },
        };
        if (data.notes) {
          fallbackData.cancellationReason = `NOTE: ${data.notes}`;
        }
        order = await this.prisma.order.create({
          data: fallbackData,
          include: {
            table: true,
            waiter: { select: { id: true, name: true } },
            cashier: { select: { id: true, name: true } },
            items: { include: { menuItem: true } },
          },
        });
      }
    }

    // Update table status to OCCUPIED and broadcast table update so waiters and cashiers see the table occupied immediately
    if (resolvedTableId) {
      try {
        await this.prisma.diningTable.update({
          where: { id: resolvedTableId },
          data: { status: TableStatus.OCCUPIED },
        });
        const allTables = await this.prisma.diningTable.findMany({
          orderBy: { tableNumber: 'asc' },
          include: {
            orders: {
              where: {
                status: { in: ['DRAFT_NOTE', 'CONFIRMED', 'IN_PREPARATION', 'READY', 'SERVED'] },
                paymentStatus: { not: PaymentStatus.PAID },
              },
              select: { id: true, orderNumber: true, totalAmount: true, status: true, paymentStatus: true },
            },
          },
        });
        this.eventsGateway.broadcastTablesUpdated(allTables);
      } catch (tableErr) {
        console.error('Failed to update table status to OCCUPIED:', tableErr);
      }
    }

    // Broadcast live event to Cashier screen!
    this.eventsGateway.broadcastWaiterNote(order);
    return order;
  }

  // 1b. Waiter edits an existing draft note before it is fired to kitchen
  async updateWaiterDraftNote(
    orderId: string,
    data: {
      waiterId?: string;
      tableId?: string;
      customerName?: string;
      notes?: string;
      items: {
        menuItemId: string;
        quantity: number;
        specialInstructions?: string;
        selectedAddonIds?: string[];
        selectedAddons?: any[];
      }[];
    },
  ) {
    const existing = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { items: true, table: true },
    });

    if (!existing) {
      throw new NotFoundException(`Order with id ${orderId} not found`);
    }

    if (existing.status !== OrderStatus.DRAFT_NOTE) {
      throw new BadRequestException(
        'This order has already been fired to the kitchen. You can append new items, but cannot edit already-fired items.',
      );
    }

    // Resolve table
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
      } catch (_) {
        resolvedTableId = existing.tableId;
      }
    }

    // Fetch items with price and recipes to compute subtotal and portion cost snapshot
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

    // Fetch any referenced addons
    const allAddonIds: string[] = [];
    for (const itm of data.items) {
      if (Array.isArray(itm.selectedAddonIds)) {
        allAddonIds.push(...itm.selectedAddonIds);
      }
      if (Array.isArray(itm.selectedAddons)) {
        for (const a of itm.selectedAddons) {
          if (a?.id) allAddonIds.push(a.id);
        }
      }
    }
    const dbAddons =
      allAddonIds.length > 0
        ? await this.prisma.menuItemAddon.findMany({
            where: { id: { in: Array.from(new Set(allAddonIds)) } },
            include: { ingredient: { include: { baseUnit: true } }, unit: true },
          })
        : [];

    let subtotal = 0;
    let totalTip = 0;
    const orderItemsCreate = data.items.map((cartItem) => {
      const mi = menuItems.find((m) => m.id === cartItem.menuItemId);
      if (!mi) throw new NotFoundException(`Item not found`);

      const selectedAddonsSnapshot: any[] = [];
      let addonsPriceTotal = 0;
      let addonsCostTotal = 0;

      const itemAddonIds = [
        ...(cartItem.selectedAddonIds || []),
        ...(cartItem.selectedAddons?.map((a: any) => a.id) || []),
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
      const tipPerItem = Number((cartItem as any).tip || 0);
      const lineSubtotal = unitPrice * cartItem.quantity;
      const lineTip = tipPerItem * cartItem.quantity;
      subtotal += lineSubtotal;
      totalTip += lineTip;

      let costPerPortion = 0;
      if (mi.isDirectSale && mi.directIngredient) {
        costPerPortion = Number(mi.directIngredient.currentCostPerBaseUnit);
      } else if (mi.recipe) {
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
        status: ItemPrepStatus.PENDING,
        costAtSale: Number(costPerPortion.toFixed(4)),
        selectedAddons: selectedAddonsSnapshot.length > 0 ? selectedAddonsSnapshot : undefined,
      };
    });

    const discountAmount = Number(existing.discount || 0);
    const taxableAmount = Math.max(0, subtotal - discountAmount);
    const tax = taxableAmount > 0 ? Number(((taxableAmount * 0.15) / 1.15).toFixed(2)) : 0;
    const totalAmount = taxableAmount + totalTip;

    // Replace items transactionally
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

    const updatePayload: any = {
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
    } catch (_) {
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

    // Ensure table is occupied
    if (resolvedTableId) {
      try {
        await this.prisma.diningTable.update({
          where: { id: resolvedTableId },
          data: { status: TableStatus.OCCUPIED },
        });
        const allTables = await this.prisma.diningTable.findMany({
          orderBy: { tableNumber: 'asc' },
          include: {
            orders: {
              where: {
                status: { in: ['DRAFT_NOTE', 'CONFIRMED', 'IN_PREPARATION', 'READY', 'SERVED'] },
                paymentStatus: { not: PaymentStatus.PAID },
              },
              select: { id: true, orderNumber: true, totalAmount: true, status: true, paymentStatus: true },
            },
          },
        });
        this.eventsGateway.broadcastTablesUpdated(allTables);
      } catch (tableErr) {
        console.error('Failed to update table status in updateWaiterDraftNote:', tableErr);
      }
    }

    this.eventsGateway.broadcastWaiterNote(updated);
    this.eventsGateway.broadcastOrderUpdated(updated);
    return updated;
  }

  // 2. Cashier Confirms & Fires Order to Kitchen (or direct POS entry)
  async confirmOrder(orderId: string, cashierId: string) {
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

    if (!existing) throw new NotFoundException('Order not found');

    const updated = await this.prisma.order.update({
      where: { id: orderId },
      data: {
        cashierId: resolvedCashierId,
        status: OrderStatus.CONFIRMED,
      },
      include: {
        table: true,
        waiter: { select: { id: true, name: true } },
        cashier: { select: { id: true, name: true } },
        items: { include: { menuItem: true } },
      },
    });

    // Deduct direct retail items right away if any
    const kitchenStore = await this.prisma.inventoryLocation.findUnique({
      where: { type: LocationType.KITCHEN_STORE },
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
                transactionType: InventoryTransactionType.DIRECT_SALE_DEDUCT,
                sourceLocationId: kitchenStore.id,
                ingredientId: ingId,
                quantity: qty,
                unitCost,
                totalCost: new Prisma.Decimal(qty).mul(unitCost),
                referenceId: updated.orderNumber,
                reason: `Direct sale: ${itm.menuItem.name} x${qty}`,
                userId: resolvedCashierId,
              },
            });
          });
        }
      }
    }

    // Broadcast to Kitchen Display System (KDS) & update table status if dine-in
    if (updated.tableId) {
      await this.prisma.diningTable.update({
        where: { id: updated.tableId },
        data: { status: TableStatus.OCCUPIED },
      });
      const allTables = await this.prisma.diningTable.findMany({
        orderBy: { tableNumber: 'asc' },
        include: {
          orders: {
            where: {
              status: { in: ['CONFIRMED', 'IN_PREPARATION', 'READY', 'SERVED'] },
              paymentStatus: { not: PaymentStatus.PAID },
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

  // Update Draft Note items & details, and confirm/fire to kitchen (or save draft only if confirm === false)
  async updateAndConfirmDraftNote(
    orderId: string,
    data: {
      cashierId: string;
      confirm?: boolean;
      tableId?: string | null;
      customerName?: string;
      orderType?: OrderType;
      discount?: number;
      discountPercent?: number;
      items: {
        menuItemId: string;
        quantity: number;
        tip?: number;
        specialInstructions?: string;
        selectedAddonIds?: string[];
        selectedAddons?: any[];
      }[];
    },
  ) {
    const existing = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { items: true },
    });

    if (!existing) {
      throw new NotFoundException(`Order with id ${orderId} not found`);
    }

    const orderType = data.orderType || existing.orderType || OrderType.DINE_IN;
    const isTakeaway = orderType === OrderType.TAKEAWAY;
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
      } catch (_) {
        resolvedTableId = existing.tableId;
      }
    }
    if (orderType === OrderType.DINE_IN && !resolvedTableId) {
      resolvedTableId = existing.tableId;
    }

    if (orderType === OrderType.DINE_IN && !resolvedTableId) {
      throw new BadRequestException('A dining table is required for Dine-In orders.');
    }

    // Resolve valid cashier safely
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

    // Fetch items with price and recipes to compute subtotal and portion cost snapshot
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

    // Fetch any referenced addons to ensure exact pricing & ingredient deduction
    const allAddonIds: string[] = [];
    for (const itm of data.items) {
      if (Array.isArray(itm.selectedAddonIds)) {
        allAddonIds.push(...itm.selectedAddonIds);
      }
      if (Array.isArray(itm.selectedAddons)) {
        for (const a of itm.selectedAddons) {
          if (a?.id) allAddonIds.push(a.id);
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
      if (!mi) throw new NotFoundException(`Item not found`);

      // Resolve selected addons
      const selectedAddonsSnapshot: any[] = [];
      let addonsPriceTotal = 0;
      let addonsCostTotal = 0;

      const itemAddonIds = [
        ...(cartItem.selectedAddonIds || []),
        ...(cartItem.selectedAddons?.map((a: any) => a.id) || []),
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
      const tipPerItem = Number((cartItem as any).tip || 0);
      const lineSubtotal = unitPrice * cartItem.quantity;
      const lineTip = tipPerItem * cartItem.quantity;
      subtotal += lineSubtotal;
      totalTip += lineTip;

      // Calculate cost at sale (base recipe + addon ingredients)
      let costPerPortion = 0;
      if (mi.isDirectSale && mi.directIngredient) {
        costPerPortion = Number(mi.directIngredient.currentCostPerBaseUnit);
      } else if (mi.recipe) {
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
        status: ItemPrepStatus.PENDING,
        costAtSale: Number(costPerPortion.toFixed(4)),
        selectedAddons: selectedAddonsSnapshot.length > 0 ? selectedAddonsSnapshot : undefined,
      };
    });

    const discountAmount = data.discount != null && !isNaN(Number(data.discount))
      ? Number(data.discount)
      : (data.discountPercent ? (subtotal * Number(data.discountPercent)) / 100 : 0);
    const taxableAmount = Math.max(0, subtotal - discountAmount);
    // Menu prices already include tax (tax-inclusive): do not add extra tax on top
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

  // 3. Direct POS Order Entry by Cashier (Walk-in / Dine-in / Takeaway)
  async createPosOrder(data: {
    cashierId: string;
    confirm?: boolean;
    tableId?: string;
    customerName?: string;
    waiterId?: string;
    orderType: OrderType;
    discount?: number;
    discountPercent?: number;
    items: {
      menuItemId: string;
      quantity: number;
      specialInstructions?: string;
    }[];
  }) {
    // If dine-in on an occupied table with an active open bill, append to that single order!
    if (data.tableId && data.orderType === OrderType.DINE_IN) {
      const activeOrder = await this.prisma.order.findFirst({
        where: {
          tableId: data.tableId,
          paymentStatus: { not: PaymentStatus.PAID },
          status: {
            in: [
              OrderStatus.DRAFT_NOTE,
              OrderStatus.CONFIRMED,
              OrderStatus.IN_PREPARATION,
              OrderStatus.READY,
              OrderStatus.SERVED,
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

  // 4. Update Kitchen Preparation Status (KDS)
  async updateOrderStatus(orderId: string, status: OrderStatus, actorUserId?: string) {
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
                recipe: {
                  include: {
                    ingredients: {
                      include: { ingredient: true },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!order) throw new NotFoundException('Order not found');

    // If order reaches READY or COMPLETED and hasn't had recipe ingredients deducted yet,
    // deduct actual recipe ingredients from Kitchen Store!
    if (
      (status === OrderStatus.READY || status === OrderStatus.SERVED || status === OrderStatus.COMPLETED) &&
      order.status !== OrderStatus.READY &&
      order.status !== OrderStatus.SERVED &&
      order.status !== OrderStatus.COMPLETED
    ) {
      const kitchenStore = await this.prisma.inventoryLocation.findUnique({
        where: { type: LocationType.KITCHEN_STORE },
      });

      if (kitchenStore) {
        await this.prisma.$transaction(async (tx) => {
          for (const itm of order.items) {
            // Guard against double deduction if item was already deducted previously
            if (
              itm.status === ItemPrepStatus.READY ||
              itm.status === ItemPrepStatus.SERVED ||
              itm.status === ItemPrepStatus.CANCELLED
            ) {
              continue;
            }

            // Recipe-based meal production deduction
            if (!itm.menuItem.isDirectSale && itm.menuItem.recipe) {
              const portionQty = itm.quantity;

              for (const ri of itm.menuItem.recipe.ingredients) {
                const totalGramsNeeded = Number(ri.quantity) * portionQty;
                const unitCost = ri.ingredient.currentCostPerBaseUnit;

                // Deduct from Kitchen Store balance
                await tx.inventoryBalance.updateMany({
                  where: {
                    locationId: kitchenStore.id,
                    ingredientId: ri.ingredientId,
                  },
                  data: { quantity: { decrement: totalGramsNeeded } },
                });

                // Record in immutable transaction ledger
                await tx.inventoryTransaction.create({
                  data: {
                    transactionType: InventoryTransactionType.PRODUCTION_CONSUMPTION,
                    sourceLocationId: kitchenStore.id,
                    ingredientId: ri.ingredientId,
                    quantity: totalGramsNeeded,
                    unitCost,
                    totalCost: new Prisma.Decimal(totalGramsNeeded).mul(unitCost),
                    referenceId: order.orderNumber,
                    reason: `Kitchen Production for Order ${order.orderNumber}: ${itm.menuItem.name} x${portionQty}`,
                    userId: resolvedUserId,
                  },
                });
              }
            } else if (itm.menuItem.isDirectSale && itm.menuItem.directIngredientId) {
              // Direct beverage / retail stock deduction from Kitchen Store
              const directQty = itm.quantity;
              const directIng = await tx.ingredient.findUnique({
                where: { id: itm.menuItem.directIngredientId },
              });

              if (directIng) {
                await tx.inventoryBalance.updateMany({
                  where: {
                    locationId: kitchenStore.id,
                    ingredientId: itm.menuItem.directIngredientId,
                  },
                  data: { quantity: { decrement: directQty } },
                });

                await tx.inventoryTransaction.create({
                  data: {
                    transactionType: InventoryTransactionType.DIRECT_SALE_DEDUCT,
                    sourceLocationId: kitchenStore.id,
                    ingredientId: itm.menuItem.directIngredientId,
                    quantity: directQty,
                    unitCost: directIng.currentCostPerBaseUnit,
                    totalCost: new Prisma.Decimal(directQty).mul(directIng.currentCostPerBaseUnit),
                    referenceId: order.orderNumber,
                    reason: `Direct Retail Sale for Order ${order.orderNumber}: ${itm.menuItem.name} x${directQty}`,
                    userId: resolvedUserId,
                  },
                });
              }
            }

            // Real Add-on ingredient stock deduction from Kitchen Store
            const itmAddons = (itm.selectedAddons as any[]) || [];
            if (Array.isArray(itmAddons) && itmAddons.length > 0) {
              const portionQty = itm.quantity;
              for (const addon of itmAddons) {
                if (addon.ingredientId && Number(addon.quantity) > 0) {
                  const totalAddonGrams = Number(addon.quantity) * portionQty;
                  const addonIng = await tx.ingredient.findUnique({
                    where: { id: addon.ingredientId },
                  });
                  const unitCost = addonIng ? addonIng.currentCostPerBaseUnit : new Prisma.Decimal(0);

                  // Deduct from Kitchen Store balance
                  await tx.inventoryBalance.updateMany({
                    where: {
                      locationId: kitchenStore.id,
                      ingredientId: addon.ingredientId,
                    },
                    data: { quantity: { decrement: totalAddonGrams } },
                  });

                  // Record in immutable transaction ledger
                  await tx.inventoryTransaction.create({
                    data: {
                      transactionType: InventoryTransactionType.PRODUCTION_CONSUMPTION,
                      sourceLocationId: kitchenStore.id,
                      ingredientId: addon.ingredientId,
                      quantity: totalAddonGrams,
                      unitCost,
                      totalCost: new Prisma.Decimal(totalAddonGrams).mul(unitCost),
                      referenceId: order.orderNumber,
                      reason: `Add-on Production for Order ${order.orderNumber}: ${addon.name} for ${itm.menuItem.name} x${portionQty}`,
                      userId: resolvedUserId,
                    },
                  });
                }
              }
            }

            // Mark this specific item as READY so subsequent rounds will not double deduct it
            await tx.orderItem.update({
              where: { id: itm.id },
              data: { status: ItemPrepStatus.READY },
            });
          }
        });
      }
    }

    // Automatic Wastage Logging when cancelling an in-prep or ready order (BUG-038)
    if (status === OrderStatus.CANCELLED && (order.status === OrderStatus.IN_PREPARATION || order.status === OrderStatus.READY)) {
      const kitchenStore = await this.prisma.inventoryLocation.findUnique({
        where: { type: LocationType.KITCHEN_STORE },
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
                    transactionType: InventoryTransactionType.WASTAGE,
                    sourceLocationId: kitchenStore.id,
                    ingredientId: ri.ingredientId,
                    quantity: totalGramsNeeded,
                    unitCost,
                    totalCost: new Prisma.Decimal(totalGramsNeeded).mul(unitCost),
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

    // Auto-release dining table when order is cancelled or completed (BUG-011)
    if (order.tableId && (status === OrderStatus.CANCELLED || status === OrderStatus.COMPLETED)) {
      const otherActiveOrders = await this.prisma.order.findFirst({
        where: {
          tableId: order.tableId,
          id: { not: orderId },
          status: { in: [OrderStatus.CONFIRMED, OrderStatus.IN_PREPARATION, OrderStatus.READY, OrderStatus.SERVED] },
        },
      });

      if (!otherActiveOrders) {
        await this.prisma.diningTable.update({
          where: { id: order.tableId },
          data: { status: TableStatus.AVAILABLE },
        });

        const allTables = await this.prisma.diningTable.findMany({
          orderBy: { tableNumber: 'asc' },
          include: {
            orders: {
              where: {
                status: { in: ['CONFIRMED', 'IN_PREPARATION', 'READY', 'SERVED'] },
                paymentStatus: { not: PaymentStatus.PAID },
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

  // 5. Process Payment (Split payment, Cash, Card, Mobile Pay)
  async recordPayment(orderId: string, data: {
    amount: number;
    paymentMethod: PaymentMethod;
    transactionRef?: string;
  }) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { payments: true },
    });
    if (!order) throw new NotFoundException('Order not found');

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

    const updatedOrder = await this.prisma.order.update({
      where: { id: orderId },
      data: {
        paymentStatus: isFullyPaid ? PaymentStatus.PAID : PaymentStatus.PARTIALLY_PAID,
        status: isFullyPaid ? OrderStatus.COMPLETED : order.status,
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
      // Clear the table seat immediately upon bill settlement
      await this.prisma.diningTable.update({
        where: { id: updatedOrder.tableId },
        data: { status: TableStatus.AVAILABLE },
      });

      const allTables = await this.prisma.diningTable.findMany({
        orderBy: { tableNumber: 'asc' },
        include: {
          orders: {
            where: {
              status: { in: ['CONFIRMED', 'IN_PREPARATION', 'READY', 'SERVED'] },
              paymentStatus: { not: PaymentStatus.PAID },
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

  // 5b. Append additional items to an existing open order (e.g. extra drinks/food rounds)
  async appendItemsToOrder(
    orderId: string,
    data: {
      cashierId?: string;
      notes?: string;
      items: {
        menuItemId: string;
        quantity: number;
        specialInstructions?: string;
        selectedAddonIds?: string[];
        selectedAddons?: any[];
      }[];
    },
  ) {
    // Deduplication check for append-items (4-second window)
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

  private async executeAppendItemsToOrder(
    orderId: string,
    data: {
      cashierId?: string;
      notes?: string;
      items: {
        menuItemId: string;
        quantity: number;
        specialInstructions?: string;
        selectedAddonIds?: string[];
        selectedAddons?: any[];
      }[];
    },
  ) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { items: true },
    });
    if (!order) throw new NotFoundException('Order not found');
    if (order.paymentStatus === PaymentStatus.PAID) {
      throw new BadRequestException('Cannot append items to an already settled order.');
    }

    const itemIds = data.items.map((i) => i.menuItemId);
    const menuItems = await this.prisma.menuItem.findMany({
      where: { id: { in: itemIds } },
      include: {
        recipe: { include: { ingredients: { include: { ingredient: true } } } },
        directIngredient: true,
      },
    });

    // Fetch referenced addons
    const allAddonIds: string[] = [];
    for (const itm of data.items) {
      if (Array.isArray(itm.selectedAddonIds)) {
        allAddonIds.push(...itm.selectedAddonIds);
      }
      if (Array.isArray(itm.selectedAddons)) {
        for (const a of itm.selectedAddons) {
          if (a?.id) allAddonIds.push(a.id);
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
      if (!mi) continue;

      // Resolve selected addons
      const selectedAddonsSnapshot: any[] = [];
      let addonsPriceTotal = 0;
      let addonsCostTotal = 0;

      const itemAddonIds = [
        ...(cartItem.selectedAddonIds || []),
        ...(cartItem.selectedAddons?.map((a: any) => a.id) || []),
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
      const tipPerItem = Number((cartItem as any).tip || 0);
      const lineSubtotal = unitPrice * cartItem.quantity;
      const lineTip = tipPerItem * cartItem.quantity;
      addedSubtotal += lineSubtotal;
      addedTip += lineTip;

      let costPerPortion = 0;
      if (mi.isDirectSale && mi.directIngredient) {
        costPerPortion = Number(mi.directIngredient.currentCostPerBaseUnit);
      } else if (mi.recipe) {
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
          status: ItemPrepStatus.PENDING,
          costAtSale: Number(costPerPortion.toFixed(4)),
          selectedAddons: selectedAddonsSnapshot.length > 0 ? selectedAddonsSnapshot : undefined,
        },
      });
    }

    // Deduct direct retail items right away if any
    const kitchenStore = await this.prisma.inventoryLocation.findUnique({
      where: { type: LocationType.KITCHEN_STORE },
    });

    // Ensure a valid userId for direct inventory logs
    let validUserId = isUuid(data.cashierId) ? data.cashierId : null;
    if (validUserId) {
      try {
        const userExists = await this.prisma.user.findUnique({ where: { id: validUserId } });
        if (!userExists) validUserId = null;
      } catch (_) {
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
                transactionType: InventoryTransactionType.DIRECT_SALE_DEDUCT,
                sourceLocationId: kitchenStore.id,
                ingredientId: ingId,
                quantity: qty,
                unitCost,
                totalCost: new Prisma.Decimal(qty).mul(unitCost),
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
    const newTip = Number((order as any).tip || 0) + addedTip;
    const discount = Number(order.discount || 0);
    const taxable = Math.max(0, newSubtotal - discount);
    // Menu prices already include tax (tax-inclusive): do not add extra tax on top
    const newTax = taxable > 0 ? Number(((taxable * 0.15) / 1.15).toFixed(2)) : 0;
    const newTotal = taxable + newTip;

    const orderUpdatePayload: any = {
      subtotal: newSubtotal,
      tip: newTip,
      tax: newTax,
      totalAmount: newTotal,
      status: order.status === OrderStatus.DRAFT_NOTE ? OrderStatus.DRAFT_NOTE : OrderStatus.CONFIRMED,
    };
    if (data.notes) {
      orderUpdatePayload.notes = (order as any).notes
        ? `${(order as any).notes} | ${data.notes}`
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
    } catch (updateErr: any) {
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
          data: { status: TableStatus.OCCUPIED },
        });
        const allTables = await this.prisma.diningTable.findMany({
          orderBy: { tableNumber: 'asc' },
          include: {
            orders: {
              where: {
                status: { in: ['DRAFT_NOTE', 'CONFIRMED', 'IN_PREPARATION', 'READY', 'SERVED'] },
                paymentStatus: { not: PaymentStatus.PAID },
              },
              select: { id: true, orderNumber: true, totalAmount: true, status: true, paymentStatus: true },
            },
          },
        });
        this.eventsGateway.broadcastTablesUpdated(allTables);
      } catch (_) {}
    }

    if (order.status === OrderStatus.DRAFT_NOTE) {
      this.eventsGateway.broadcastWaiterNote(updated);
    } else {
      this.eventsGateway.broadcastOrderConfirmed(updated);
    }
    this.eventsGateway.broadcastOrderUpdated(updated);
    return updated;
  }

  // 6. Get Active Orders (Filterable by status e.g. for KDS or Cashier)
  async getOrders(params?: {
    statuses?: OrderStatus[];
    tableId?: string;
    waiterId?: string;
    limit?: number;
  }) {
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

  // 7. Get Waiter Draft Slips for Cashier Screen
  async getWaiterDraftSlips() {
    return this.prisma.order.findMany({
      where: { status: OrderStatus.DRAFT_NOTE },
      include: {
        table: true,
        waiter: { select: { id: true, name: true, avatarUrl: true } },
        items: { include: { menuItem: true } },
      },
      orderBy: { createdAt: 'asc' },
    });
  }
}
