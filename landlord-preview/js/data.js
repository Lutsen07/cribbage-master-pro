/**
 * Landlord — single source of truth for board, deeds, cards, and rules constants.
 * Engine and UI must read every number and card string from this file only.
 *
 * Edition basis (see README in this folder):
 * - US classic street rents, prices, house costs, and mortgage values (unchanged across modern US editions).
 * - Space 6 is Oriental Avenue, as specified for this family replica. The 2025 US refresh (G0009)
 *   renamed that space Rhode Island Avenue; price and rents did not change.
 * - Chance and Community Chest use the 2008–2021 US standard deck. The 2025 G0009 box restored
 *   that pre-2021 Community Chest wording with a few text edits (noted on the affected cards).
 *   The 2021–2024 community-vote Community Chest deck is a different set and is not used here.
 * - Income Tax is a flat $200 (current US rules; the old $200-or-10% choice is not offered).
 */

export const DATA_VERSION = 1;
export const SAVE_VERSION = 1;

export const RULES = {
  startCash: 1500,
  goSalary: 200,
  jailFine: 50,
  maxJailTurns: 3,
  housesInBank: 32,
  hotelsInBank: 12,
  housesBeforeHotel: 4,
  hotelLevel: 5,
  sellBackRate: 0.5,
  mortgageInterestRate: 0.1,
  auctionMinBid: 10,
  auctionMinIncrement: 1,
  incomeTax: 200,
  luxuryTax: 100,
  railroadPrice: 200,
  railroadMortgage: 100,
  railroadRents: [25, 50, 100, 200],
  utilityPrice: 150,
  utilityMortgage: 75,
  utilityMultiplierOne: 4,
  utilityMultiplierBoth: 10,
  utilityChanceMultiplier: 10,
  railroadChanceMultiplier: 2,
  doublesToJail: 3,
  boardSize: 40,
  jailIndex: 10,
  goIndex: 0,
  goToJailIndex: 30,
  freeParkingIndex: 20,
  /** Optional house rule. Official play leaves this off: Free Parking pays nothing. */
  freeParkingPotDefault: false,
  freeParkingPotSeed: 0,
};

/**
 * Payments that feed the Free Parking pot when that house rule is on.
 * Only money the player actually paid to the Bank as a tax, card fee, or jail fine.
 * Purchases, auctions, buildings, mortgages, interest, rent, and player-to-player
 * card payments never feed the pot. Bankruptcy cash turned over to the Bank does not either.
 */
export const POT_FEED = {
  incomeTax: true,
  luxuryTax: true,
  jailFine: true,
  cardBankFee: true,
};

export const GROUPS = {
  brown: { id: "brown", name: "Brown", color: "#6b3a2a", houseCost: 50 },
  lightBlue: { id: "lightBlue", name: "Light Blue", color: "#7ec8e3", houseCost: 50 },
  pink: { id: "pink", name: "Pink", color: "#d63384", houseCost: 100 },
  orange: { id: "orange", name: "Orange", color: "#e67e22", houseCost: 100 },
  red: { id: "red", name: "Red", color: "#c0392b", houseCost: 150 },
  yellow: { id: "yellow", name: "Yellow", color: "#f1c40f", houseCost: 150 },
  green: { id: "green", name: "Green", color: "#1e8449", houseCost: 200 },
  darkBlue: { id: "darkBlue", name: "Dark Blue", color: "#1a365d", houseCost: 200 },
  railroad: { id: "railroad", name: "Railroads", color: "#2c3e50", houseCost: 0 },
  utility: { id: "utility", name: "Utilities", color: "#5d6d7e", houseCost: 0 },
};

/** rents: [base, 1 house, 2 houses, 3 houses, 4 houses, hotel] */
function street(index, name, shortName, group, price, rents, mortgage) {
  return {
    index,
    name,
    shortName,
    type: "street",
    group,
    price,
    rents,
    houseCost: GROUPS[group].houseCost,
    hotelCost: GROUPS[group].houseCost,
    mortgage,
    unmortgage: mortgage + Math.ceil(mortgage * RULES.mortgageInterestRate),
  };
}

