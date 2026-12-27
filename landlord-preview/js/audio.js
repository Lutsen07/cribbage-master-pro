/** Original synthesized cues. No sample files. Starts locked until the first tap. */
const PREF_KEY = "landlord-preview-prefs";

let ctx = null;
let unlocked = false;
let prefs = { mute: false, fewer: false, night: true };

export function loadPrefs() {
  try {
    const raw = JSON.parse(localStorage.getItem(PREF_KEY) || "null");
    if (raw && typeof raw === "object") {
      prefs.mute = !!raw.mute;
      prefs.fewer = !!raw.fewer;
      prefs.night = raw.night !== false;
    }
  } catch {
    prefs = { mute: false, fewer: false, night: true };
  }
  return { ...prefs };
}

export function savePrefs(next) {
  prefs = { mute: !!next.mute, fewer: !!next.fewer, night: next.night !== false };
  localStorage.setItem(PREF_KEY, JSON.stringify(prefs));
  return { ...prefs };
}

export function getPrefs() {
  return { ...prefs };
}

export function unlockAudio() {
  unlocked = true;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  if (!ctx) ctx = new AC();
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
}

function tone(freq, dur, type, gain, delay = 0) {
  if (!unlocked || prefs.mute || !ctx) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g);
  g.connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

export function playSound(kind) {
  if (!unlocked || prefs.mute) return;
  if (kind === "roll") { tone(180, 0.08, "square", 0.04); tone(240, 0.1, "square", 0.03, 0.06); }
  else if (kind === "hop") tone(420, 0.05, "triangle", 0.03);
  else if (kind === "buy") { tone(520, 0.08, "sine", 0.05); tone(780, 0.12, "sine", 0.04, 0.07); }
  else if (kind === "rent") { tone(660, 0.06, "triangle", 0.04); tone(880, 0.08, "triangle", 0.03, 0.05); }
  else if (kind === "go") { tone(392, 0.1, "sine", 0.05); tone(523, 0.14, "sine", 0.04, 0.08); }
  else if (kind === "tax") tone(160, 0.16, "sawtooth", 0.03);
  else if (kind === "card") tone(300, 0.12, "triangle", 0.035);
  else if (kind === "jail") { tone(140, 0.18, "square", 0.03); tone(110, 0.2, "square", 0.025, 0.1); }
  else if (kind === "build") tone(240, 0.08, "square", 0.03);
  else if (kind === "win") { tone(523, 0.12, "sine", 0.05); tone(659, 0.12, "sine", 0.04, 0.1); tone(784, 0.2, "sine", 0.04, 0.2); }
  else tone(360, 0.05, "sine", 0.025);
}
