"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.addExtraStockOnce = addExtraStockOnce;
const common_1 = require("@nestjs/common");
const EXTRA_SKU = 'ING-EXTRA';
const FOOD_CATEGORIES = [
    'breakfast',
    'fasting menu (food)',
    'pizza',
    'burgers',
    'club sandwiches & sandwiches',
    'wraps',
    'chicken',
    'salads',
    'pasta',
    'desserts',
    'desserts (per kg)',
];
const plainName = (name) => name.split('/')[0].trim().toLowerCase();
const logger = new common_1.Logger('AddExtraStock');
async function addExtraStockOnce(prisma) {
    if (process.env.VERCEL_ENV !== 'production')
        return;
    try {
        if (await prisma.ingredient.findUnique({ where: { sku: EXTRA_SKU }, select: { id: true } }))
            return;
        await prisma.$transaction(addExtraStock, { maxWait: 10_000, timeout: 50_000 });
    }
    catch (err) {
        logger.error(`Extra was not added: ${err?.message}`);
    }
}
async function addExtraStock(tx) {
    const pieces = await tx.unit.findUniqueOrThrow({ where: { symbol: 'pcs' } });
    const owner = await tx.user.findFirstOrThrow({ where: { role: 'OWNER' }, orderBy: { createdAt: 'asc' } });
    const locations = await tx.inventoryLocation.findMany({ select: { id: true } });
    const extra = await tx.ingredient.create({
        data: {
            sku: EXTRA_SKU,
            name: 'Extra / ተጨማሪ',
            category: 'General',
            baseUnitId: pieces.id,
            currentCostPerBaseUnit: 1,
            reorderThresholdMain: 0,
            reorderThresholdKitchen: 0,
            balances: { create: locations.map((l) => ({ locationId: l.id })) },
        },
    });
    await tx.auditLog.create({
        data: {
            userId: owner.id,
            action: 'META_UPDATED',
            entityName: 'INGREDIENT_META',
            entityId: extra.id,
            reason: 'Extra is a cost adjustment, not counted stock',
            newValue: { isCountable: false, manualLowStockFlag: false },
        },
    });
    const categories = await tx.category.findMany({ select: { id: true, name: true } });
    const foodCategoryIds = categories.filter((c) => FOOD_CATEGORIES.includes(plainName(c.name))).map((c) => c.id);
    const dishes = await tx.menuItem.findMany({
        where: { categoryId: { in: foodCategoryIds } },
        select: { id: true, recipe: { select: { id: true } } },
    });
    const withoutRecipe = dishes.filter((d) => !d.recipe).map((d) => ({ menuItemId: d.id }));
    await tx.recipe.createMany({ data: withoutRecipe });
    const recipes = await tx.recipe.findMany({
        where: { menuItemId: { in: dishes.map((d) => d.id) } },
        select: { id: true },
    });
    await tx.recipeIngredient.createMany({
        data: recipes.map((r) => ({ recipeId: r.id, ingredientId: extra.id, quantity: 1, unitId: pieces.id })),
    });
    logger.log(`Extra added to ${recipes.length} food recipes.`);
}
//# sourceMappingURL=add-extra-stock.js.map