function railroad(index, name, shortName) {
  return {
    index,
    name,
    shortName,
    type: "railroad",
    group: "railroad",
    price: RULES.railroadPrice,
    rents: RULES.railroadRents.slice(),
    houseCost: 0,
    hotelCost: 0,
    mortgage: RULES.railroadMortgage,
    unmortgage: RULES.railroadMortgage + Math.ceil(RULES.railroadMortgage * RULES.mortgageInterestRate),
  };
}

function utility(index, name, shortName) {
  return {
    index,
    name,
    shortName,
    type: "utility",
    group: "utility",
    price: RULES.utilityPrice,
    rents: null,
    houseCost: 0,
    hotelCost: 0,
    mortgage: RULES.utilityMortgage,
    unmortgage: RULES.utilityMortgage + Math.ceil(RULES.utilityMortgage * RULES.mortgageInterestRate),
  };
}

function space(index, name, shortName, type, extra = {}) {
  return { index, name, shortName, type, ...extra };
}

export const SPACES = [
  space(0, "GO", "GO", "go"),
  street(1, "Mediterranean Avenue", "Mediterranean", "brown", 60, [2, 10, 30, 90, 160, 250], 30),
  space(2, "Community Chest", "Comm. Chest", "chest"),
  street(3, "Baltic Avenue", "Baltic", "brown", 60, [4, 20, 60, 180, 320, 450], 30),
  space(4, "Income Tax", "Income Tax", "tax", { tax: RULES.incomeTax }),
  railroad(5, "Reading Railroad", "Reading RR"),
  street(6, "Oriental Avenue", "Oriental", "lightBlue", 100, [6, 30, 90, 270, 400, 550], 50),
  space(7, "Chance", "Chance", "chance"),
  street(8, "Vermont Avenue", "Vermont", "lightBlue", 100, [6, 30, 90, 270, 400, 550], 50),
  street(9, "Connecticut Avenue", "Connecticut", "lightBlue", 120, [8, 40, 100, 300, 450, 600], 60),
  space(10, "Jail / Just Visiting", "Jail", "jail"),
  street(11, "St. Charles Place", "St. Charles", "pink", 140, [10, 50, 150, 450, 625, 750], 70),
  utility(12, "Electric Company", "Electric Co."),
  street(13, "States Avenue", "States", "pink", 140, [10, 50, 150, 450, 625, 750], 70),
  street(14, "Virginia Avenue", "Virginia", "pink", 160, [12, 60, 180, 500, 700, 900], 80),
  railroad(15, "Pennsylvania Railroad", "Penn. RR"),
  street(16, "St. James Place", "St. James", "orange", 180, [14, 70, 200, 550, 750, 950], 90),
  space(17, "Community Chest", "Comm. Chest", "chest"),
  street(18, "Tennessee Avenue", "Tennessee", "orange", 180, [14, 70, 200, 550, 750, 950], 90),
  street(19, "New York Avenue", "New York", "orange", 200, [16, 80, 220, 600, 800, 1000], 100),
  space(20, "Free Parking", "Free Parking", "parking"),
  street(21, "Kentucky Avenue", "Kentucky", "red", 220, [18, 90, 250, 700, 875, 1050], 110),
  space(22, "Chance", "Chance", "chance"),
  street(23, "Indiana Avenue", "Indiana", "red", 220, [18, 90, 250, 700, 875, 1050], 110),
  street(24, "Illinois Avenue", "Illinois", "red", 240, [20, 100, 300, 750, 925, 1100], 120),
  railroad(25, "B&O Railroad", "B&O RR"),
  street(26, "Atlantic Avenue", "Atlantic", "yellow", 260, [22, 110, 330, 800, 975, 1150], 130),
  street(27, "Ventnor Avenue", "Ventnor", "yellow", 260, [22, 110, 330, 800, 975, 1150], 130),
  utility(28, "Water Works", "Water Works"),
  street(29, "Marvin Gardens", "Marvin Gdns", "yellow", 280, [24, 120, 360, 850, 1025, 1200], 140),
  space(30, "Go To Jail", "Go To Jail", "gotojail"),
  street(31, "Pacific Avenue", "Pacific", "green", 300, [26, 130, 390, 900, 1100, 1275], 150),
  street(32, "North Carolina Avenue", "N. Carolina", "green", 300, [26, 130, 390, 900, 1100, 1275], 150),
  space(33, "Community Chest", "Comm. Chest", "chest"),
  street(34, "Pennsylvania Avenue", "Pennsylvania", "green", 320, [28, 150, 450, 1000, 1200, 1400], 160),
  railroad(35, "Short Line", "Short Line"),
  space(36, "Chance", "Chance", "chance"),
  street(37, "Park Place", "Park Place", "darkBlue", 350, [35, 175, 500, 1100, 1300, 1500], 175),
  space(38, "Luxury Tax", "Luxury Tax", "tax", { tax: RULES.luxuryTax }),
  street(39, "Boardwalk", "Boardwalk", "darkBlue", 400, [50, 200, 600, 1400, 1700, 2000], 200),
];

