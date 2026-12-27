import { SPACES } from "./data.js?v=polish9y";

const HISTORY_CAP = 300;
const PREVIEW_SAVE_VERSION = 2;

function playerByName(state, name) {
  return state.players.find((p) => p.name === name) || null;
}

function namesLongest(state) {
  return state.players.slice().sort((a, b) => b.name.length - a.name.length);
}

function actorFromLine(state, line) {
  for (const p of namesLongest(state)) {
    if (line.startsWith(p.name)) return p;
  }
  return null;
}

function deckLabel(deck) {
  if (deck === "chest") return "Community Chest";
  if (deck === "chance") return "Chance";
  return "card";
}

function ensureHistory(state) {
  if (!state || typeof state !== "object") return state;
  if (!Array.isArray(state.history)) state.history = [];
  if (!state.historyMeta || typeof state.historyMeta !== "object") {
    state.historyMeta = { turn: 1, seq: 0, cursor: {}, openTurn: true };
  }
  if (!state.historyMeta.cursor || typeof state.historyMeta.cursor !== "object") state.historyMeta.cursor = {};
  if (!Number.isFinite(state.historyMeta.turn) || state.historyMeta.turn < 1) state.historyMeta.turn = 1;
  if (!Number.isFinite(state.historyMeta.seq)) state.historyMeta.seq = state.history.length;
  if (!Number.isFinite(state.historyMeta.recapSeenTurn)) state.historyMeta.recapSeenTurn = 0;
  if (!Number.isFinite(state.historyMeta.handoffSeenTurn)) state.historyMeta.handoffSeenTurn = 0;
  return state;
}

export function migratePreview(state) {
  ensureHistory(state);
  state.previewSaveVersion = PREVIEW_SAVE_VERSION;
  if (state.history.length > HISTORY_CAP) state.history = state.history.slice(-HISTORY_CAP);
  return state;
}

export function seedHistory(state) {
  migratePreview(state);
  if (state.history.length) return state;
  const starter = state.players[state.currentIndex];
  state.historyMeta.turn = 1;
  state.historyMeta.openTurn = true;
  state.historyMeta.turnPlayerId = starter ? starter.id : 0;
  return state;
}

function pushEntry(state, entry) {
  const meta = state.historyMeta;
  meta.seq += 1;
  state.history.push({
    seq: meta.seq,
    turn: meta.turn,
    turnPlayerId: meta.turnPlayerId,
    ...entry,
  });
  if (state.history.length > HISTORY_CAP) state.history = state.history.slice(-HISTORY_CAP);
}

