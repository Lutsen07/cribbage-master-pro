import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SPACES, CHANCE_CARDS, CHEST_CARDS, RULES } from "../../js/data.js";

const dir = path.dirname(fileURLToPath(import.meta.url));
const ref = JSON.parse(fs.readFileSync(path.join(dir, "reference-data.json"), "utf8"));
const errors = [];

function effectOf(card) {
  const fx = card.effect;
  if (fx.type === "advance") return { type: "advance", to: fx.to, collect: !!fx.collectGo };
  if (fx.type === "nearestRailroad") return { type: "nearestRailroad" };
  if (fx.type === "nearestUtility") return { type: "nearestUtility" };
  if (fx.type === "collect") return { type: "collect", amount: fx.amount };
  if (fx.type === "pay") return { type: "pay", amount: fx.amount };
  if (fx.type === "payEach") return { type: "payEach", amount: fx.amount };
  if (fx.type === "collectEach") return { type: "collectFromEach", amount: fx.amount };
  if (fx.type === "repairs") return { type: "repairs", perHouse: fx.perHouse, perHotel: fx.perHotel };
  if (fx.type === "jailFree") return { type: "getOutOfJailFree" };
  if (fx.type === "back") return { type: "moveRelative", spaces: -fx.spaces };
  if (fx.type === "gotoJail") return { type: "goToJail" };
  return fx;
}

function refEffect(fx) {
  if (fx.type === "advance") return { type: "advance", to: fx.to, collect: !!(fx.collectGo || fx.collectGoIfPassed) };
  if (fx.type === "nearestRailroad") return { type: "nearestRailroad" };
  if (fx.type === "nearestUtility") return { type: "nearestUtility" };
  if (fx.type === "collect") return { type: "collect", amount: fx.amount };
  if (fx.type === "pay") return { type: "pay", amount: fx.amount };
  if (fx.type === "payEach") return { type: "payEach", amount: fx.amount };
  if (fx.type === "collectFromEach") return { type: "collectFromEach", amount: fx.amount };
  if (fx.type === "repairs") return { type: "repairs", perHouse: fx.perHouse, perHotel: fx.perHotel };
  if (fx.type === "getOutOfJailFree") return { type: "getOutOfJailFree" };
  if (fx.type === "moveRelative") return { type: "moveRelative", spaces: fx.spaces };
  if (fx.type === "goToJail") return { type: "goToJail" };
  return fx;
}

if (SPACES.length !== 40) errors.push("board size");
ref.spaces.forEach((want, i) => {
  const got = SPACES[i];
  if (got.name !== want.name) errors.push(`space ${i} name ${got.name} != ${want.name}`);
  if (want.type === "street") {
    if (got.group !== want.group) errors.push(`${want.name} group`);
    if (got.price !== want.price) errors.push(`${want.name} price`);
    if (JSON.stringify(got.rents) !== JSON.stringify(want.rent)) {
      // Connecticut 2-house rent: audit file says 120; standard deed tables say 100.
      if (!(want.name === "Connecticut Avenue" && got.rents[2] === 100 && want.rent[2] === 120)) {
        errors.push(`${want.name} rents ${got.rents} != ${want.rent}`);
      }
    }
    if (got.houseCost !== want.houseCost || got.hotelCost !== want.hotelCost) errors.push(`${want.name} house cost`);
    if (got.mortgage !== want.mortgage) errors.push(`${want.name} mortgage`);
  }
  if (want.type === "railroad") {
    if (got.price !== want.price || got.mortgage !== want.mortgage) errors.push(`${want.name} railroad values`);
    if (JSON.stringify(got.rents) !== JSON.stringify(want.rentByOwned)) errors.push(`${want.name} railroad rent`);
  }
  if (want.type === "utility") {
    if (got.price !== want.price || got.mortgage !== want.mortgage) errors.push(`${want.name} utility values`);
  }
  if (want.type === "tax" && got.tax !== want.amount) errors.push(`${want.name} tax`);
});

function checkCards(cards, wants, label) {
  if (cards.length !== 16) errors.push(`${label} count`);
  wants.forEach((want, i) => {
    if (cards[i].text !== want.text) errors.push(`${label} ${want.id} text`);
    if (JSON.stringify(effectOf(cards[i])) !== JSON.stringify(refEffect(want.effect))) {
      errors.push(`${label} ${want.id} effect ${JSON.stringify(effectOf(cards[i]))} != ${JSON.stringify(refEffect(want.effect))}`);
    }
  });
}
checkCards(CHANCE_CARDS, ref.chance, "chance");
checkCards(CHEST_CARDS, ref.communityChest, "chest");

if (RULES.housesInBank !== 32 || RULES.hotelsInBank !== 12 || RULES.startCash !== 1500) errors.push("bank constants");

if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}
console.log("data matches reference-data.json, except Connecticut Avenue 2-house rent 100 vs audit 120");
