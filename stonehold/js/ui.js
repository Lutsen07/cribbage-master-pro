import {
  ARENAS,
  BIOMES,
  BUILDING_ORDER,
  BUILDINGS,
  CLAN,
  CLAN_GOALS,
  COUNTER_LINES,
  DAILY_GIFT,
  GOALS,
  HEROES,
  HOME,
  KINGDOMS,
  MAP_H,
  MAP_W,
  NODE_DEFS,
  RECIPES,
  RESOURCE_KEYS,
  SECOND_QUEUE_KEEP,
  STUDIES,
  STUDY_ORDER,
  TRAIN_BATCH_MAX,
  TROOP_KEYS,
  TYPE_LABEL,
  UNITS,
} from "./data.js";
import {
  buildingCost,
  buildingGate,
  buildingTimeMs,
  canAfford,
  maxTrainable,
  productionPerSec,
  storageCap,
  trainCost,
  trainTimeMs,
} from "./economy.js";
import { buildSlots, estimateMatch } from "./sim.js";
import { heroDef, unlockedSkills, xpToAdvance } from "./heroes.js";
import { dragonPowerBonus, dragonReady, dragonUnlocked, xpToAdvanceDragon } from "./dragon.js";
import { clanProgress, nextGoal } from "./campaign.js";
import { dragonAway, heroAway, marchMs, nodeById } from "./world.js";
import { escapeHtml, formatDuration, formatNumber, formatRate } from "./util.js";

let suppressClick = false;
let mapCleanup = null;

export function createUi() {
  return {
    tab: "castle",
    heroTab: "captains",
    worldView: "map",
    sheet: null,
    modal: null,
    cam: { x: 0, y: 0 },
    mapInit: false,
    inputs: {},
    checks: {},
  };
}

export function toast(message) {
  const el = document.getElementById("toast");
  if (!el) return;
  el.style.display = "";
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove("show"), 2600);
}

export function bind(handler) {
  document.body.addEventListener("click", (event) => {
    if (suppressClick) {
      suppressClick = false;
      return;
    }
    const el = event.target.closest?.("[data-action]");
    if (!el || el.disabled) return;
    handler(el.dataset.action, el, event);
  });
  document.body.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && event.target?.dataset?.keep === "dragon-name") {
      event.preventDefault();
      handler("hatch", event.target, event);
    }
  });
}

export function updateLive(state, now) {
  for (const key of RESOURCE_KEYS) {
    const el = document.querySelector(`[data-res="${key}"]`);
    if (el) el.textContent = formatNumber(state.resources[key] || 0);
  }
  document.querySelectorAll("[data-until]").forEach((el) => {
    el.textContent = formatDuration(Number(el.dataset.until) - now);
  });
  document.querySelectorAll("[data-bar]").forEach((el) => {
    const start = Number(el.dataset.start);
    const end = Number(el.dataset.until);
    const span = end - start || 1;
    const pct = Math.max(0, Math.min(1, (now - start) / span));
    el.style.width = `${Math.round(pct * 100)}%`;
  });
}

function captureFields(ui) {
  document.querySelectorAll("[data-keep]").forEach((el) => {
    const key = el.dataset.keep;
    if (el.type === "checkbox") ui.checks[key] = el.checked;
    else ui.inputs[key] = el.value;
  });
}

function fieldValue(ui, key, fallback) {
  return ui.inputs[key] != null ? ui.inputs[key] : fallback;
}

function fieldChecked(ui, key, fallback) {
  return ui.checks[key] != null ? ui.checks[key] : fallback;
}

export function render(state, ui, now, speed) {
  captureFields(ui);
  const screen = document.getElementById("screen");
  const scroll = screen.scrollTop;
  document.getElementById("topbar").innerHTML = topbar(state, now);
  screen.className = ui.tab === "world" && ui.worldView === "map" ? "mode-map" : "";
  screen.innerHTML = renderScreen(state, ui, now, speed);
  screen.scrollTop = scroll;
  document.getElementById("tabbar").innerHTML = tabbar(ui);
  document.getElementById("sheet-root").innerHTML = renderSheet(state, ui, now, speed);
  document.getElementById("modal-root").innerHTML = renderModal(state, ui, now);
  if (ui.tab === "world" && ui.worldView === "map") mountMap(ui);
  else mapCleanup?.();
}

function ico(kind) {
  if (kind === "food") {
    return `<svg viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="12" cy="15" rx="6" ry="4" fill="#e2b34a"/><path d="M12 15V6" stroke="#2f6d45" stroke-width="2"/><path d="M12 9c3-1 4-3 4-3" stroke="#2f6d45" stroke-width="2" fill="none"/></svg>`;
  }
  if (kind === "wood") {
    return `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="9" width="16" height="7" rx="3" fill="#8d5a32"/><circle cx="6" cy="12.5" r="3" fill="#c9894e"/><circle cx="6" cy="12.5" r="1.2" fill="#6b3e22"/></svg>`;
  }
  if (kind === "stone") {
    return `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 16 9 7h6l4 9-3 3H8z" fill="#9aa7b2"/><path d="M9 7l3 4 4-3" stroke="#eef3f6" stroke-width="1.4" fill="none"/></svg>`;
  }
  return `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="7" fill="#e6b84a"/><circle cx="12" cy="12" r="4" fill="none" stroke="#8d4322" stroke-width="1.6"/></svg>`;
}

function topbar(state, now) {
  const mats = ["iron", "hide", "crystal"].filter((key) => (state.resources[key] || 0) >= 1);
  const marches = state.marches
    .map((march) => {
      const node = nodeById(march.targetId);
      const name = node ? node.name : "the field";
      if (march.phase === "returning") {
        return `Returning from ${escapeHtml(name)} · <span data-until="${march.returnAt}">${formatDuration(march.returnAt - now)}</span>`;
      }
      if (march.phase === "gathering") {
        return `Holding ${escapeHtml(name)} · <span data-until="${march.gatherUntil}">${formatDuration(march.gatherUntil - now)}</span>`;
      }
      return `Marching to ${escapeHtml(name)} · <span data-until="${march.arriveAt}">${formatDuration(march.arriveAt - now)}</span>`;
    })
    .join("<br>");
  return `
    <div class="brand">
      <h1>Stonehold</h1>
      <div class="keep-pill">Keep ${state.buildings.keep.level}</div>
    </div>
    <div class="resbar">
      ${["food", "wood", "stone", "gold"].map((key) => `
        <div class="res">${ico(key)}<strong data-res="${key}" data-testid="res-${key}">${formatNumber(state.resources[key])}</strong></div>
      `).join("")}
    </div>
    ${mats.length ? `<p class="mats">${mats.map((key) => `${labelOf(key)} <span data-res="${key}">${formatNumber(state.resources[key])}</span>`).join(" · ")}</p>` : ""}
    ${marches ? `<p class="march-strip">${marches}</p>` : ""}
  `;
}

function labelOf(key) {
  return { food: "Food", wood: "Wood", stone: "Stone", gold: "Gold", iron: "Iron", hide: "Hide", crystal: "Crystal" }[key] || key;
}

