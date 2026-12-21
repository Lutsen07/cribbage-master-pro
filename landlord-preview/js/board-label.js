import { SPACES, UTILITY_INDEXES } from "./data.js?v=live3-rent";
import { rentFor } from "./engine.js?v=live3-rent";

function ownerOf(state, ownerId) {
  return state.players.find((p) => p.id === ownerId) || null;
}

function utilityCount(state, ownerId) {
  return UTILITY_INDEXES.filter((i) => state.props[i].owner === ownerId).length;
}

/** Board tile amount: price if unowned, current rent if owned, Mortgaged if mortgaged. */
export function boardTileLabel(state, index) {
  const sp = SPACES[index];
  const prop = state.props[index];
  if (!sp || !sp.price) return { text: "", color: null, kind: "none" };
  if (!prop || prop.owner == null) return { text: `$${sp.price}`, color: null, kind: "price" };
  const owner = ownerOf(state, prop.owner);
  const color = owner ? owner.color : null;
  if (prop.mortgaged) return { text: "Mortgaged", color, kind: "mortgaged" };
  if (sp.type === "utility") {
    const both = utilityCount(state, prop.owner) === UTILITY_INDEXES.length;
    return { text: both ? "10× dice" : "4× dice", color, kind: "utility" };
  }
  const rent = rentFor(state, index, 0);
  return { text: `Rent $${rent}`, color, kind: "rent", rent };
}
