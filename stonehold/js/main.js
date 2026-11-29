import { battleViewRunning, setBattlePaused, startBattleView } from "./battleView.js";
import { bootState, beginGame, cancelTrain, cancelUpgrade, claimClanGoal, claimDailyGift, commitWatchedBattle, resetGame, setRaids, tick, tryArena, tryCraft, tryEquip, tryFeedDragon, tryMarch, tryNameDragon, tryResearch, trySpar, trySummon, tryTrain, tryUnequip, tryUpgrade, persist } from "./sim.js";
import { bind, createUi, readMarchOrder, render, toast, updateLive } from "./ui.js";

let state;
let ui;
let speed = 1;

function save() {
  persist(state, localStorage);
}

function renderAll() {
  render(state, ui, Date.now(), speed);
}

function present(result, preferOffline = false) {
  if (!result) return;
  let reportId = null;
  for (const event of result.events || []) {
    if (event.type === "goal") toast(`Goal complete: ${event.title}`);
    if (event.reportId) reportId = event.reportId;
  }
  if (preferOffline && result.summary?.show && state.seenIntro) {
    ui.sheet = null;
    ui.modal = { type: "offline", summary: result.summary };
    return;
  }
  if (reportId) {
    ui.sheet = null;
    ui.modal = { type: "report", id: reportId };
  }
}

function readSpeed() {
  const raw = new URLSearchParams(location.search).get("speed");
  const value = Number(raw);
  if (!raw || !Number.isFinite(value) || value <= 0) return 1;
  return Math.min(1000, value);
}

function onAction(action, el) {
  const now = Date.now();
  const fail = (result) => {
    if (!result?.ok) toast(result?.error || "That did not work.");
    return result;
  };

  if (action === "begin") {
    beginGame(state);
    ui.modal = null;
    save();
    renderAll();
    return;
  }
  if (action === "tab" || action === "nav") {
    ui.tab = el.dataset.tab;
    if (action === "tab") ui.sheet = null;
    renderAll();
    return;
  }
  if (action === "hero-tab") {
    ui.heroTab = el.dataset.tab;
    renderAll();
    return;
  }
  if (action === "world-view") {
    ui.worldView = el.dataset.view;
    renderAll();
    return;
  }
  if (action === "close-sheet") {
    ui.sheet = null;
    renderAll();
    return;
  }
  if (action === "close-modal") {
    ui.modal = null;
    renderAll();
    return;
  }
  if (action === "open-build") {
    ui.sheet = { type: "build", id: el.dataset.id };
    if (ui.tab !== "castle" && ui.tab !== "army" && ui.tab !== "hero") ui.tab = "castle";
    renderAll();
    return;
  }
  if (action === "open-node") {
    ui.sheet = { type: "march", id: el.dataset.id };
    ui.tab = "world";
    renderAll();
    return;
  }
  if (action === "open-arena-fight") {
    ui.sheet = { type: "arena-fight", id: el.dataset.id };
    renderAll();
    return;
  }
  if (action === "open-report") {
    ui.modal = { type: "report", id: Number(el.dataset.id) };
    renderAll();
    return;
  }
  if (action === "goal-go") {
    const dest = el.dataset.go;
    ui.sheet = null;
    if (dest === "castle") ui.tab = "castle";
    else if (dest === "army") ui.tab = "army";
    else if (dest === "hero") {
      ui.tab = "hero";
      ui.heroTab = "captains";
    } else if (dest === "forge") {
      ui.tab = "hero";
      ui.heroTab = "forge";
    } else if (dest === "drake") {
      ui.tab = "hero";
      ui.heroTab = "drake";
    } else if (dest === "world") ui.tab = "world";
    else if (dest === "clan") ui.tab = "clan";
    renderAll();
    return;
  }
  if (action === "step") {
    const key = el.dataset.field;
    const input = document.querySelector(`input[data-keep="${key}"]`);
    const max = Number(el.dataset.max || 0);
    let count = Math.floor(Number(input?.value || 0)) || 0;
    count = Math.max(0, count + Number(el.dataset.dir || 0));
    if (max) count = Math.min(max, count);
    if (input) input.value = String(count);
    ui.inputs[key] = String(count);
    renderAll();
    return;
  }
  if (action === "upgrade") {
    if (!fail(tryUpgrade(state, el.dataset.id, now, speed)).ok) return;
    ui.sheet = null;
    save();
    renderAll();
    return;
  }
  if (action === "cancel-build") {
    if (!fail(cancelUpgrade(state, Number(el.dataset.id))).ok) return;
    save();
    renderAll();
    return;
  }
  if (action === "train") {
    const input = document.querySelector(`[data-testid="train-count-${el.dataset.unit}"]`);
    const count = Math.floor(Number(input?.value || 0));
    if (!fail(tryTrain(state, el.dataset.unit, count, now, speed)).ok) return;
    save();
    renderAll();
    return;
  }
  if (action === "cancel-train") {
    if (!fail(cancelTrain(state, Number(el.dataset.id))).ok) return;
    save();
    renderAll();
    return;
  }
  if (action === "study") {
    if (!fail(tryResearch(state, el.dataset.key, now, speed)).ok) return;
    save();
    renderAll();
    return;
  }
  if (action === "summon") {
    if (!fail(trySummon(state, el.dataset.id)).ok) return;
    save();
    renderAll();
    return;
  }
  if (action === "spar") {
    const result = trySpar(state, el.dataset.id);
    if (!result.ok) {
      toast(result.error);
      return;
    }
    if (result.ups?.length) toast(`Reached level ${result.ups[result.ups.length - 1]}.`);
    save();
    renderAll();
    return;
  }
  if (action === "craft") {
    if (!fail(tryCraft(state, el.dataset.id)).ok) return;
    save();
    renderAll();
    return;
  }
  if (action === "equip") {
    if (!fail(tryEquip(state, el.dataset.hero, Number(el.dataset.uid))).ok) return;
    save();
    renderAll();
    return;
  }
  if (action === "unequip") {
    if (!fail(tryUnequip(state, el.dataset.hero, el.dataset.slot)).ok) return;
    save();
    renderAll();
    return;
  }
  if (action === "hatch") {
    const input = document.querySelector("[data-testid='dragon-name']");
    if (!fail(tryNameDragon(state, input?.value || "")).ok) return;
    save();
    renderAll();
    return;
  }
  if (action === "feed") {
    const result = tryFeedDragon(state);
    if (!result.ok) {
      toast(result.error);
      return;
    }
    if (result.ups?.length) toast("The drake grew.");
    save();
    renderAll();
    return;
  }
  if (action === "send-march") {
    const order = readMarchOrder("march");
    order.targetId = el.dataset.id;
    if (!fail(tryMarch(state, order, now, speed)).ok) return;
    ui.sheet = null;
    save();
    renderAll();
    return;
  }
  if (action === "send-arena") {
    const order = readMarchOrder("arena");
    const result = tryArena(state, el.dataset.id, order, now, speed);
    if (!result.ok) {
      toast(result.error);
      return;
    }
    ui.sheet = null;
    ui.modal = { type: "report", id: result.reportId };
    save();
    renderAll();
    return;
  }
  if (action === "claim-clan") {
    if (!fail(claimClanGoal(state, el.dataset.id)).ok) return;
    save();
    renderAll();
    return;
  }
  if (action === "claim-gift") {
    if (!fail(claimDailyGift(state, now)).ok) return;
    save();
    renderAll();
    return;
  }
  if (action === "toggle-raids") {
    setRaids(state, !state.settings.raids, now, speed);
    save();
    renderAll();
    return;
  }
  if (action === "reset-ask") {
    ui.modal = { type: "reset" };
    renderAll();
    return;
  }
  if (action === "reset-confirm") {
    state = resetGame(localStorage, Date.now(), speed);
    ui = createUi();
    ui.modal = { type: "intro" };
    renderAll();
  }
}