function tabbar(ui) {
  const tabs = [
    ["castle", "Castle"],
    ["world", "World"],
    ["army", "Army"],
    ["hero", "Hero"],
    ["more", "More"],
  ];
  const active = ["castle", "world", "army", "hero"].includes(ui.tab) ? ui.tab : "more";
  return tabs.map(([id, name]) => `
    <button type="button" class="tab ${active === id ? "on" : ""}" data-action="tab" data-tab="${id}" data-testid="tab-${id}">
      ${tabIcon(id)}
      <span>${name}</span>
    </button>
  `).join("");
}

function tabIcon(id) {
  const common = `viewBox="0 0 24 24" aria-hidden="true"`;
  if (id === "castle") return `<svg ${common}><path d="M4 20V10l3-2V6l5 3 5-3v2l3 2v10z" fill="currentColor"/></svg>`;
  if (id === "world") return `<svg ${common}><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2"/><path d="M4 12h16M12 4c2 3 2 13 0 16M12 4c-2 3-2 13 0 16" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>`;
  if (id === "army") return `<svg ${common}><path d="M12 3 5 7v5c0 4 3 6 7 8 4-2 7-4 7-8V7z" fill="currentColor"/></svg>`;
  if (id === "hero") return `<svg ${common}><circle cx="12" cy="8" r="3" fill="currentColor"/><path d="M6 19c1-3 3-4 6-4s5 1 6 4" fill="currentColor"/></svg>`;
  return `<svg ${common}><circle cx="6" cy="12" r="2" fill="currentColor"/><circle cx="12" cy="12" r="2" fill="currentColor"/><circle cx="18" cy="12" r="2" fill="currentColor"/></svg>`;
}

function renderScreen(state, ui, now, speed) {
  if (ui.tab === "castle") return castleScreen(state, now);
  if (ui.tab === "world") return worldScreen(state, ui, now);
  if (ui.tab === "army") return armyScreen(state, ui, now, speed);
  if (ui.tab === "hero") return heroScreen(state, ui, now);
  if (ui.tab === "campaign") return campaignScreen(state);
  if (ui.tab === "clan") return clanScreen(state, now);
  if (ui.tab === "reports") return reportsScreen(state);
  if (ui.tab === "settings") return settingsScreen(state);
  if (ui.tab === "help") return helpScreen();
  return moreScreen();
}

function castleScreen(state, now) {
  const goal = nextGoal(state);
  const rates = productionPerSec(state.buildings);
  return `<div class="pad">
    ${yard(state)}
    ${goal ? `
      <div class="goal">
        <div class="kicker">Next goal</div>
        <strong>${escapeHtml(goal.title)}</strong>
        <p>${escapeHtml(goal.desc)}</p>
        <button type="button" class="btn" data-action="goal-go" data-go="${goal.go}">Do this</button>
      </div>` : `<div class="goal"><strong>The yard is awake.</strong><p>Chapter goals are complete. The map is still full of work.</p></div>`}
    ${queueCards(state, now)}
    <p class="muted">Food ${formatRate(rates.food)} · Wood ${formatRate(rates.wood)} · Stone ${formatRate(rates.stone)} · Stores ${formatNumber(storageCap(state.buildings))}</p>
    ${BUILDING_ORDER.map((id) => buildingRow(state, id)).join("")}
    <p class="muted">A second build queue opens at Keep ${SECOND_QUEUE_KEEP}. Queues in use: ${state.buildQueue.length}/${buildSlots(state)}.</p>
  </div>`;
}

function yard(state) {
  const keep = state.buildings.keep.level;
  const h = 46 + keep * 6;
  return `<div class="yard" aria-hidden="false">
    <svg viewBox="0 0 360 210">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#8eb4c8"/>
          <stop offset="1" stop-color="#d7c4a4"/>
        </linearGradient>
      </defs>
      <rect width="360" height="210" fill="url(#sky)"/>
      <ellipse cx="70" cy="40" rx="28" ry="12" fill="#f4efe4" opacity=".8"/>
      <path d="M0 150 C80 120 140 160 210 140 C270 124 320 150 360 132 V210 H0Z" fill="#6ea15a"/>
      <path d="M0 168 C90 150 160 190 360 160 V210 H0Z" fill="#3f7a48"/>
      <rect x="150" y="${168 - h}" width="70" height="${h}" fill="#d9c7a4"/>
      <rect x="146" y="${164 - h}" width="16" height="10" fill="#c56a32"/>
      <rect x="168" y="${164 - h}" width="16" height="10" fill="#c56a32"/>
      <rect x="190" y="${164 - h}" width="16" height="10" fill="#c56a32"/>
      <rect x="176" y="${168 - h - 22}" width="18" height="22" fill="#b08968"/>
      <polygon points="176,${146 - h} 185,${132 - h} 194,${146 - h}" fill="#8d4322"/>
      <rect x="176" y="${150 - h}" width="8" height="10" fill="#2a211a"/>
      <rect x="40" y="150" width="70" height="28" fill="#c4a46a"/>
      <rect x="250" y="146" width="46" height="30" fill="#8d5a32"/>
      <rect x="300" y="120" width="28" height="50" fill="#9aa7b2"/>
    </svg>
    <button type="button" class="pin" style="left:52%;top:42%" data-action="open-build" data-id="keep">K<small>${state.buildings.keep.level}</small></button>
    <button type="button" class="pin" style="left:18%;top:72%" data-action="open-build" data-id="farm">F<small>${state.buildings.farm.level}</small></button>
    <button type="button" class="pin" style="left:78%;top:70%" data-action="open-build" data-id="barracks">B<small>${state.buildings.barracks.level}</small></button>
    <button type="button" class="pin" style="left:86%;top:40%" data-action="open-build" data-id="walls">W<small>${state.buildings.walls.level}</small></button>
  </div>`;
}

function queueCards(state, now) {
  return state.buildQueue.map((job) => {
    const name = BUILDINGS[job.building]?.name || job.building;
    return `<div class="card">
      <div class="row"><strong>Upgrading ${escapeHtml(name)}</strong><span data-until="${job.finishesAt}">${formatDuration(job.finishesAt - now)}</span></div>
      <div class="bar"><span data-bar="1" data-start="${job.startedAt}" data-until="${job.finishesAt}"></span></div>
      <button type="button" class="btn secondary" data-action="cancel-build" data-id="${job.id}">Cancel for a partial refund</button>
    </div>`;
  }).join("");
}

function buildingRow(state, id) {
  const def = BUILDINGS[id];
  const level = state.buildings[id].level;
  const busy = state.buildQueue.some((job) => job.building === id);
  return `<button type="button" class="card-btn" data-action="open-build" data-id="${id}" data-testid="building-${id}">
    <div class="row"><strong>${escapeHtml(def.name)}</strong><span class="lv">Lv <span data-testid="building-level-${id}">${level}</span></span></div>
    <span class="sub">${escapeHtml(nowText(id, level))}${busy ? " · Upgrading" : ""}</span>
  </button>`;
}