function eventFromLine(state, line, after) {
  let m = line.match(/^(.+) rolled (\d+) and (\d+)(?: in Jail)?\.$/);
  if (m) {
    const a = Number(m[2]);
    const b = Number(m[3]);
    const doubles = a === b;
    return {
      kind: "roll",
      amount: a + b,
      text: `Rolled ${a} and ${b} = ${a + b}${doubles ? ", doubles" : ""}`,
    };
  }
  m = line.match(/^(.+) passed GO and collected \$(\d+)\.$/);
  if (m) return { kind: "go", amount: Number(m[2]), text: `Passed GO and collected $${m[2]}` };
  m = line.match(/^(.+) landed on GO and collected \$(\d+)\.$/);
  if (m) return { kind: "go", amount: Number(m[2]), text: `Landed on GO and collected $${m[2]}` };
  m = line.match(/^(.+) paid (.+) \$(\d+) rent for (.+)\.$/);
  if (m) return { kind: "rent", amount: Number(m[3]), text: `Paid $${m[3]} rent to ${m[2]} for ${m[4]}` };
  m = line.match(/^(.+) paid \$(\d+) (Income Tax|Luxury Tax) to the Bank\.$/);
  if (m) return { kind: "tax", amount: Number(m[2]), text: `Paid $${m[2]} ${m[3]}` };
  m = line.match(/^(.+) collected \$(\d+) for GO\.$/);
  if (m) return { kind: "go", amount: Number(m[2]), text: `Collected $${m[2]} for GO` };
  m = line.match(/^(.+) collected \$(\d+)\.$/);
  if (m) return { kind: "collect", amount: Number(m[2]), text: `Collected $${m[2]}` };
  m = line.match(/^(.+) paid \$(\d+) to the Bank\.$/);
  if (m) return { kind: "fee", amount: Number(m[2]), text: `Paid $${m[2]} to the Bank` };
  m = line.match(/^(.+) paid \$(\d+) to each other player\.$/);
  if (m) return { kind: "fee", amount: Number(m[2]), text: `Paid $${m[2]} to each other player` };
  m = line.match(/^(.+) bought (.+) for \$(\d+)\.$/);
  if (m) return { kind: "buy", amount: Number(m[3]), text: `Bought ${m[2]} for $${m[3]}` };
  m = line.match(/^(.+) won (.+) for \$(\d+)\.$/);
  if (m) return { kind: "auction", amount: Number(m[3]), text: `Won ${m[2]} at auction for $${m[3]}` };
  m = line.match(/^(.+) bid \$(\d+)\.$/);
  if (m) return { kind: "auction", amount: Number(m[2]), text: `Bid $${m[2]}` };
  m = line.match(/^(.+) passed\.$/);
  if (m) return { kind: "auction", text: "Passed on the auction" };
  m = line.match(/^Auction for (.+)\. Bidding starts at \$(\d+)\.$/);
  if (m) return { kind: "auction", amount: Number(m[2]), text: `Auction for ${m[1]}, bidding from $${m[2]}` };
  m = line.match(/^No bids\. (.+) stays with the Bank\.$/);
  if (m) return { kind: "auction", text: `No bids. ${m[1]} stays with the Bank` };
  m = line.match(/^(.+) landed on Free Parking and collected the \$(\d+) pot\.$/);
  if (m) return { kind: "pot", amount: Number(m[2]), text: `Collected $${m[2]} Free Parking pot` };
  m = line.match(/^(.+) landed on Free Parking\. Nothing happens\.$/);
  if (m) return { kind: "land", text: "Landed on Free Parking" };
  m = line.match(/^(.+) drew: (.+)$/);
  if (m) {
    const deck = deckLabel(after?.pending?.deck);
    return { kind: "card", text: `Drew ${deck}: ${m[2]}` };
  }
  m = line.match(/^(.+) built a house on (.+)\.$/);
  if (m) return { kind: "build", text: `Built a house on ${m[2]}` };
  m = line.match(/^(.+) built a hotel on (.+)\.$/);
  if (m) return { kind: "build", text: `Built a hotel on ${m[2]}` };
  m = line.match(/^(.+) sold the hotel on (.+) for \$(\d+)\.$/);
  if (m) return { kind: "sell", amount: Number(m[3]), text: `Sold the hotel on ${m[2]} for $${m[3]}` };
  m = line.match(/^(.+) sold a house on (.+) for \$(\d+)\.$/);
  if (m) return { kind: "sell", amount: Number(m[3]), text: `Sold a house on ${m[2]} for $${m[3]}` };
  m = line.match(/^(.+) mortgaged (.+) for \$(\d+)\.$/);
  if (m) return { kind: "mortgage", amount: Number(m[3]), text: `Mortgaged ${m[2]} for $${m[3]}` };
  m = line.match(/^(.+) lifted the mortgage on (.+) for \$(\d+)\.$/);
  if (m) return { kind: "mortgage", amount: Number(m[3]), text: `Unmortgaged ${m[2]} for $${m[3]}` };
  m = line.match(/^Trade completed between (.+) and (.+)\.$/);
  if (m) return { kind: "trade", text: tradeSummary(after) || `Trade completed between ${m[1]} and ${m[2]}` };
  m = line.match(/^(.+) offered a trade to (.+)\. Both players must confirm\.$/);
  if (m) return { kind: "trade", text: `Offered a trade to ${m[2]}` };
  m = line.match(/^(.+) goes to Jail\. No \$200 for passing GO\.$/);
  if (m) return { kind: "jail", text: "Went to Jail" };
  m = line.match(/^(.+) paid \$(\d+) and is out of Jail/);
  if (m) return { kind: "jail", amount: Number(m[2]), text: `Paid $${m[2]} and left Jail` };
  m = line.match(/^(.+) paid the jail fine and is out of Jail/);
  if (m) return { kind: "jail", text: "Paid the jail fine and left Jail" };
  m = line.match(/^(.+) used a Get Out of Jail Free card/);
  if (m) return { kind: "jail", text: "Used a Get Out of Jail Free card" };
  m = line.match(/^Doubles! (.+) leaves Jail and moves/);
  if (m) return { kind: "jail", text: "Rolled doubles and left Jail" };
  m = line.match(/^(.+) did not roll doubles on the third try, paid \$(\d+), and moved\.$/);
  if (m) return { kind: "jail", amount: Number(m[2]), text: `Paid $${m[2]} jail fine and left Jail` };
  m = line.match(/^No doubles\. (.+) stays in Jail/);
  if (m) return { kind: "jail", text: "Stayed in Jail" };
  m = line.match(/^(.+) is bankrupt\. The Bank auctions their properties\.$/);
  if (m) return { kind: "bankrupt", text: "Went bankrupt. The Bank auctions their properties" };
  m = line.match(/^(.+) is bankrupt\. (.+) receives their cash, properties, and cards\.$/);
  if (m) return { kind: "bankrupt", text: `Went bankrupt. ${m[2]} receives their cash, properties, and cards` };
  m = line.match(/^(.+) paid \$(\d+) interest on mortgaged (.+)\.$/);
  if (m) return { kind: "fee", amount: Number(m[2]), text: `Paid $${m[2]} interest on ${m[3]}` };
  m = line.match(/^(.+) advanced to (.+)\.$/);
  if (m) return { kind: "move", text: `Moved to ${m[2]}` };
  m = line.match(/^(.+) moved back \d+ spaces to (.+)\.$/);
  if (m) return { kind: "move", text: `Moved back to ${m[2]}` };
  m = line.match(/^(.+) landed on their own (.+)\.$/);
  if (m) return { kind: "land", text: `Landed on ${m[2]}` };
  m = line.match(/^(.+) landed on (.+)\. Throw the dice to determine the rent\.$/);
  if (m) return { kind: "land", text: `Landed on ${m[2]}` };
  m = line.match(/^(.+) is unowned\. Buy it for \$(\d+)/);
  if (m) return { kind: "land", amount: Number(m[2]), text: `Landed on ${m[1]}` };
  m = line.match(/^(.+) is mortgaged\. No rent\.$/);
  if (m) return { kind: "land", text: `Landed on ${m[1]}. No rent` };
  m = line.match(/^(.+) is Just Visiting\.$/);
  if (m) return { kind: "land", text: "Landed on Jail, just visiting" };
  m = line.match(/^(.+) is in Jail\. Turn over\.$/);
  if (m) return { kind: "jail", text: "Turn ended in Jail" };
  return null;
}