function ensureBattle() {
  if (!state.liveBattle || battleViewRunning()) return;
  startBattleView(state, speed, {
    onError: (message) => toast(message),
    onChange: () => save(),
    onEnd: (battle) => {
      const outcome = commitWatchedBattle(state, battle, Date.now(), speed);
      if (outcome?.report) ui.modal = { type: "report", id: outcome.report.id };
      for (const event of outcome?.events || []) {
        if (event.type === "goal") toast(`Goal complete: ${event.title}`);
      }
      save();
      renderAll();
    },
  });
}

function loop() {
  if (document.visibilityState === "hidden") return;
  const result = tick(state, Date.now(), speed, { watch: true });
  ensureBattle();
  if (result.events.length) {
    present(result, false);
    save();
    renderAll();
  } else {
    save();
    updateLive(state, Date.now());
  }
}

function boot() {
  speed = readSpeed();
  const now = Date.now();
  const booted = bootState(localStorage, now, speed);
  state = booted.state;
  ui = createUi();
  const settled = (booted.events || []).find((event) => event.settled);
  if (!state.seenIntro) ui.modal = { type: "intro", recovered: booted.recovered };
  else if (booted.summary?.show) ui.modal = { type: "offline", summary: booted.summary };
  else if (settled) ui.modal = { type: "report", id: settled.reportId };
  save();
  bind(onAction);
  renderAll();
  setInterval(loop, 200);
}

document.addEventListener("visibilitychange", () => {
  if (!state) return;
  if (document.visibilityState === "hidden") {
    setBattlePaused(true);
    tick(state, Date.now(), speed, { watch: true });
    save();
    return;
  }
  setBattlePaused(false);
  const result = tick(state, Date.now(), speed, { watch: true });
  ensureBattle();
  present(result, true);
  save();
  renderAll();
});

window.addEventListener("pagehide", () => {
  if (!state) return;
  setBattlePaused(true);
  tick(state, Date.now(), speed, { watch: true });
  save();
});

if ("serviceWorker" in navigator) {
  // Scope is this folder only (./), never a parent app on the same host.
  const scopeUrl = new URL("./", window.location.href);
  navigator.serviceWorker.register(new URL("sw.js", scopeUrl), { scope: scopeUrl.href }).catch(() => {});
}

boot();