function nowText(id, level) {
  const def = BUILDINGS[id];
  if (level <= 0) return "Not built yet.";
  if (def.produces) return `Produces ${formatRate(def.perLevel * level)} ${def.produces}.`;
  if (id === "warehouse") return `Stores ${formatNumber(2000 + level * 900)} of each basic good.`;
  if (id === "keep") return `Other buildings can reach level ${level}.`;
  if (id === "barracks") {
    if (level >= 5) return "Titans can be trained here.";
    if (level >= 3) return "Catapults can be trained here.";
    if (level >= 2) return "Riders can be trained here.";
    return "Guardsmen and archers train here.";
  }
  if (id === "walls") return `Defenders gain the strength of a level ${level} wall.`;
  if (id === "forge") return level >= 2 ? "Every forge pattern is open." : "Basic forge patterns are open.";
  if (id === "archive") return `Studies through tier ${level} are open.`;
  if (id === "aerie") return "Battle drakes can be trained.";
  if (id === "circle") return "Elementals can be called.";
  return def.blurb;
}

function armyScreen(state, ui, now, speed) {
  const queue = state.trainQueue[0];
  return `<div class="pad">
    <div class="card">
      <h2>Counters</h2>
      ${COUNTER_LINES.map((line) => `<p>${escapeHtml(line)}</p>`).join("")}
    </div>
    ${queue ? `<div class="card">
      <div class="row"><strong>Training ${queue.count} ${escapeHtml(UNITS[queue.unit].plural)}</strong><span data-until="${queue.finishesAt}">${formatDuration(queue.finishesAt - now)}</span></div>
      <div class="bar"><span data-bar="1" data-start="${queue.startedAt}" data-until="${queue.finishesAt}"></span></div>
      <button type="button" class="btn secondary" data-action="cancel-train" data-id="${queue.id}">Cancel for a partial refund</button>
    </div>` : ""}
    ${TROOP_KEYS.map((id) => unitCard(state, ui, id, speed)).join("")}
    <div class="card">
      <h2>Archive studies</h2>
      <p class="muted">Build the Archive from the castle. One study runs at a time.</p>
      ${state.researchQueue[0] ? `<p>Studying ${escapeHtml(STUDIES[state.researchQueue[0].key].name)} · <span data-until="${state.researchQueue[0].finishesAt}">${formatDuration(state.researchQueue[0].finishesAt - now)}</span></p>` : ""}
      ${STUDY_ORDER.map((key) => studyRow(state, key)).join("")}
    </div>
  </div>`;
}

function unitCard(state, ui, id, speed) {
  const unit = UNITS[id];
  const owned = state.troops[id] || 0;
  const open = unit.unlock(state);
  const max = open ? maxTrainable(state.resources, unit, TRAIN_BATCH_MAX) : 0;
  const fallback = String(Math.min(10, max));
  const count = Math.max(0, Math.min(TRAIN_BATCH_MAX, parseInt(fieldValue(ui, `train-${id}`, fallback), 10) || 0));
  const cost = trainCost(unit, Math.max(1, count));
  const time = trainTimeMs(unit, Math.max(1, count), state.buildings.barracks.level) / Math.max(1, speed);
  return `<article class="card">
    <div class="row"><h3>${escapeHtml(unit.plural)}</h3><span>Home <span data-testid="troop-${id}">${owned}</span></span></div>
    <p>${escapeHtml(unit.blurb)}</p>
    <p class="muted">${escapeHtml(unit.weak)}</p>
    ${open ? `
      <div class="stepper">
        <button type="button" data-action="step" data-field="train-${id}" data-dir="-1" data-max="${TRAIN_BATCH_MAX}" aria-label="Fewer ${escapeHtml(unit.plural)}">−</button>
        <input data-testid="train-count-${id}" data-keep="train-${id}" inputmode="numeric" value="${escapeHtml(fieldValue(ui, `train-${id}`, fallback))}" aria-label="${escapeHtml(unit.plural)} to train">
        <button type="button" data-action="step" data-field="train-${id}" data-dir="1" data-max="${Math.max(max, count)}" aria-label="More ${escapeHtml(unit.plural)}">+</button>
      </div>
      <p>${costHtml(state, count > 0 ? trainCost(unit, count) : cost)} · ${formatDuration(count > 0 ? time * (count / Math.max(1, count)) : time)}</p>
      <button type="button" class="btn" data-testid="train-start-${id}" data-action="train" data-unit="${id}">Train</button>
    ` : `<p class="muted">Locked. ${escapeHtml(unit.unlockText)}.</p>
      <button type="button" class="btn secondary" data-action="open-build" data-id="${id === "drake" ? "aerie" : id === "elemental" ? "circle" : "barracks"}">Open the building</button>`}
  </article>`;
}

function studyRow(state, key) {
  const study = STUDIES[key];
  if (state.research[key]) return `<p><strong>${escapeHtml(study.name)}</strong> — learned. ${escapeHtml(study.desc)}</p>`;
  const open = (state.buildings.archive?.level || 0) >= study.needArchive;
  return `<div class="skill ${open ? "" : "locked"}">
    <strong>${escapeHtml(study.name)}</strong>
    <span>${escapeHtml(study.desc)}</span>
    <p>${open ? costHtml(state, study.cost) + " · " + formatDuration(study.timeMs) : `Requires Archive level ${study.needArchive}.`}</p>
    ${open
      ? `<button type="button" class="btn" data-action="study" data-key="${key}" ${canAfford(state.resources, study.cost) ? "disabled" : ""}>${canAfford(state.resources, study.cost) ? "Not enough resources" : "Study"}</button>`
      : `<button type="button" class="btn secondary" data-action="open-build" data-id="archive">Open the Archive</button>`}
  </div>`;
}

function heroScreen(state, ui, now) {
  const hero = state.heroes[0];
  const weapon = hero?.gear?.weapon ? RECIPES.find((item) => item.id === hero.gear.weapon.itemId) : null;
  return `<div class="pad">
    <div class="card" data-testid="hero-summary">
      ${hero ? `
        <h2>${escapeHtml(heroDef(hero.defId)?.name || "Captain")}</h2>
        <p>Level <span data-testid="hero-level-${hero.id}">${hero.level}</span> · ${escapeHtml(heroDef(hero.defId)?.title || "")}</p>
        <p data-testid="gear-${hero.id}-weapon">${weapon ? escapeHtml(weapon.name) : "No weapon"}</p>
      ` : `<h2>No captain yet</h2><p>Gold hires a named captain for a fixed price. Nothing is random.</p>`}
    </div>
    <div class="seg">
      <button type="button" data-action="hero-tab" data-tab="captains" data-testid="hero-tab-captains" class="${ui.heroTab === "captains" ? "on" : ""}">Captains</button>
      <button type="button" data-action="hero-tab" data-tab="forge" data-testid="hero-tab-forge" class="${ui.heroTab === "forge" ? "on" : ""}">Forge</button>
      <button type="button" data-action="hero-tab" data-tab="drake" data-testid="hero-tab-drake" class="${ui.heroTab === "drake" ? "on" : ""}">Drake</button>
    </div>
    ${ui.heroTab === "forge" ? forgePane(state, ui) : ui.heroTab === "drake" ? drakePane(state, ui, now) : captainsPane(state)}
  </div>`;
}

