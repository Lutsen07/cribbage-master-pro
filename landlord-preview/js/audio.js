/** Original synthesized cues. No sample files. Starts locked until the first tap. */
const PREF_KEY = "landlord-preview-prefs";

let ctx = null;
let unlocked = false;
let prefs = { mute: false, fewer: false, night: true, music: false };
let musicTimer = 0;
let musicStep = 0;

export function loadPrefs() {
  try {
    const raw = JSON.parse(localStorage.getItem(PREF_KEY) || "null");
    if (raw && typeof raw === "object") {
      prefs.mute = !!raw.mute;
      prefs.fewer = !!raw.fewer;
      prefs.night = raw.night !== false;
      prefs.music = !!raw.music;
    }
  } catch {
    prefs = { mute: false, fewer: false, night: true, music: false };
  }
  return { ...prefs };
}

export function savePrefs(next) {
  prefs = { mute: !!next.mute, fewer: !!next.fewer, night: next.night !== false, music: !!next.music };
  if (!prefs.music || prefs.mute) stopMusic();
  else startMusic();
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
  if (prefs.music && !prefs.mute) startMusic();
}

function stopMusic() {
  window.clearTimeout(musicTimer);
  musicTimer = 0;
}

function startMusic() {
  if (!unlocked || !ctx || prefs.mute || !prefs.music || musicTimer) return;
  const notes = [262, 330, 392, 330, 294, 349, 440, 349];
  const tick = () => {
    musicTimer = 0;
    if (!unlocked || !ctx || prefs.mute || !prefs.music) return;
    const freq = notes[musicStep % notes.length];
    musicStep += 1;
    tone(freq, 0.42, "sine", 0.018);
    tone(freq / 2, 0.5, "triangle", 0.01, 0.02);
    musicTimer = window.setTimeout(tick, 640);
  };
  tick();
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
  if (kind === "roll") { tone(140, 0.07, "square", 0.045); tone(190, 0.08, "square", 0.035, 0.05); tone(120, 0.1, "triangle", 0.03, 0.1); }
  else if (kind === "hop") tone(420, 0.05, "triangle", 0.03);
  else if (kind === "buy") { tone(523, 0.08, "sine", 0.05); tone(659, 0.1, "sine", 0.04, 0.07); tone(784, 0.14, "sine", 0.035, 0.14); }
  else if (kind === "rent") { tone(740, 0.05, "triangle", 0.04); tone(494, 0.1, "triangle", 0.035, 0.05); }
  else if (kind === "go") { tone(392, 0.1, "sine", 0.05); tone(523, 0.12, "sine", 0.045, 0.08); tone(659, 0.16, "sine", 0.04, 0.18); }
  else if (kind === "tax") tone(160, 0.16, "sawtooth", 0.03);
  else if (kind === "card" || kind === "chance" || kind === "chest") { tone(880, 0.05, "triangle", 0.03); tone(660, 0.08, "triangle", 0.03, 0.05); tone(990, 0.1, "sine", 0.025, 0.1); }
  else if (kind === "jail") { tone(110, 0.16, "square", 0.035); tone(82, 0.22, "square", 0.03, 0.12); }
  else if (kind === "build" || kind === "hotel") { tone(196, 0.06, "square", 0.035); tone(247, 0.08, "square", 0.03, 0.06); tone(330, 0.12, "triangle", 0.03, 0.12); }
  else if (kind === "win") { tone(523, 0.12, "sine", 0.05); tone(659, 0.12, "sine", 0.045, 0.1); tone(784, 0.14, "sine", 0.04, 0.2); tone(1046, 0.28, "sine", 0.04, 0.32); }
  else tone(360, 0.05, "sine", 0.025);
}

export function tapFeel(kind = "tap") {
  try {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate(kind === "roll" ? 16 : 8);
    }
  } catch {
    // iPad Safari has no vibration motor; the visual press still runs.
  }
  if (typeof document === "undefined") return;
  document.body.classList.remove("press-feel");
  void document.body.offsetWidth;
  document.body.classList.add("press-feel");
  window.setTimeout(() => document.body.classList.remove("press-feel"), 140);
}
