import { COUNTER, TROOP_KEYS, UNITS } from "./data.js";
import { clamp, mulberry32, sumTroops } from "./util.js";

export function emptyBonus() {
  return { atk: 0, def: 0, hp: 0, siege: 0, unit: {} };
}

export function addBonus(target, extra) {
  if (!extra) return target;
  target.atk += extra.atk || 0;
  target.def += extra.def || 0;
  target.hp += extra.hp || 0;
  target.siege += extra.siege || 0;
  target.drakePower = (target.drakePower || 0) + (extra.drakePower || 0);
  if (extra.unit) {
    for (const [k, v] of Object.entries(extra.unit)) {
      target.unit[k] = (target.unit[k] || 0) + v;
    }
  }
  return target;
}

export function counterOf(attacker, defender) {
  return COUNTER[attacker]?.[defender] ?? 1;
}

/**
 * Effective strength of `own` against `enemy`.
 * opts.wallLevel adds wall strength (defender).
 * opts.attackingWall blunts armies that brought no catapults and
 * adds catapult power against the wall.
 */
export function sidePower(own, enemy, bonus = emptyBonus(), opts = {}) {
  let enemyTotal = 0;
  for (const t of TROOP_KEYS) enemyTotal += ownCount(enemy, t);
  let power = 0;
  for (const t of TROOP_KEYS) {
    const n = ownCount(own, t);
    if (n <= 0) continue;
    let mult = 1;
    if (enemyTotal > 0) {
      mult = 0;
      for (const e of TROOP_KEYS) {
        const c = ownCount(enemy, e);
        if (c <= 0) continue;
        mult += (c / enemyTotal) * counterOf(t, e);
      }
    }
    const unitBoost = 1 + (bonus.unit?.[t] || 0);
    power += n * (UNITS[t].power || 1) * mult * unitBoost;
  }
  power *= 1 + (bonus.atk || 0) + 0.5 * (bonus.def || 0) + 0.35 * (bonus.hp || 0);
  if (opts.wallLevel > 0) power += opts.wallLevel * 65;
  if (opts.attackingWall > 0) {
    const cats = ownCount(own, "catapult");
    power += cats * 48 * (1 + (bonus.siege || 0));
    if (cats <= 0) power *= 0.7;
  }
  return power;
}

function ownCount(troops, key) {
  return Math.max(0, Math.floor(Number(troops?.[key]) || 0));
}

function largestType(troops) {
  let best = null;
  let n = 0;
  for (const t of TROOP_KEYS) {
    const c = ownCount(troops, t);
    if (c > n) {
      best = t;
      n = c;
    }
  }
  return best;
}

export function battleNarrative(attackerTroops, defenderTroops, win, wallLevel, wallDamage) {
  const cats = ownCount(attackerTroops, "catapult");
  if (wallLevel > 0 && cats > 0 && wallDamage >= wallLevel * 25) {
    return "Catapults hammered the walls.";
  }
  const atk = largestType(attackerTroops);
  const def = largestType(defenderTroops);
  if (atk && def) {
    const adv = counterOf(atk, def);
    if (adv >= 1.3) {
      return `${UNITS[atk].plural} beat ${UNITS[def].plural.toLowerCase()}, and it showed.`;
    }
    const back = counterOf(def, atk);
    if (back >= 1.3) {
      return `${UNITS[def].plural} had the advantage against the ${UNITS[atk].plural.toLowerCase()}.`;
    }
  }
  if (wallLevel > 0 && cats === 0) {
    return win
      ? "The walls cracked, but the yard was taken."
      : "The walls held. Siege engines would have mattered.";
  }
  return win
    ? "The line held together and carried the field."
    : "The line broke before the day was won.";
}

function lossFraction(ownPower, enemyPower, won) {
  const total = ownPower + enemyPower;
  if (total <= 0) return 1;
  let frac = enemyPower / total;
  frac *= won ? 0.62 : 1.05;
  if (!won && ownPower < enemyPower * 0.55) frac = 1;
  return clamp(frac, 0, 1);
}