function captainsPane(state) {
  const owned = state.heroes.map((hero) => heroCard(state, hero)).join("");
  const roster = HEROES.filter((def) => !state.heroes.some((hero) => hero.defId === def.id))
    .map((def) => {
      const lack = canAfford(state.resources, def.cost);
      return `<article class="card">
        <h3>${escapeHtml(def.name)}</h3>
        <p>${escapeHtml(def.title)}. ${escapeHtml(def.blurb)}</p>
        <p>${costHtml(state, def.cost)}</p>
        <p class="muted">${def.skills.map((skill) => `${skill.name} at level ${skill.level}`).join(" · ")}</p>
        <button type="button" class="btn" data-testid="hero-summon-${def.id}" data-action="summon" data-id="${def.id}" ${lack ? "disabled" : ""}>${lack ? `Need more ${lack}` : "Summon"}</button>
      </article>`;
    }).join("");
  return owned + roster;
}

function heroCard(state, hero) {
  const def = heroDef(hero.defId);
  const need = xpToAdvance(hero.level);
  const skills = unlockedSkills(hero);
  const away = heroAway(state, hero.id);
  return `<article class="card" data-testid="hero-card-${hero.id}">
    <h3>${escapeHtml(def?.name || "Captain")}</h3>
    <p>${escapeHtml(def?.blurb || "")}</p>
    <p>XP ${Math.floor(hero.xp)} / ${need}</p>
    <div class="bar"><span style="width:${Math.min(100, Math.round((hero.xp / need) * 100))}%"></span></div>
    ${skills.map((skill) => `<div class="skill ${skill.unlocked ? "" : "locked"}"><strong>${escapeHtml(skill.name)}</strong><span>${skill.unlocked ? "Active" : `Unlocks at level ${skill.level}`}. ${escapeHtml(skill.desc)}</span></div>`).join("")}
    ${["weapon", "armor", "trinket"].map((slot) => {
      const gear = hero.gear[slot];
      const recipe = gear ? RECIPES.find((item) => item.id === gear.itemId) : null;
      return `<p>${slot[0].toUpperCase()}${slot.slice(1)}: ${recipe ? escapeHtml(recipe.name) : "empty"}
        ${recipe ? `<button type="button" class="btn secondary" data-action="unequip" data-hero="${hero.id}" data-slot="${slot}">Unequip</button>` : ""}</p>`;
    }).join("")}
    ${state.inventory.map((item) => {
      const recipe = RECIPES.find((entry) => entry.id === item.itemId);
      if (!recipe) return "";
      return `<button type="button" class="btn" data-testid="equip-${hero.id}-${item.itemId}" data-action="equip" data-hero="${hero.id}" data-uid="${item.uid}">Equip ${escapeHtml(recipe.name)}</button>`;
    }).join("")}
    <button type="button" class="btn" data-testid="hero-spar-${hero.id}" data-action="spar" data-id="${hero.id}" ${canAfford(state.resources, { gold: 40 }) ? "disabled" : ""}>Spar in the yard · 40 gold</button>
  </article>`;
}

function forgePane(state) {
  const forge = state.buildings.forge?.level || 0;
  return `<div class="card">
    <h2>Forge</h2>
    <p>Level ${forge}. Patterns turn iron, hide, wood, stone, and crystal into gear. Prices are fixed.</p>
    <p>Iron ${formatNumber(state.resources.iron)} · Hide ${formatNumber(state.resources.hide)} · Crystal ${formatNumber(state.resources.crystal)}</p>
    ${RECIPES.map((recipe) => {
      const locked = forge < recipe.forge;
      const lack = canAfford(state.resources, recipe.cost);
      const owned = state.inventory.filter((item) => item.itemId === recipe.id);
      return `<div class="skill">
        <strong>${escapeHtml(recipe.name)}</strong>
        <span>${escapeHtml(recipe.desc)} · ${recipe.slot}</span>
        <p>${locked ? `Requires Forge level ${recipe.forge}.` : costHtml(state, recipe.cost)}</p>
        ${locked ? "" : `<button type="button" class="btn" data-testid="craft-${recipe.id}" data-action="craft" data-id="${recipe.id}" ${lack ? "disabled" : ""}>${lack ? `Need more ${lack}` : "Craft"}</button>`}
        ${owned.map((item) => state.heroes.map((hero) => `<button type="button" class="btn secondary" data-testid="equip-${hero.id}-${recipe.id}" data-action="equip" data-hero="${hero.id}" data-uid="${item.uid}">Equip on ${escapeHtml(heroDef(hero.defId)?.name || "captain")}</button>`).join("")).join("")}
      </div>`;
    }).join("")}
  </div>`;
}

function drakePane(state, ui, now) {
  if (!dragonUnlocked(state)) {
    return `<div class="card">
      <h2>A warm stone</h2>
      <p>Something shifts under the keep. Raise the Keep to level 2 and the egg can be named.</p>
      <button type="button" class="btn" data-action="open-build" data-id="keep">Go to the Keep</button>
    </div>`;
  }
  const dragon = state.dragon;
  if (!dragon.named) {
    return `<div class="card">
      <h2>Hearth egg</h2>
      <p>The egg was under the flagstones. Give the drake a name to hatch it. You only name it once.</p>
      <input data-testid="dragon-name" data-keep="dragon-name" maxlength="16" placeholder="Name" value="${escapeHtml(fieldValue(ui, "dragon-name", ""))}" aria-label="Drake name">
      <button type="button" class="btn" data-testid="dragon-hatch" data-action="hatch" style="margin-top:8px">Name the drake</button>
    </div>`;
  }
  const ready = dragonReady(dragon, now) && !dragonAway(state);
  const need = xpToAdvanceDragon(dragon.level);
  return `<div class="card">
    <h2 data-testid="dragon-title">${escapeHtml(dragon.name)}</h2>
    <p>Level ${dragon.level}. In a fight, ${escapeHtml(dragon.name)} adds ${Math.round(dragonPowerBonus(dragon) * 100)}% attack.</p>
    <p>XP ${Math.floor(dragon.xp)} / ${dragon.level >= 10 ? "—" : need}</p>
    <div class="bar"><span style="width:${dragon.level >= 10 ? 100 : Math.min(100, Math.round((dragon.xp / need) * 100))}%"></span></div>
    <p>${ready ? "Ready to fly." : dragonAway(state) ? "Out with a march." : `Resting · <span data-until="${dragon.cooldownUntil}">${formatDuration(dragon.cooldownUntil - now)}</span>`}</p>
    <p class="muted">Bring ${escapeHtml(dragon.name)} from a march or the arena. After a battle, the drake rests.</p>
    <button type="button" class="btn" data-action="feed" ${state.resources.food >= 40 && dragon.level < 10 ? "" : "disabled"}>${dragon.level >= 10 ? "Fully grown" : "Feed · 40 food"}</button>
    <button type="button" class="btn secondary" data-action="tab" data-tab="world">Choose a fight</button>
  </div>`;
}

