import { Prisma } from '@prisma/client';

type LineWithUnits = {
  quantity: unknown;
  unit: { baseMultiplier: unknown };
  ingredient: { currentCostPerBaseUnit: unknown; baseUnit: { baseMultiplier: unknown } };
};

/** Cost of one recipe line, e.g. 300 g of flour priced per kg. */
export function recipeLineCost(line: LineWithUnits): number {
  const from = Number(line.unit.baseMultiplier) || 1;
  const to = Number(line.ingredient.baseUnit.baseMultiplier) || 1;
  return Number(line.ingredient.currentCostPerBaseUnit) * Number(line.quantity) * (from / to);
}

/**
 * Moves every recipe and add-on that uses this stock item to its new unit.
 * Same kind of unit (g to kg): the number is converted, so the real amount stays the same.
 * Different kind (pcs to g): there is no conversion, so the number stays and staff must review it.
 */
export async function moveRecipesToUnit(
  tx: Prisma.TransactionClient,
  ingredientId: string,
  oldUnitId: string,
  newUnitId: string,
) {
  // Amounts too small for 4 decimals keep their unit; stock deduction still converts them correctly
  await tx.$executeRaw`
    UPDATE "RecipeIngredient" r
    SET "unitId" = n.id,
        "quantity" = CASE WHEN o."type" = n."type"
          THEN r."quantity" * o."baseMultiplier" / n."baseMultiplier" ELSE r."quantity" END
    FROM "Unit" o, "Unit" n
    WHERE r."ingredientId" = ${ingredientId} AND o.id = r."unitId" AND n.id = ${newUnitId} AND o.id <> n.id
      AND (o."type" <> n."type"
        OR ROUND(r."quantity" * o."baseMultiplier" / n."baseMultiplier", 4)
           = r."quantity" * o."baseMultiplier" / n."baseMultiplier")`;
  // Add-on amounts are always counted in the stock item's own unit
  await tx.$executeRaw`
    UPDATE "MenuItemAddon" a
    SET "unitId" = n.id,
        "quantity" = CASE WHEN o."type" = n."type"
          THEN a."quantity" * o."baseMultiplier" / n."baseMultiplier" ELSE a."quantity" END
    FROM "Unit" o, "Unit" n
    WHERE a."ingredientId" = ${ingredientId} AND o.id = ${oldUnitId} AND n.id = ${newUnitId}`;
}