function tradeSideText(state, side) {
  const bits = [];
  if (side?.cash) bits.push(`$${side.cash}`);
  for (const index of side?.properties || []) {
    const name = SPACES[index]?.name || `space ${index}`;
    bits.push(state.props?.[index]?.mortgaged ? `${name} (mortgaged)` : name);
  }
  for (const cardId of side?.cards || []) {
    void cardId;
    bits.push("Get Out of Jail Free");
  }
  return bits.length ? bits.join(", ") : "nothing";
}

function tradeSummary(state) {
  const trade = state?.trade;
  if (!trade) return "";
  const from = state.players.find((p) => p.id === trade.fromId);
  const to = state.players.find((p) => p.id === trade.toId);
  if (!from || !to) return "";
  return `Trade: ${from.name} gave ${tradeSideText(state, trade.give)}; ${to.name} gave ${tradeSideText(state, trade.want)}`;
}

function isDuplicate(prev, event) {
  if (!prev || !event) return false;
  if (event.kind === "land" && prev.kind === "move") {
    const moved = prev.text.replace(/^Moved(?: back)? to /, "");
    const landed = event.text.replace(/^Landed on /, "").replace(/\. No rent$/, "");
    return moved === landed;
  }
  return prev.text === "Went to Jail" && event.text === "Turn ended in Jail";
}