function worldScreen(state, ui, now) {
  if (ui.worldView === "places") {
    return `<div class="pad">
      <div class="seg two map-tools" style="padding:0">
        <button type="button" data-action="world-view" data-view="map" data-testid="world-map">Map</button>
        <button type="button" class="on" data-action="world-view" data-view="places" data-testid="world-places">Places</button>
      </div>
      ${placesList(state, now)}
    </div>`;
  }
  return `<div class="map-tools">
      <div class="seg two">
        <button type="button" class="on" data-action="world-view" data-view="map" data-testid="world-map">Map</button>
        <button type="button" data-action="world-view" data-view="places" data-testid="world-places">Places</button>
      </div>
    </div>
    <div id="map-wrap">
      <div class="map-world" id="map-world">
        ${mapSvg()}
        <div class="node home" style="left:${HOME.x}px;top:${HOME.y}px"><span class="node-mark"></span><span class="node-name">Stonehold</span></div>
        ${NODE_DEFS.map((node) => nodeButton(state, node, now)).join("")}
      </div>
    </div>`;
}

function mapSvg() {
  return `<svg class="map-svg" viewBox="0 0 ${MAP_W} ${MAP_H}">
    <rect width="${MAP_W}" height="${MAP_H}" fill="#5d6e7c"/>
    <polygon points="180,640 340,220 520,640" fill="#8ea0ae"/>
    <polygon points="460,700 700,160 940,700" fill="#738696"/>
    <polygon points="900,620 1140,140 1380,620" fill="#a3b2bd"/>
    <ellipse cx="400" cy="1340" rx="380" ry="360" fill="#1f6b45"/>
    <ellipse cx="340" cy="1400" rx="160" ry="140" fill="#2f8a55"/>
    <ellipse cx="1120" cy="1120" rx="500" ry="400" fill="#e4bc78"/>
    <ellipse cx="1240" cy="1000" rx="160" ry="60" fill="#f0d7a2" opacity=".7"/>
    <text x="330" y="1140" font-size="34" font-family="Georgia, serif" fill="#e7f6ea">Ashwood</text>
    <text x="560" y="1080" font-size="28" font-family="Georgia, serif" fill="#4a3018">Sunscarp</text>
    <text x="500" y="820" font-size="30" font-family="Georgia, serif" fill="#f4f7fb">Greymarch</text>
  </svg>`;
}

function nodeButton(state, node, now) {
  const runtime = state.nodes[node.id];
  const gone = runtime?.defeated && runtime.respawnAt > now;
  return `<button type="button" class="node ${node.type}" style="left:${node.x}px;top:${node.y}px" data-action="open-node" data-id="${node.id}" data-testid="node-${node.id}" data-node="${node.id}">
    <span class="node-mark"></span>
    <span class="node-name">${escapeHtml(shortName(node.name))}${gone ? " · gone" : ""}</span>
  </button>`;
}

function shortName(name) {
  return name.replace(" Horde", "").replace(" Camp", "").replace(" Pack", "").replace("Castle ", "");
}

function placesList(state, now) {
  const groups = ["forest", "desert", "mountain"];
  let html = "";
  for (const biome of groups) {
    const nodes = NODE_DEFS.filter((node) => node.biome === biome);
    html += `<h2 style="font-family:Georgia,serif;font-size:22px;margin:12px 0 8px">${escapeHtml(BIOMES[biome].name)} · ${BIOMES[biome].hint}</h2>`;
    html += nodes.map((node) => {
      const runtime = state.nodes[node.id];
      const gone = runtime?.defeated && runtime.respawnAt > now;
      return `<button type="button" class="card-btn" data-action="open-node" data-id="${node.id}" data-testid="place-${node.id}">
        <div class="row"><strong>${escapeHtml(node.name)}</strong><span class="lv">${escapeHtml(TYPE_LABEL[node.type] || node.type)}</span></div>
        <span class="sub">${gone ? `Returns in ${formatDuration(runtime.respawnAt - now)}` : node.level ? `Level ${node.level}` : "Open ground"}</span>
      </button>`;
    }).join("");
  }
  html += `<h2 style="font-family:Georgia,serif;font-size:22px">Lords</h2>`;
  html += KINGDOMS.map((kingdom) => {
    const power = kingdom.basePower + (state.kingdomGrowth || 0) * 12;
    return `<div class="card"><strong>${escapeHtml(kingdom.lord)}</strong><p>${escapeHtml(kingdom.name)} · strength about ${formatNumber(power)}. ${kingdom.node ? "Their castle stands on the map." : "They have no castle. They raid when raids are on."}</p></div>`;
  }).join("");
  return html;
}

function moreScreen() {
  return `<div class="pad">
    <button type="button" class="btn menu-btn" data-action="nav" data-tab="campaign" data-testid="nav-campaign">Goals</button>
    <button type="button" class="btn menu-btn" data-action="nav" data-tab="clan" data-testid="nav-clan">Clan Hartwell</button>
    <button type="button" class="btn menu-btn" data-action="nav" data-tab="reports" data-testid="nav-reports">Battle reports</button>
    <button type="button" class="btn secondary menu-btn" data-action="nav" data-tab="help" data-testid="nav-help">How to play</button>
    <button type="button" class="btn secondary menu-btn" data-action="nav" data-tab="settings" data-testid="nav-settings">Settings</button>
  </div>`;
}

function campaignScreen(state) {
  let chapter = 0;
  const rows = GOALS.map((goal) => {
    const done = !!state.campaign.done[goal.id];
    const head = goal.chapter !== chapter
      ? `<h2 style="font-family:Georgia,serif">${escapeHtml(goal.chapterName)}</h2>`
      : "";
    chapter = goal.chapter;
    return `${head}<article class="card">
      <div class="row"><h3>${escapeHtml(goal.title)}</h3><span class="${done ? "good" : "muted"}">${done ? "Done" : "Open"}</span></div>
      <p>${escapeHtml(goal.desc)}</p>
      <p class="muted">${done ? "Reward added." : "Reward: " + rewardLine(goal.reward)}</p>
      ${done ? "" : `<button type="button" class="btn secondary" data-action="goal-go" data-go="${goal.go}">Go</button>`}
    </article>`;
  }).join("");
  return `<div class="pad"><button type="button" class="btn secondary" data-action="nav" data-tab="more">Back</button>${rows}</div>`;
}