export const PROPERTY_INDEXES = SPACES.filter((s) => s.type === "street" || s.type === "railroad" || s.type === "utility").map((s) => s.index);

export const GROUP_MEMBERS = {};
for (const s of SPACES) {
  if (!s.group) continue;
  if (!GROUP_MEMBERS[s.group]) GROUP_MEMBERS[s.group] = [];
  GROUP_MEMBERS[s.group].push(s.index);
}

export const RAILROAD_INDEXES = GROUP_MEMBERS.railroad.slice();
export const UTILITY_INDEXES = GROUP_MEMBERS.utility.slice();

/**
 * Card effects are mechanical. `text` is the player-facing wording.
 * deck is "chance" or "chest".
 */
export const CHANCE_CARDS = [
  {
    id: "ch-boardwalk",
    deck: "chance",
    text: "Advance to Boardwalk.",
    effect: { type: "advance", to: 39, collectGo: false },
  },
  {
    id: "ch-go",
    deck: "chance",
    text: "Advance to Go. (Collect $200)",
    effect: { type: "advance", to: 0, collectGo: true },
  },
  {
    id: "ch-illinois",
    deck: "chance",
    text: "Advance to Illinois Avenue. If you pass Go, collect $200.",
    effect: { type: "advance", to: 24, collectGo: true },
  },
  {
    id: "ch-stcharles",
    deck: "chance",
    text: "Advance to St. Charles Place. If you pass Go, collect $200.",
    effect: { type: "advance", to: 11, collectGo: true },
  },
  {
    id: "ch-rail-1",
    deck: "chance",
    text: "Advance to the nearest Railroad. If unowned, you may buy it from the Bank. If owned, pay owner twice the rental to which they are otherwise entitled.",
    effect: { type: "nearestRailroad" },
  },
  {
    id: "ch-rail-2",
    deck: "chance",
    text: "Advance to the nearest Railroad. If unowned, you may buy it from the Bank. If owned, pay owner twice the rental to which they are otherwise entitled.",
    effect: { type: "nearestRailroad" },
  },
  {
    id: "ch-utility",
    deck: "chance",
    text: "Advance token to nearest Utility. If unowned, you may buy it from the Bank. If owned, throw dice and pay owner a total ten times amount thrown.",
    effect: { type: "nearestUtility" },
  },
  {
    id: "ch-dividend",
    deck: "chance",
    text: "Bank pays you dividend of $50.",
    effect: { type: "collect", amount: 50 },
  },
  {
    id: "ch-jailfree",
    deck: "chance",
    text: "Get Out of Jail Free. This card may be kept until needed or sold.",
    effect: { type: "jailFree" },
  },
  {
    id: "ch-back3",
    deck: "chance",
    text: "Go Back 3 Spaces.",
    effect: { type: "back", spaces: 3 },
  },
  {
    id: "ch-jail",
    deck: "chance",
    text: "Go to Jail. Go directly to Jail, do not pass Go, do not collect $200.",
    effect: { type: "gotoJail" },
  },
  {
    id: "ch-repairs",
    deck: "chance",
    text: "Make general repairs on all your property. For each house pay $25. For each hotel pay $100.",
    effect: { type: "repairs", perHouse: 25, perHotel: 100 },
  },
  {
    id: "ch-speeding",
    deck: "chance",
    text: "Speeding fine $15.",
    effect: { type: "pay", amount: 15 },
  },
  {
    id: "ch-reading",
    deck: "chance",
    text: "Take a trip to Reading Railroad. If you pass Go, collect $200.",
    effect: { type: "advance", to: 5, collectGo: true },
  },
  {
    id: "ch-chairman",
    deck: "chance",
    text: "You have been elected Chairman of the Board. Pay each player $50.",
    effect: { type: "payEach", amount: 50 },
  },
  {
    id: "ch-loan",
    deck: "chance",
    text: "Your building loan matures. Collect $150.",
    effect: { type: "collect", amount: 150 },
  },
];

