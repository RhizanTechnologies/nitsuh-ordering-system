import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { InventoryTransactionType, LocationType } from '@cafe/shared-types';
import { PrismaService } from '../prisma.service';
import { EventsGateway } from '../events/events.gateway';
import { InventoryService } from './inventory.service';

type Actor = { id: string; role: string };

export type ResellSetup = {
  /** Existing stock item; leave empty to create one named after the product */
  ingredientId?: string;
  buyingPrice: number;
  sellingPrice: number;
  /** Counted amounts; leave out the ones that did not change, so a sale in between is not overwritten */
  mainQty?: number;
  kitchenQty?: number;
};

export type ResellDelivery = { store: LocationType; quantity: number; buyingPrice?: number };

const MAX = 9_999_999;

/** Reads a number typed by staff; empty text must not count as 0. */
function amount(value: unknown, label: string, min = 0): number {
  const n = value === null || value === '' ? NaN : Number(value);
  if (!Number.isFinite(n) || n < min || n > MAX) {
    throw new BadRequestException(`${label} is not a valid number.`);
  }
  return n;
}

/** Things bought ready-made and sold as they are (water, soft drinks): one sale takes one piece from stock. */
@Injectable()
export class ResellService {
  constructor(
    private prisma: PrismaService,
    private eventsGateway: EventsGateway,
    private inventoryService: InventoryService,
  ) {}

  private assertAllowed(actor: Actor) {
    // This also changes the menu price
    if (actor.role !== 'OWNER' && actor.role !== 'MANAGER') {
      throw new ForbiddenException('Only the Owner or Manager can change resell items.');
    }
  }

  async setup(menuItemId: string, data: ResellSetup, actor: Actor) {
    this.assertAllowed(actor);
    const buyingPrice = amount(data.buyingPrice, 'Buying price');
    const sellingPrice = amount(data.sellingPrice, 'Selling price', 0.01);
    const counts = [
      { type: LocationType.MAIN_STORE, qty: data.mainQty },
      { type: LocationType.KITCHEN_STORE, qty: data.kitchenQty },
    ]
      .filter((c) => c.qty !== undefined)
      .map((c) => ({ type: c.type, qty: amount(c.qty, 'Amount in stock') }));

    const ingredientId = await this.prisma.$transaction(async (tx) => {
      const product = await tx.menuItem.findUnique({ where: { id: menuItemId } });
      if (!product) throw new NotFoundException('Menu item not found');

      let stockId = data.ingredientId;
      if (stockId) {
        const stock = await tx.ingredient.findUnique({ where: { id: stockId } });
        if (!stock || !stock.isActive) throw new NotFoundException('Stock item not found');
        await tx.ingredient.update({ where: { id: stockId }, data: { currentCostPerBaseUnit: buyingPrice } });
      } else {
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

    // Bottles are always counted, even if the stock item was marked as not countable before
    const meta = (await this.inventoryService.getIngredientMetaMap()).get(ingredientId);
    if (meta?.isCountable === false) {
      await this.inventoryService.setIngredientMeta(ingredientId, { isCountable: true }, actor.id);
    }
    this.eventsGateway.broadcastInventoryUpdated();
    return { success: true, ingredientId };
  }

  private async setCount(
    tx: Prisma.TransactionClient,
    ingredientId: string,
    type: LocationType,
    qty: number,
    unitCost: number,
    actor: Actor,
  ) {
    const store = await tx.inventoryLocation.findUniqueOrThrow({ where: { type } });
    const key = { locationId_ingredientId: { locationId: store.id, ingredientId } };
    const before = Number((await tx.inventoryBalance.findUnique({ where: key }))?.quantity || 0);
    const change = Number((qty - before).toFixed(4));
    if (change === 0) return;
    // Same rule as every other stock correction
    if (change < 0 && actor.role !== 'OWNER') {
      throw new ForbiddenException('Only the Owner can lower a stock amount. Record spoiled items under Wastage.');
    }
    await tx.inventoryBalance.upsert({
      where: key,
      update: { quantity: qty },
      create: { locationId: store.id, ingredientId, quantity: qty },
    });
    await tx.inventoryTransaction.create({
      data: {
        transactionType: InventoryTransactionType.ADJUSTMENT,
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

  async receive(menuItemId: string, data: ResellDelivery, actor: Actor) {
    this.assertAllowed(actor);
    if (data.store !== LocationType.MAIN_STORE && data.store !== LocationType.KITCHEN_STORE) {
      throw new BadRequestException('Choose the store that received the delivery.');
    }
    const quantity = amount(data.quantity, 'Quantity', 0.0001);
    const newPrice = data.buyingPrice === undefined ? undefined : amount(data.buyingPrice, 'Buying price');

    await this.prisma.$transaction(async (tx) => {
      const product = await tx.menuItem.findUnique({ where: { id: menuItemId }, include: { directIngredient: true } });
      if (!product?.directIngredient) throw new BadRequestException('Set up this resell item first.');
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
          transactionType: InventoryTransactionType.PURCHASE_RECEIPT,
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
}
