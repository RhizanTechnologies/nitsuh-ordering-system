"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.recipeLineCost = recipeLineCost;
exports.productCost = productCost;
exports.recipeStockUse = recipeStockUse;
exports.moveRecipesToUnit = moveRecipesToUnit;
function recipeLineCost(line) {
    const from = Number(line.unit.baseMultiplier) || 1;
    const to = Number(line.ingredient.baseUnit.baseMultiplier) || 1;
    return Number(line.ingredient.currentCostPerBaseUnit) * Number(line.quantity) * (from / to);
}
function productCost(product) {
    if (product.isDirectSale && product.directIngredient) {
        return Number(product.directIngredient.currentCostPerBaseUnit);
    }
    const total = (product.recipe?.ingredients || []).reduce((sum, line) => sum + recipeLineCost(line), 0);
    return total / Math.max(1, Number(product.recipe?.yieldPortions) || 1);
}
function recipeStockUse(product, portions) {
    if (product.isDirectSale) {
        if (!product.directIngredientId || !product.directIngredient)
            return [];
        return [
            {
                ingredientId: product.directIngredientId,
                quantity: portions,
                unitCost: product.directIngredient.currentCostPerBaseUnit,
                isResell: true,
            },
        ];
    }
    const yieldPortions = Math.max(1, Number(product.recipe?.yieldPortions) || 1);
    return (product.recipe?.ingredients || [])
        .map((line) => {
        const from = Number(line.unit.baseMultiplier) || 1;
        const to = Number(line.ingredient.baseUnit.baseMultiplier) || 1;
        return {
            ingredientId: line.ingredientId,
            quantity: Number((((Number(line.quantity) * (from / to)) / yieldPortions) * portions).toFixed(4)),
            unitCost: line.ingredient.currentCostPerBaseUnit,
            isResell: false,
        };
    })
        .filter((use) => use.quantity > 0);
}
async function moveRecipesToUnit(tx, ingredientId, oldUnitId, newUnitId) {
    await tx.$executeRaw `
    UPDATE "RecipeIngredient" r
    SET "unitId" = n.id,
        "quantity" = CASE WHEN o."type" = n."type"
          THEN r."quantity" * o."baseMultiplier" / n."baseMultiplier" ELSE r."quantity" END
    FROM "Unit" o, "Unit" n
    WHERE r."ingredientId" = ${ingredientId} AND o.id = r."unitId" AND n.id = ${newUnitId} AND o.id <> n.id
      AND (o."type" <> n."type"
        OR ROUND(r."quantity" * o."baseMultiplier" / n."baseMultiplier", 4)
           = r."quantity" * o."baseMultiplier" / n."baseMultiplier")`;
    await tx.$executeRaw `
    UPDATE "MenuItemAddon" a
    SET "unitId" = n.id,
        "quantity" = CASE WHEN o."type" = n."type"
          THEN a."quantity" * o."baseMultiplier" / n."baseMultiplier" ELSE a."quantity" END
    FROM "Unit" o, "Unit" n
    WHERE a."ingredientId" = ${ingredientId} AND o.id = ${oldUnitId} AND n.id = ${newUnitId}`;
}
//# sourceMappingURL=recipe-units.js.map