export const CHEST_CARDS = [
  {
    id: "cc-go",
    deck: "chest",
    text: "Advance to Go. (Collect $200)",
    effect: { type: "advance", to: 0, collectGo: true },
  },
  {
    id: "cc-bank-error",
    deck: "chest",
    text: "Bank error in your favor. Collect $200.",
    effect: { type: "collect", amount: 200 },
  },
  {
    id: "cc-doctor",
    deck: "chest",
    text: "Doctor's fee. Pay $50.",
    effect: { type: "pay", amount: 50 },
  },
  {
    id: "cc-stock",
    deck: "chest",
    text: "From sale of stock you get $50.",
    effect: { type: "collect", amount: 50 },
  },
  {
    id: "cc-jailfree",
    deck: "chest",
    text: "Get Out of Jail Free. This card may be kept until needed or sold.",
    effect: { type: "jailFree" },
  },
  {
    id: "cc-jail",
    deck: "chest",
    text: "Go to Jail. Go directly to Jail, do not pass Go, do not collect $200.",
    effect: { type: "gotoJail" },
  },
  {
    id: "cc-holiday",
    deck: "chest",
    text: "Holiday fund matures. Receive $100.",
    effect: { type: "collect", amount: 100 },
  },
  {
    id: "cc-tax-refund",
    deck: "chest",
    text: "Income tax refund. Collect $20.",
    effect: { type: "collect", amount: 20 },
  },
  {
    id: "cc-birthday",
    deck: "chest",
    text: "It is your birthday. Collect $10 from every player.",
    effect: { type: "collectEach", amount: 10 },
  },
  {
    id: "cc-insurance",
    deck: "chest",
    text: "Life insurance matures. Collect $100.",
    effect: { type: "collect", amount: 100 },
  },
  {
    id: "cc-hospital",
    deck: "chest",
    text: "Pay hospital fees of $100.",
    effect: { type: "pay", amount: 100 },
  },
  {
    id: "cc-school",
    deck: "chest",
    text: "Pay school fees of $50.",
    effect: { type: "pay", amount: 50 },
  },
  {
    id: "cc-consult",
    deck: "chest",
    text: "Receive $25 consultancy fee.",
    effect: { type: "collect", amount: 25 },
  },
  {
    id: "cc-streets",
    deck: "chest",
    text: "You are assessed for street repairs. $40 per house. $115 per hotel.",
    effect: { type: "repairs", perHouse: 40, perHotel: 115 },
  },
  {
    id: "cc-beauty",
    deck: "chest",
    text: "You have won second prize in a beauty contest. Collect $10.",
    effect: { type: "collect", amount: 10 },
  },
  {
    id: "cc-inherit",
    deck: "chest",
    text: "You inherit $100.",
    effect: { type: "collect", amount: 100 },
  },
];

export const ALL_CARDS = [...CHANCE_CARDS, ...CHEST_CARDS];

export function cardById(id) {
  return ALL_CARDS.find((c) => c.id === id) || null;
}

export const TOKENS = [
  { id: "scottie", name: "Scottie dog" },
  { id: "tophat", name: "Top hat" },
  { id: "racecar", name: "Race car" },
  { id: "battleship", name: "Battleship" },
  { id: "thimble", name: "Thimble" },
  { id: "boot", name: "Boot" },
  { id: "wheelbarrow", name: "Wheelbarrow" },
  { id: "cat", name: "Cat" },
];

export const PLAYER_COLORS = ["#c0392b", "#1f6feb", "#1e8449", "#8e44ad", "#d35400", "#0e7490"];

export const EDITION_NOTES = {
  space6: "Oriental Avenue (family classic name). 2025 US G0009 renamed this space Rhode Island Avenue; rents unchanged.",
  cards: "2008–2021 US standard Chance and Community Chest text. Grand Opera Night is not in that deck; the birthday card is the modern replacement and is used here.",
  incomeTax: "Flat $200, matching current US rules and the brief. Older rulebooks offered $200 or 10%.",
  auction: "Auction opens at $10 with $1 raises, matching the 2021 and 2025 US instruction sheets. Older sheets allowed bidding to start at any price.",
};
