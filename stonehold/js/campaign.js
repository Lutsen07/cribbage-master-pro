import { CLAN_GOALS, GOALS } from "./data.js";

export function applyCampaign(state) {
  const finished = [];
  if (!state.campaign) state.campaign = { done: {} };
  if (!state.campaign.done) state.campaign.done = {};
  for (const goal of GOALS) {
    if (state.campaign.done[goal.id]) continue;
    let passed = false;
    try {
      passed = !!goal.test(state);
    } catch {
      passed = false;
    }
    if (!passed) continue;
    state.campaign.done[goal.id] = true;
    for (const [key, amount] of Object.entries(goal.reward || {})) {
      state.resources[key] = (state.resources[key] || 0) + amount;
    }
    finished.push(goal);
  }
  return finished;
}

export function nextGoal(state) {
  return GOALS.find((goal) => !state.campaign?.done?.[goal.id]) || null;
}

export function clanProgress(state, goal) {
  if (goal.metric === "hordes") return state.stats?.wins?.horde || 0;
  if (goal.metric === "keep") return state.buildings?.keep?.level || 0;
  if (goal.metric === "trained") {
    const trained = state.stats?.trained || {};
    return Object.values(trained).reduce((sum, n) => sum + (n || 0), 0);
  }
  return 0;
}

export function clanGoalById(id) {
  return CLAN_GOALS.find((goal) => goal.id === id) || null;
}
