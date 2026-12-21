/** Original Landlord cast. Larger figures, three expressions. Not based on published art. */
function face(mood) {
  const mouth = mood === "grin"
    ? `<path d="M46 78c8 10 20 10 28 0" fill="none" stroke="#1c1915" stroke-width="3"/>`
    : mood === "stern"
      ? `<path d="M48 82h24" stroke="#1c1915" stroke-width="3"/>`
      : `<path d="M50 80c6 4 14 4 20 0" fill="none" stroke="#1c1915" stroke-width="3"/>`;
  const brows = mood === "stern"
    ? `<path d="M44 58l12 4M76 62l-12 4" stroke="#1c1915" stroke-width="3"/>`
    : "";
  return `${brows}<circle cx="52" cy="66" r="3" fill="#1c1915"/><circle cx="72" cy="66" r="3" fill="#1c1915"/>${mouth}`;
}

export function castSvg(who, mood = "smile") {
  if (who === "willa") {
    return `<svg viewBox="0 0 160 220" aria-hidden="true">
      <ellipse cx="80" cy="208" rx="48" ry="8" fill="rgba(0,0,0,.22)"/>
      <path d="M48 120c4 48 14 72 32 76 20-4 30-28 34-76" fill="#1f6f54"/>
      <path d="M56 128h48v14H56z" fill="#e9c46a"/>
      <circle cx="80" cy="72" r="36" fill="#f0c7a4"/>
      <path d="M46 66c6-34 62-34 68 4-12-12-56-12-68-4z" fill="#3b2a22"/>
      <circle cx="66" cy="70" r="8" fill="none" stroke="#1c1915" stroke-width="3"/>
      <circle cx="94" cy="70" r="8" fill="none" stroke="#1c1915" stroke-width="3"/>
      <path d="M74 70h12" stroke="#1c1915" stroke-width="3"/>
      ${face(mood)}
      <rect x="108" y="140" width="22" height="32" rx="3" fill="#f7f1e6" stroke="#1c1915" stroke-width="2"/>
      <path d="M114 150h10M114 158h10" stroke="#1c1915"/>
    </svg>`;
  }
  if (who === "ned") {
    return `<svg viewBox="0 0 160 220" aria-hidden="true">
      <ellipse cx="80" cy="208" rx="48" ry="8" fill="rgba(0,0,0,.22)"/>
      <path d="M46 122c6 50 16 72 34 76 20-4 30-26 36-76" fill="#1f4e79"/>
      <path d="M54 132h52l-4 16H58z" fill="#e9c46a"/>
      <circle cx="80" cy="72" r="34" fill="#e7c2a0"/>
      <path d="M48 58h64v12H48z" fill="#243444"/>
      ${face(mood)}
      <rect x="58" y="156" width="44" height="28" rx="3" fill="#f7f1e6" stroke="#1c1915" stroke-width="2"/>
      <path d="M66 166h28M66 174h18" stroke="#1c1915"/>
    </svg>`;
  }
  return `<svg viewBox="0 0 160 220" aria-hidden="true">
    <ellipse cx="80" cy="208" rx="48" ry="8" fill="rgba(0,0,0,.22)"/>
    <path d="M48 122c5 48 14 72 32 76 20-4 30-28 34-76" fill="#3d4f3a"/>
    <circle cx="80" cy="72" r="34" fill="#d7b08c"/>
    <path d="M48 62c8-28 56-28 64 4v8H48z" fill="#243028"/>
    ${face(mood)}
    <rect x="112" y="100" width="10" height="36" rx="4" fill="#c9a227"/>
    <circle cx="117" cy="94" r="12" fill="#f4d27a"/>
    <circle cx="117" cy="94" r="6" fill="#fff6d0"/>
  </svg>`;
}

export function shortFor(kind) {
  if (kind === "buy") return { who: "willa", title: "Willa", line: "The deed is yours.", mood: "grin" };
  if (kind === "go") return { who: "ned", title: "Ned", line: "Salary from the bank.", mood: "grin" };
  if (kind === "jail") return { who: "juniper", title: "Juniper", line: "This way to the cells.", mood: "stern" };
  if (kind === "win") return { who: "willa", title: "Willa", line: "The block is settled.", mood: "grin" };
  if (kind === "tax") return { who: "ned", title: "Ned", line: "The bank takes the tax.", mood: "stern" };
  if (kind === "build") return { who: "willa", title: "Willa", line: "A new roof goes up.", mood: "smile" };
  if (kind === "mortgage") return { who: "ned", title: "Ned", line: "The deed is pledged.", mood: "stern" };
  if (kind === "auction") return { who: "ned", title: "Ned", line: "Going once.", mood: "smile" };
  if (kind === "trade") return { who: "willa", title: "Willa", line: "A fair swap.", mood: "smile" };
  if (kind === "bust") return { who: "juniper", title: "Juniper", line: "The books are closed.", mood: "stern" };
  return null;
}
