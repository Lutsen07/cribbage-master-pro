import { SPACES, RULES, cardById } from "./data.js?v=live3-rent";
import { rentFor } from "./engine.js?v=live3-rent";

function railroadCount(state, ownerId) {
  return SPACES.filter((sp) => sp.type === "railroad" && state.props[sp.index]?.owner === ownerId).length;
}

function utilityCount(state, ownerId) {
  return SPACES.filter((sp) => sp.type === "utility" && state.props[sp.index]?.owner === ownerId).length;
}

function lastPot(state) {
  for (let i = state.log.length - 1; i >= 0; i--) {
    const m = state.log[i].match(/collected the \$(\d+) pot/);
    if (m) return Number(m[1]);
  }
  return 0;
}

export function landingMessage(state, playerId = state.currentIndex) {
  const player = state.players.find((p) => p.id === playerId) || state.players[state.currentIndex];
  if (!player) return "";
  if (state.phase === "jail" && player.inJail && state.players[state.currentIndex].id === player.id && !state.dice) {
    return "In Jail: roll doubles, pay $50, or use a card";
  }
  const index = player.position;
  const sp = SPACES[index];
  if (!sp) return "";

  if (sp.type === "go") return "Landed on GO: collect $200";
  if (sp.type === "jail") {
    return player.inJail ? "Go to Jail" : "Just Visiting Jail";
  }
  if (sp.type === "gotojail") return "Go to Jail";
  if (sp.type === "parking") {
    if (state.settings.freeParkingPot) {
      const won = lastPot(state);
      return won > 0 ? `Free Parking: collected $${won}` : "Free Parking: nothing happens";
    }
    return "Free Parking: nothing happens";
  }
  if (sp.type === "tax") return `${sp.name}: pay $${sp.tax}`;
  if (sp.type === "chance" || sp.type === "chest") {
    const deck = sp.type === "chance" ? "Chance" : "Community Chest";
    if (state.pending?.cardId) {
      const card = cardById(state.pending.cardId);
      return `${deck}: ${card.text}`;
    }
    return `${deck}: draw a card`;
  }

  const prop = state.props[index];
  if (!prop) return sp.name;
  if (prop.owner == null) return `Unowned: buy ${sp.name} for $${sp.price}`;
  if (prop.owner === player.id) return "Your own property: no rent";
  if (prop.mortgaged) return "Mortgaged: no rent due";

  const owner = state.players.find((p) => p.id === prop.owner);
  const jailNote = owner?.inJail ? " (owner is in Jail)" : "";
  if (sp.type === "railroad") {
    const count = railroadCount(state, prop.owner);
    const doubled = state.rentMultiplier === RULES.railroadChanceMultiplier;
    const rent = rentFor(state, index, 0, { railroadDouble: doubled });
    return `${sp.name}: ${count} railroad${count === 1 ? "" : "s"}, rent $${rent}${jailNote}`;
  }
  if (sp.type === "utility") {
    if (state.phase === "utilityRoll") {
      const both = utilityCount(state, prop.owner) === 2;
      const mult = state.pending?.tenTimes ? RULES.utilityChanceMultiplier : both ? RULES.utilityMultiplierBoth : RULES.utilityMultiplierOne;
      return `${sp.name}: throw dice, rent is ${mult}× the roll${jailNote}`;
    }
    const dice = state.dice ? state.dice[0] + state.dice[1] : state.utilityDice || 0;
    const both = utilityCount(state, prop.owner) === 2;
    const mult = state.forceUtilityTen ? RULES.utilityChanceMultiplier : both ? RULES.utilityMultiplierBoth : RULES.utilityMultiplierOne;
    const rent = dice * mult;
    return `${sp.name}: ${dice} × ${mult} = $${rent}${jailNote}`;
  }
  const rent = rentFor(state, index, 0);
  return `Rent $${rent} to ${owner.name} for ${sp.name}${jailNote}`;
}