function clanScreen(state, now) {
  const giftReady = state.clan.giftDay !== new Date(now).toISOString().slice(0, 10);
  return `<div class="pad">
    <button type="button" class="btn secondary" data-action="nav" data-tab="more">Back</button>
    <div class="card">
      <h2>${escapeHtml(CLAN.name)}</h2>
      <p>${escapeHtml(CLAN.motto)} These keepers are part of the chronicle on this device. Nothing here uses a network.</p>
      ${giftReady
        ? `<button type="button" class="btn" data-action="claim-gift">Claim today's gift</button><p class="muted">${rewardLine(DAILY_GIFT)}</p>`
        : `<p class="good">Today's gift is already in the stores.</p>`}
    </div>
    ${CLAN.members.map((member) => `<div class="card"><strong>${escapeHtml(member.name)}</strong><p>${escapeHtml(member.role)} · power ${formatNumber(member.power + (state.kingdomGrowth || 0) * 8)}</p></div>`).join("")}
    <div class="card"><strong>You</strong><p>Keeper of Stonehold</p></div>
    ${CLAN_GOALS.map((goal) => {
      const progress = clanProgress(state, goal);
      const claimed = !!state.clan.claimed[goal.id];
      const ready = progress >= goal.goal && !claimed;
      return `<article class="card">
        <h3>${escapeHtml(goal.name)}</h3>
        <p>${escapeHtml(goal.desc)}</p>
        <p>${Math.min(progress, goal.goal)} / ${goal.goal}</p>
        <p class="muted">${rewardLine(goal.reward)}</p>
        ${claimed ? `<p class="good">Claimed.</p>` : ready ? `<button type="button" class="btn" data-action="claim-clan" data-id="${goal.id}">Claim</button>` : `<p class="muted">Still in progress.</p>`}
      </article>`;
    }).join("")}
  </div>`;
}

function reportsScreen(state) {
  const rows = state.reports.length
    ? state.reports.map((report) => `<button type="button" class="card-btn" data-action="open-report" data-id="${report.id}">
        <div class="row"><strong class="${report.win ? "good" : "bad"}">${report.kind === "gather" ? "Gathered" : report.win ? "Victory" : "Defeat"}</strong><span>${escapeHtml(report.targetName || "")}</span></div>
      </button>`).join("")
    : `<div class="card"><p>No battles yet. Win or lose, the report will wait here.</p></div>`;
  return `<div class="pad"><button type="button" class="btn secondary" data-action="nav" data-tab="more">Back</button><div data-testid="report-list">${rows}</div></div>`;
}

function settingsScreen(state) {
  return `<div class="pad">
    <button type="button" class="btn secondary" data-action="nav" data-tab="more">Back</button>
    <div class="card">
      <h2>Settings</h2>
      <p>Neighboring lords sometimes test the walls. Early raids are small.</p>
      <button type="button" class="btn" data-testid="raids-toggle" data-action="toggle-raids">${state.settings.raids ? "Raids: on" : "Raids: off"}</button>
      <button type="button" class="btn danger" data-testid="reset-game" data-action="reset-ask" style="margin-top:8px">Reset game</button>
    </div>
  </div>`;
}

function helpScreen() {
  return `<div class="pad help">
    <button type="button" class="btn secondary" data-action="nav" data-tab="more">Back</button>
    <div class="card">
      <h2>How to play</h2>
      <h3>The keep</h3>
      <p>Upgrade buildings on timers. The Keep's level is the cap for every other building. Farms, the mill, and the quarry work while Stonehold is open and while you are away, up to the warehouse.</p>
      <h3>Soldiers</h3>
      <p>Guardsmen beat riders. Riders beat archers. Archers beat guardsmen. Catapults smash walls and struggle in the open. Titans crush guardsmen and riders, but elementals unmake titans. Drakes smash siege and fear arrows. Elementals unmake titans and drakes, but guardsmen break their focus.</p>
      <h3>The map</h3>
      <p>Drag the map, or open Places. Send troops, and optionally a captain and your hearth drake. Hordes, crypts, and castles are fought on screen: units move, and you tap to cast Mend, Root, or Drake Breath and to drop reserves. Raids that land while you are away are settled for you. Mines bring gold home. The Dust Arena is an instant bout. Lord castles have walls, so bring catapults.</p>
      <h3>Captains, forge, drake</h3>
      <p>Summon a captain with gold for a listed price. Sparring and battles grant XP. Skills open at levels 1, 3, and 5. The forge turns materials from camps and crypts into gear. Name the hearth drake once, feed it, and bring it to battle. It rests afterward.</p>
      <h3>Hartwell and the lords</h3>
      <p>Clan Hartwell is a local circle with goals and a daily gift. Dunmarch, Redfen, Highcairn, and the Ashen Host grow over time. Raids can be turned off in Settings. Goals on the castle banner lead the first season.</p>
    </div>
  </div>`;
}

function renderSheet(state, ui, now, speed) {
  if (!ui.sheet) return "";
  if (ui.sheet.type === "build") return buildSheet(state, ui.sheet.id, now, speed);
  if (ui.sheet.type === "march") return marchSheet(state, ui, ui.sheet.id, now, speed);
  if (ui.sheet.type === "arena") return arenaSheet(state);
  if (ui.sheet.type === "arena-fight") return arenaFightSheet(state, ui, ui.sheet.id);
  return "";
}

function buildSheet(state, id, now, speed) {
  const def = BUILDINGS[id];
  if (!def) return "";
  const level = state.buildings[id]?.level || 0;
  const job = state.buildQueue.find((entry) => entry.building === id);
  const gate = buildingGate(state, id);
  const cost = buildingCost(id, level);
  const lack = canAfford(state.resources, cost);
  const time = buildingTimeMs(id, level) / Math.max(1, speed);
  const queueFull = !job && state.buildQueue.length >= buildSlots(state);
  let reason = gate || (queueFull ? "The build queue is full." : lack ? `Not enough ${lack}.` : "");
  const verb = level === 0 ? "Build" : "Upgrade";
  return `<button type="button" class="backdrop" data-action="close-sheet" aria-label="Close"></button>
    <div class="sheet" role="dialog">
      <div class="handle"></div>
      <p class="kicker">${verb}</p>
      <h2>${escapeHtml(def.name)}</h2>
      <p>${escapeHtml(def.blurb)}</p>
      <p><strong>Now.</strong> ${escapeHtml(nowText(id, level))}</p>
      <p><strong>Next.</strong> ${escapeHtml(level >= def.max ? "Max level." : nowText(id, level + 1))}</p>
      ${job ? `
        <p>Working · <span data-until="${job.finishesAt}">${formatDuration(job.finishesAt - now)}</span></p>
        <button type="button" class="btn secondary" data-action="cancel-build" data-id="${job.id}">Cancel for a partial refund</button>
      ` : `
        <p><strong>Cost.</strong> ${costHtml(state, cost)}</p>
        <p><strong>Time.</strong> ${formatDuration(time)}</p>
        <button type="button" class="btn" data-testid="sheet-upgrade" data-action="upgrade" data-id="${id}" ${reason ? "disabled" : ""}>${reason ? escapeHtml(reason) : verb}</button>
      `}
    </div>`;
}

function marchSheet(state, ui, id, now, speed) {
  const node = nodeById(id);
  if (!node) return "";
  if (node.type === "arena") return arenaSheet(state);
  const runtime = state.nodes[id];
  const gone = runtime?.defeated && runtime.respawnAt > now;
  const troops = {};
  for (const key of TROOP_KEYS) {
    if ((state.troops[key] || 0) <= 0) continue;
    troops[key] = Math.max(0, Math.min(state.troops[key], parseInt(fieldValue(ui, `march-${key}`, String(state.troops[key])), 10) || 0));
  }
  const hero = availableHero(state);
  const withHero = !!(hero && fieldChecked(ui, "march-hero", true));
  const dragonOk = state.dragon.named && dragonReady(state.dragon, now) && !dragonAway(state);
  const withDragon = dragonOk && fieldChecked(ui, "march-dragon", true);
  const estimate = node.type === "mine" ? null : estimateMatch(state, troops, withHero ? hero.id : null, withDragon, id, now);
  const travel = marchMs(node, state.research) / Math.max(1, speed);
  return `<button type="button" class="backdrop" data-action="close-sheet" aria-label="Close"></button>
    <div class="sheet" role="dialog">
      <div class="handle"></div>
      <p class="kicker">${escapeHtml(BIOMES[node.biome]?.name || "")} · ${escapeHtml(TYPE_LABEL[node.type] || "")}</p>
      <h2>${escapeHtml(node.name)}</h2>
      ${node.lord ? `<p>${escapeHtml(node.lord)}</p>` : ""}
      ${gone ? `<p>They scattered. Back in ${formatDuration(runtime.respawnAt - now)}.</p>` : ""}
      ${node.type === "mine"
        ? `<p>Send at least ${node.minTroops || 5} troops. They hold the seam, then walk the gold home. About ${node.gatherGold} gold.</p>`
        : `<p data-testid="outlook">${escapeHtml(estimate?.outlook || "")}</p>
           <p>Yours ${formatNumber(estimate?.attack || 0)} · Theirs ${formatNumber(estimate?.defense || 0)}</p>
           ${node.wall ? `<p>Walls stand at level ${node.wall}. Catapults matter here.</p>` : ""}
           <p>${escapeHtml(rewardLine(node.reward || {}))}</p>`}
      ${Object.entries(troops).length ? Object.keys(troops).map((key) => stepper(ui, `march-${key}`, `march-count-${key}`, UNITS[key].plural, state.troops[key])).join("") : `<p>No troops are home.</p>`}
      ${hero ? `<label class="check"><input type="checkbox" data-testid="march-hero" data-keep="march-hero" data-hero="${hero.id}" ${withHero ? "checked" : ""}> Bring ${escapeHtml(heroDef(hero.defId).name)}</label>` : `<p class="muted">No captain is free.</p>`}
      ${dragonOk ? `<label class="check"><input type="checkbox" data-testid="march-dragon" data-keep="march-dragon" ${withDragon ? "checked" : ""}> Bring ${escapeHtml(state.dragon.name)}</label>` : `<p class="muted">${state.dragon.named ? `${escapeHtml(state.dragon.name)} is resting or already out.` : "The hearth drake is not hatched."}</p>`}
      <p>March ${formatDuration(travel)}. ${node.type === "mine" ? `Gathering ${formatDuration((node.gatherMs || 0) / Math.max(1, speed))}, then the walk home.` : "On arrival you watch the fight. Tap spells, and drop anyone held in reserve on your half of the field. Survivors walk home."}</p>
      <button type="button" class="btn" data-testid="march-send" data-action="send-march" data-id="${node.id}" ${gone ? "disabled" : ""}>${gone ? "Scattered" : node.type === "mine" ? "Send to gather" : "Send march"}</button>
    </div>`;
}

function stepper(ui, key, testid, label, max) {
  const value = fieldValue(ui, key, String(max));
  return `<div class="row"><strong>${escapeHtml(label)}</strong><span>Home ${max}</span></div>
    <div class="stepper">
      <button type="button" data-action="step" data-field="${key}" data-dir="-1" data-max="${max}" aria-label="Fewer ${escapeHtml(label)}">−</button>
      <input data-testid="${testid}" data-keep="${key}" inputmode="numeric" value="${escapeHtml(value)}" aria-label="${escapeHtml(label)}">
      <button type="button" data-action="step" data-field="${key}" data-dir="1" data-max="${max}" aria-label="More ${escapeHtml(label)}">+</button>
    </div>`;
}

function availableHero(state) {
  return state.heroes.find((hero) => !heroAway(state, hero.id)) || null;
}

function arenaSheet(state) {
  return `<button type="button" class="backdrop" data-action="close-sheet" aria-label="Close"></button>
    <div class="sheet" role="dialog">
      <div class="handle"></div>
      <p class="kicker">Sunscarp</p>
      <h2>Dust Arena</h2>
      <p>Bouts are fought at once with troops you send. Losses are real. Wins pay a listed purse.</p>
      ${ARENAS.map((foe) => `<article class="card">
        <h3>${escapeHtml(foe.name)}</h3>
        <p>Tier ${foe.tier}. ${troopLine(foe.troops)}</p>
        <p class="muted">Purse ${rewardLine(foe.reward)}. Wins ${state.arenaWins[foe.id] || 0}.</p>
        <button type="button" class="btn" data-action="open-arena-fight" data-id="${foe.id}">Fight</button>
      </article>`).join("")}
    </div>`;
}

function arenaFightSheet(state, ui, id) {
  const foe = ARENAS.find((entry) => entry.id === id);
  if (!foe) return "";
  const present = TROOP_KEYS.filter((key) => (state.troops[key] || 0) > 0);
  return `<button type="button" class="backdrop" data-action="close-sheet" aria-label="Close"></button>
    <div class="sheet" role="dialog">
      <div class="handle"></div>
      <h2>${escapeHtml(foe.name)}</h2>
      <p>They field ${troopLine(foe.troops)}.</p>
      ${present.map((key) => stepper(ui, `arena-${key}`, `arena-count-${key}`, UNITS[key].plural, state.troops[key])).join("")}
      ${availableHero(state) ? `<label class="check"><input type="checkbox" data-keep="arena-hero" data-hero="${availableHero(state).id}" ${fieldChecked(ui, "arena-hero", true) ? "checked" : ""}> Bring ${escapeHtml(heroDef(availableHero(state).defId).name)}</label>` : ""}
      <button type="button" class="btn" data-action="send-arena" data-id="${foe.id}">Enter the arena</button>
    </div>`;
}

function renderModal(state, ui, now) {
  if (!ui.modal) return "";
  if (ui.modal.type === "intro") return introModal(ui.modal.recovered);
  if (ui.modal.type === "offline") return offlineModal(ui.modal.summary);
  if (ui.modal.type === "report") return reportModal(state, ui.modal.id);
  if (ui.modal.type === "reset") return resetModal();
  return "";
}

function introModal(recovered) {
  return `<div class="modal-card" data-testid="modal-intro">
    <p class="kicker">Stonehold</p>
    <h2>The hearth is cold</h2>
    <p>${recovered
      ? "The previous chronicle was damaged. A backup was kept on this device, and a new keep is ready."
      : "You are the new keeper. The yard is quiet, the lords beyond the wood are not, and a dragon egg waits under the stones."}</p>
    <button type="button" class="btn" data-testid="btn-begin" data-action="begin">Take the keep</button>
  </div>`;
}

function offlineModal(summary) {
  const gains = RESOURCE_KEYS.filter((key) => Math.abs(summary?.gained?.[key] || 0) >= 1)
    .map((key) => `<li>${summary.gained[key] >= 0 ? "+" : ""}${formatNumber(summary.gained[key])} ${labelOf(key).toLowerCase()}</li>`)
    .join("");
  const lines = [
    ...(summary?.builds || []),
    ...(summary?.trained || []),
    ...(summary?.battles || []),
    ...(summary?.mines || []),
    ...(summary?.raids || []),
    ...(summary?.studies || []),
    ...(summary?.goals || []).map((title) => `Goal complete: ${title}`),
  ];
  return `<button type="button" class="backdrop" data-action="close-modal" aria-label="Close"></button>
    <div class="modal-card" data-testid="modal-offline">
      <p class="kicker">Chronicle</p>
      <h2>While you were away</h2>
      <p>${formatDuration(summary?.awayMs || 0)}</p>
      ${gains ? `<ul>${gains}</ul>` : `<p>The stores were already full.</p>`}
      ${lines.map((line) => `<p>${escapeHtml(line)}</p>`).join("")}
      <button type="button" class="btn" data-action="close-modal">Continue</button>
    </div>`;
}

function reportModal(state, id) {
  const report = state.reports.find((entry) => entry.id === id) || state.reports[0];
  if (!report) return "";
  const headline = report.kind === "gather" ? "Gathered" : report.win ? "Victory" : "Defeat";
  return `<button type="button" class="backdrop" data-action="close-modal" aria-label="Close"></button>
    <div class="modal-card">
      <p class="kicker">Battle report</p>
      <h2 class="${report.win ? "report-win" : "report-loss"}" data-testid="report-result">${headline}</h2>
      <p>${escapeHtml(report.targetName || "")}${report.typeLabel ? ` · ${escapeHtml(String(report.typeLabel))}` : ""}</p>
      <p><em>${escapeHtml(report.narrative || "")}</em></p>
      ${report.kind === "gather" ? "" : `<div class="split">
        <div class="mini"><strong>Stonehold</strong><p>${lossBlock(report.youTroops, report.youLosses)}</p></div>
        <div class="mini"><strong>${escapeHtml(report.targetName || "Foe")}</strong><p>${lossBlock(report.foeTroops, report.foeLosses)}</p></div>
      </div>`}
      ${report.wallLevel ? `<p>Wall level ${report.wallLevel}. Damage ${formatNumber(report.wallDamage || 0)}.</p>` : ""}
      ${Object.keys(report.loot || {}).length ? `<p class="good">Loot: ${rewardLine(report.loot)}</p>` : ""}
      ${Object.keys(report.stolen || {}).length ? `<p class="bad">Stolen: ${rewardLine(report.stolen)}</p>` : ""}
      ${report.heroXp ? `<p>Captain gained ${report.heroXp} XP.</p>` : ""}
      ${report.withDragon ? `<p>The hearth drake fought and now rests.</p>` : ""}
      <button type="button" class="btn" data-testid="report-close" data-action="close-modal">Close</button>
    </div>`;
}

function resetModal() {
  return `<div class="modal-card">
    <h2>Erase Stonehold?</h2>
    <p>This deletes the chronicle on this device. A damaged-save backup, if you have one, is left alone.</p>
    <div class="inline-btns">
      <button type="button" class="btn secondary" data-action="close-modal">Cancel</button>
      <button type="button" class="btn danger" data-testid="reset-confirm" data-action="reset-confirm">Erase and restart</button>
    </div>
  </div>`;
}

function lossBlock(troops, losses) {
  const keys = Object.keys({ ...(troops || {}), ...(losses || {}) });
  if (!keys.length) return "None";
  return keys.map((key) => {
    const had = Math.floor(troops?.[key] || 0);
    const lost = Math.floor(losses?.[key] || 0);
    if (!had && !lost) return "";
    const name = UNITS[key]?.plural || key;
    return `${had} ${name} −${lost}`;
  }).filter(Boolean).join("<br>") || "None";
}

function troopLine(troops) {
  const parts = [];
  for (const key of TROOP_KEYS) {
    const n = Math.floor(troops?.[key] || 0);
    if (n) parts.push(`${n} ${n === 1 ? UNITS[key].name : UNITS[key].plural}`);
  }
  return parts.join(", ") || "nobody";
}

function rewardLine(bag) {
  const parts = [];
  for (const [key, amount] of Object.entries(bag || {})) {
    if (amount) parts.push(`${amount} ${labelOf(key).toLowerCase()}`);
  }
  return parts.join(", ");
}

function costHtml(state, cost) {
  return Object.entries(cost || {}).filter(([, amount]) => amount).map(([key, amount]) => {
    const lack = (state.resources[key] || 0) < amount;
    return `<span class="${lack ? "lack" : ""}">${formatNumber(amount)} ${labelOf(key).toLowerCase()}</span>`;
  }).join(" · ");
}

function mountMap(ui) {
  mapCleanup?.();
  const wrap = document.getElementById("map-wrap");
  const world = document.getElementById("map-world");
  if (!wrap || !world) return;
  if (!ui.mapInit && wrap.clientWidth > 0) {
    ui.cam.x = wrap.clientWidth / 2 - HOME.x;
    ui.cam.y = wrap.clientHeight / 2 - HOME.y;
    ui.mapInit = true;
  }
  const apply = () => {
    const minX = Math.min(24, wrap.clientWidth - MAP_W - 24);
    const maxX = 24;
    const minY = Math.min(24, wrap.clientHeight - MAP_H - 24);
    const maxY = 24;
    ui.cam.x = Math.max(minX, Math.min(maxX, ui.cam.x));
    ui.cam.y = Math.max(minY, Math.min(maxY, ui.cam.y));
    world.style.transform = `translate(${Math.round(ui.cam.x)}px, ${Math.round(ui.cam.y)}px)`;
  };
  apply();
  let drag = null;
  const onMove = (event) => {
    if (!drag) return;
    ui.cam.x = drag.ox + (event.clientX - drag.x);
    ui.cam.y = drag.oy + (event.clientY - drag.y);
    apply();
  };
  const onUp = (event) => {
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
    if (!drag) return;
    const moved = Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > 8;
    drag = null;
    if (moved) {
      suppressClick = true;
      setTimeout(() => {
        suppressClick = false;
      }, 120);
    }
  };
  const onDown = (event) => {
    if (event.button != null && event.button !== 0) return;
    drag = { x: event.clientX, y: event.clientY, ox: ui.cam.x, oy: ui.cam.y };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };
  wrap.addEventListener("pointerdown", onDown);
  mapCleanup = () => {
    wrap.removeEventListener("pointerdown", onDown);
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
  };
}

export function readMarchOrder(prefix = "march") {
  const troops = {};
  for (const key of TROOP_KEYS) {
    const input = document.querySelector(`[data-testid="${prefix}-count-${key}"]`);
    if (!input) continue;
    const n = Math.floor(Number(input.value));
    if (n > 0) troops[key] = n;
  }
  const heroBox = document.querySelector(`[data-keep="${prefix}-hero"]`);
  const dragonBox = document.querySelector(`[data-keep="${prefix}-dragon"]`);
  return {
    troops,
    heroId: heroBox?.checked ? heroBox.dataset.hero : null,
    withDragon: !!dragonBox?.checked,
  };
}
