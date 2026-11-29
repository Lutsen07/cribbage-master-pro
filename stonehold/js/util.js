/** Small shared helpers. No DOM. */

export function clamp(n, lo, hi) {
  return Math.max(lo, Math.min(hi, n));
}

export function sumTroops(troops) {
  let n = 0;
  if (!troops) return 0;
  for (const v of Object.values(troops)) n += Number(v) || 0;
  return n;
}

export function formatNumber(n) {
  const v = Math.floor(Number(n) || 0);
  const sign = v < 0 ? "-" : "";
  const a = Math.abs(v);
  if (a >= 1_000_000) {
    return sign + trim1(a / 1_000_000) + "m";
  }
  if (a >= 10_000) {
    return sign + trim1(a / 1_000) + "k";
  }
  return sign + String(a);
}

function trim1(n) {
  return n.toFixed(1).replace(/\.0$/, "");
}

export function formatDuration(ms) {
  let s = Math.ceil(Math.max(0, ms) / 1000);
  const d = Math.floor(s / 86400);
  s -= d * 86400;
  const h = Math.floor(s / 3600);
  s -= h * 3600;
  const m = Math.floor(s / 60);
  const rs = s - m * 60;
  if (d > 0) return m > 0 || h > 0 ? `${d}d ${h}h` : `${d}d`;
  if (h > 0) return m ? `${h}h ${m}m` : `${h}h`;
  if (m > 0) return rs ? `${m}m ${rs}s` : `${m}m`;
  return `${rs}s`;
}

export function formatRate(perSec) {
  const perMin = perSec * 60;
  if (perMin >= 10) return `${Math.round(perMin)}/min`;
  return `${perMin.toFixed(1)}/min`;
}

/** Mulberry32. Returns a function yielding floats in [0, 1). */
export function mulberry32(seed) {
  let a = Number(seed) >>> 0;
  if (a === 0) a = 0x1a2b3c4d;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(str) {
  let h = 2166136261;
  const s = String(str);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function dayKey(now) {
  return new Date(now).toISOString().slice(0, 10);
}

export function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => {
    switch (c) {
      case "&": return "&amp;";
      case "<": return "&lt;";
      case ">": return "&gt;";
      case '"': return "&quot;";
      default: return "&#39;";
    }
  });
}
