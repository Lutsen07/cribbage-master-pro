import { HEROES, SPAR_COST, SPAR_XP } from "./data.js";
import { addBonus, emptyBonus } from "./battle.js";
import { canAfford } from "./economy.js";

export function xpToAdvance(level) {
  return 50 + (level - 1) * 45;
}

export function heroDef(id) {
  return HEROES.find((h) => h.id === id) || null;
}

export function addHeroXp(hero, amount) {
  let xp = hero.xp + Math.max(0, amount);
  let level = hero.level;
  const ups = [];
  let guard = 0;
  while (level < 20 && xp >= xpToAdvance(level) && guard++ < 30) {
    xp -= xpToAdvance(level);
    level += 1;
    ups.push(level);
  }
  return { hero: { ...hero, xp, level }, ups };
}

/** Bonuses from level, unlocked skills, and equipped gear. */
export function heroBonuses(hero, recipes = []) {
  const bonus = emptyBonus();
  if (!hero) return bonus;
  bonus.atk += 0.012 * hero.level;
  bonus.def += 0.008 * hero.level;
  const def = heroDef(hero.defId || hero.id);
  if (def) {
    for (const skill of def.skills) {
      if (hero.level >= skill.level) addBonus(bonus, skill.bonus);
    }
  }
  for (const slot of ["weapon", "armor", "trinket"]) {
    const gear = hero.gear?.[slot];
    if (!gear) continue;
    const recipe = recipes.find((r) => r.id === gear.itemId);
    if (recipe) addBonus(bonus, recipe.bonus);
  }
  return bonus;
}

export function unlockedSkills(hero) {
  const def = heroDef(hero.defId || hero.id);
  if (!def) return [];
  return def.skills.map((skill) => ({
    ...skill,
    unlocked: hero.level >= skill.level,
  }));
}

export function summonHero(state, defId) {
  const def = heroDef(defId);
  if (!def) return { ok: false, error: "Unknown captain." };
  if (state.heroes.some((h) => h.defId === defId || h.id === defId)) {
    return { ok: false, error: `${def.name} already serves Stonehold.` };
  }
  const lack = canAfford(state.resources, def.cost);
  if (lack) return { ok: false, error: `Not enough ${lack}.` };
  for (const [k, v] of Object.entries(def.cost)) state.resources[k] -= v;
  state.heroes.push({
    id: def.id,
    defId: def.id,
    level: 1,
    xp: 0,
    gear: { weapon: null, armor: null, trinket: null },
  });
  return { ok: true };
}

export function sparHero(state, heroId) {
  const hero = state.heroes.find((h) => h.id === heroId);
  if (!hero) return { ok: false, error: "No such captain." };
  if (hero.level >= 20) return { ok: false, error: "This captain has mastered the yard." };
  const lack = canAfford(state.resources, SPAR_COST);
  if (lack) return { ok: false, error: `Not enough ${lack}.` };
  for (const [k, v] of Object.entries(SPAR_COST)) state.resources[k] -= v;
  const result = addHeroXp(hero, SPAR_XP);
  const idx = state.heroes.findIndex((h) => h.id === heroId);
  state.heroes[idx] = { ...state.heroes[idx], ...result.hero };
  return { ok: true, ups: result.ups, xp: SPAR_XP };
}
