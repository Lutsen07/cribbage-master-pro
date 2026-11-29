import { RECIPES } from "./data.js";
import { canAfford } from "./economy.js";

export function recipeById(id) {
  return RECIPES.find((r) => r.id === id) || null;
}

export function craftItem(state, recipeId) {
  const recipe = recipeById(recipeId);
  if (!recipe) return { ok: false, error: "Unknown piece." };
  const forge = state.buildings.forge?.level || 0;
  if (forge < 1) return { ok: false, error: "Build the Forge first." };
  if (forge < recipe.forge) {
    return { ok: false, error: `Requires Forge level ${recipe.forge}.` };
  }
  const lack = canAfford(state.resources, recipe.cost);
  if (lack) return { ok: false, error: `Not enough ${lack}.` };
  for (const [k, v] of Object.entries(recipe.cost)) state.resources[k] -= v;
  const item = { uid: state.nextId++, itemId: recipe.id };
  state.inventory.push(item);
  state.stats.crafted = (state.stats.crafted || 0) + 1;
  return { ok: true, item };
}

export function equipItem(state, heroId, uid) {
  const hero = state.heroes.find((h) => h.id === heroId);
  if (!hero) return { ok: false, error: "No such captain." };
  const idx = state.inventory.findIndex((it) => it.uid === uid);
  if (idx < 0) return { ok: false, error: "That piece is not in the armory." };
  const item = state.inventory[idx];
  const recipe = recipeById(item.itemId);
  if (!recipe) return { ok: false, error: "Unknown piece." };
  const slot = recipe.slot;
  const previous = hero.gear[slot];
  if (previous) state.inventory.push(previous);
  hero.gear[slot] = { uid: item.uid, itemId: item.itemId };
  state.inventory.splice(idx, 1);
  return { ok: true, slot, itemId: item.itemId };
}

export function unequipItem(state, heroId, slot) {
  const hero = state.heroes.find((h) => h.id === heroId);
  if (!hero) return { ok: false, error: "No such captain." };
  const previous = hero.gear[slot];
  if (!previous) return { ok: false, error: "That slot is empty." };
  hero.gear[slot] = null;
  state.inventory.push(previous);
  return { ok: true };
}