export function applyLossFraction(troops, frac) {
  const losses = {};
  for (const t of TROOP_KEYS) {
    const n = ownCount(troops, t);
    if (n <= 0) continue;
    losses[t] = Math.min(n, Math.round(n * frac));
  }
  return losses;
}

export function survivorsFrom(troops, losses) {
  const survivors = {};
  for (const t of TROOP_KEYS) {
    const n = ownCount(troops, t);
    if (n <= 0 && !losses[t]) continue;
    survivors[t] = Math.max(0, n - (losses[t] || 0));
  }
  return survivors;
}

function ensureOneSurvivor(troops, survivors) {
  if (sumTroops(survivors) > 0) return survivors;
  const best = largestType(troops);
  if (!best) return survivors;
  survivors[best] = 1;
  return survivors;
}

function syncLosses(troops, survivors) {
  const losses = {};
  for (const t of TROOP_KEYS) {
    const n = ownCount(troops, t);
    if (n <= 0) continue;
    losses[t] = Math.max(0, n - (survivors[t] || 0));
  }
  return losses;
}

/**
 * Resolve a fight. `win` is true when the attacker carries the field.
 * A small seeded swing (±3%) never overturns a real counter advantage.
 */
export function resolveBattle(input) {
  const attackerTroops = input.attackerTroops || {};
  const defenderTroops = input.defenderTroops || {};
  const attackerBonus = input.attackerBonus || emptyBonus();
  const defenderBonus = input.defenderBonus || emptyBonus();
  const wallLevel = Math.max(0, input.wallLevel || 0);
  const seed = input.seed ?? 1;
  const rng = mulberry32(seed);

  const aPow = sidePower(attackerTroops, defenderTroops, attackerBonus, {
    attackingWall: wallLevel,
  });
  const dPow = sidePower(defenderTroops, attackerTroops, defenderBonus, {
    wallLevel,
  });

  const swingA = 0.97 + rng() * 0.06;
  const swingD = 0.97 + rng() * 0.06;
  const aScore = aPow * swingA;
  const dScore = dPow * swingD;
  const attackerHasTroops = sumTroops(attackerTroops) > 0;
  const win = attackerHasTroops && aScore > dScore;

  let aFrac = lossFraction(aPow, dPow, win);
  let dFrac = lossFraction(dPow, aPow, !win && sumTroops(defenderTroops) > 0 ? false : !win);
  // Defender "won" the field when the attacker did not.
  dFrac = lossFraction(dPow, aPow, !win);

  if (!attackerHasTroops) aFrac = 1;

  let attackerSurvivors = survivorsFrom(attackerTroops, applyLossFraction(attackerTroops, aFrac));
  let defenderSurvivors = survivorsFrom(defenderTroops, applyLossFraction(defenderTroops, dFrac));

  if (win) attackerSurvivors = ensureOneSurvivor(attackerTroops, attackerSurvivors);
  if (!win && sumTroops(defenderTroops) > 0) {
    defenderSurvivors = ensureOneSurvivor(defenderTroops, defenderSurvivors);
  }
  if (win && dPow < aPow * 0.45) {
    defenderSurvivors = {};
  }
  if (!win && aPow < dPow * 0.45) {
    attackerSurvivors = {};
  }

  const attackerLosses = syncLosses(attackerTroops, attackerSurvivors);
  const defenderLosses = syncLosses(defenderTroops, defenderSurvivors);

  let wallDamage = 0;
  const wallHp = wallLevel * 100;
  if (wallLevel > 0) {
    const cats = ownCount(attackerTroops, "catapult");
    const others = Math.max(0, sumTroops(attackerTroops) - cats);
    wallDamage = cats * 34 * (1 + (attackerBonus.siege || 0)) + others * 1.2;
    if (!win) wallDamage *= 0.4;
    wallDamage = Math.round(Math.min(wallHp, wallDamage));
  }

  return {
    win,
    aPow,
    dPow,
    aScore,
    dScore,
    attackerLosses,
    defenderLosses,
    attackerSurvivors,
    defenderSurvivors,
    wallLevel,
    wallDamage,
    wallHp,
    narrative: battleNarrative(attackerTroops, defenderTroops, win, wallLevel, wallDamage),
    seed,
  };
}