function isTurnStart(line) {
  return /'s turn\. Roll the dice\.$/.test(line) || / is in Jail\. Pay \$/.test(line);
}

export function recordHistory(before, after, lines) {
  if (!after) return;
  ensureHistory(after);
  if (!before) {
    seedHistory(after);
    return;
  }
  const prevIndex = before.currentIndex;
  const tradeBefore = before.trade ? { ...before, trade: before.trade, props: before.props, players: before.players } : null;
  for (const line of lines || []) {
    if (isTurnStart(line)) {
      const starter = actorFromLine(after, line) || after.players[after.currentIndex];
      const prev = after.players[prevIndex];
      if (prev) after.historyMeta.cursor[prev.id] = after.historyMeta.seq;
      after.historyMeta.turn += 1;
      after.historyMeta.openTurn = true;
      after.historyMeta.turnPlayerId = starter ? starter.id : after.currentIndex;
      continue;
    }
    const event = eventFromLine(after, line, tradeBefore && /^Trade completed/.test(line) ? tradeBefore : after);
    if (!event) continue;
    const last = after.history[after.history.length - 1];
    if (isDuplicate(last, event)) continue;
    const actor = actorFromLine(after, line) || after.players.find((p) => p.id === after.historyMeta.turnPlayerId) || after.players[after.currentIndex];
    pushEntry(after, {
      actorId: actor ? actor.id : after.currentIndex,
      actorName: actor ? actor.name : "",
      kind: event.kind,
      text: event.text,
      amount: event.amount ?? null,
    });
  }
}

export function endGameStats(state) {
  ensureHistory(state);
  const turns = state?.historyMeta?.turn || 1;
  let rent = 0;
  let biggest = { amount: 0, text: "None yet" };
  for (const event of state?.history || []) {
    if (event.kind === "rent" && event.amount) rent += event.amount;
    const auctionWin = event.kind === "auction" && /^Won /.test(event.text || "");
    if ((event.kind === "buy" || auctionWin) && event.amount > biggest.amount) {
      biggest = { amount: event.amount, text: event.text };
    }
    if (event.kind === "trade") {
      const amounts = [...String(event.text || "").matchAll(/\$(\d+)/g)].map((m) => Number(m[1]));
      const deal = amounts.reduce((sum, n) => sum + n, 0);
      if (deal > biggest.amount) biggest = { amount: deal, text: event.text };
    }
  }
  return { turns, rent, biggest };
}

export function recapGroups(state) {
  if (!state) return [];
  ensureHistory(state);
  const me = state.players[state.currentIndex];
  if (!me) return [];
  if (state.historyMeta.turn <= 1) return [];
  const since = state.historyMeta.cursor[me.id] || 0;
  const groups = [];
  const byId = new Map();
  for (const entry of state.history) {
    if (entry.seq <= since) continue;
    if (entry.actorId === me.id) continue;
    let group = byId.get(entry.actorId);
    if (!group) {
      const player = state.players.find((p) => p.id === entry.actorId);
      group = {
        playerId: entry.actorId,
        name: player ? player.name : entry.actorName,
        color: player ? player.color : "#5d6d7e",
        token: player ? player.token : "scottie",
        lines: [],
      };
      byId.set(entry.actorId, group);
      groups.push(group);
    }
    group.lines.push(entry.text);
  }
  return groups.filter((g) => g.lines.length);
}

export function historyTurns(state) {
  if (!state) return [];
  ensureHistory(state);
  const turns = [];
  const byTurn = new Map();
  for (const entry of state.history) {
    let group = byTurn.get(entry.turn);
    if (!group) {
      const player = state.players.find((p) => p.id === entry.turnPlayerId);
      group = {
        turn: entry.turn,
        playerName: player ? player.name : "Player",
        color: player ? player.color : "#5d6d7e",
        token: player ? player.token : "scottie",
        lines: [],
      };
      byTurn.set(entry.turn, group);
      turns.push(group);
    }
    const who = entry.actorName && entry.actorName !== group.playerName ? `${entry.actorName}: ` : "";
    group.lines.push(`${who}${entry.text}`);
  }
  return turns.reverse();
}

export { HISTORY_CAP, PREVIEW_SAVE_VERSION };
