import { Prisma } from '@prisma/client';
type LineWithUnits = {
    quantity: unknown;
    unit: {
        baseMultiplier: unknown;
    };
    ingredient: {
        currentCostPerBaseUnit: unknown;
        baseUnit: {
            baseMultiplier: unknown;
        };
    };
};
export declare function recipeLineCost(line: LineWithUnits): number;
export declare function moveRecipesToUnit(tx: Prisma.TransactionClient, ingredientId: string, oldUnitId: string, newUnitId: string): Promise<void>;
export {};
