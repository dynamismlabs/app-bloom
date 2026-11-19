/**
 * Bloom's food catalog: the 385 foods the hosted Bloom listed (names and
 * categories only, no pictures and no feeding or medical guidance). Custom
 * foods are logged by name and count like any other.
 */
import foods from "./foods.json";
import { foodKey } from "./fields";

export interface CatalogFood { name: string; category: string; slug: string }
export const catalog: CatalogFood[] = foods;

/** Categories in the order the screens offer them: the most common first. */
export const categoryOrder = [
  "Fruit", "Vegetable", "Grain", "Legume", "Dairy", "Egg", "Meat", "Fish", "Shellfish", "Fungi",
  "Tree Nut", "Seed", "Pseudo Grain", "Herb/Spice", "Prepared", "Condiment", "Sweetener", "Oil", "Drink", "Flower", "Insect", "Other",
];
export const CUSTOM_CATEGORY = "Custom";

const byKey = new Map(catalog.map((food) => [foodKey(food.name), food]));
/** The catalog food a name means, if it's one of the 385. */
export const catalogFood = (name: string) => byKey.get(foodKey(name));

/** Foods whose name or category contains the words, in catalog order. */
export function searchCatalog(query: string, category?: string) {
  const words = query.toLocaleLowerCase("en-US").split(/\s+/).filter(Boolean);
  return catalog.filter((food) => (!category || food.category === category)
    && words.every((word) => `${food.name} ${food.category}`.toLocaleLowerCase("en-US").includes(word)));
}
