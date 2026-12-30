/** Price of one recipe unit, e.g. flour priced per kg but used in grams. */
export function recipeUnitCost(line: any): number {
  const from = Number(line.unit?.baseMultiplier) || 1;
  const to = Number(line.ingredient?.baseUnit?.baseMultiplier) || 1;
  return Number(line.ingredient?.currentCostPerBaseUnit || 0) * (from / to);
}
