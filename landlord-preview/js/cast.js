/** Original Landlord cast. Not based on any published game art. */
export function castSvg(who) {
  if (who === "willa") {
    return `<svg viewBox="0 0 120 140" aria-hidden="true">
      <ellipse cx="60" cy="132" rx="34" ry="6" fill="rgba(0,0,0,0.22)"/>
      <path d="M38 78c2 28 8 46 22 48 16-2 22-20 24-48" fill="#1f6f54"/>
      <path d="M42 82h36v10H42z" fill="#e9c46a"/>
      <circle cx="60" cy="46" r="24" fill="#f0c7a4"/>
      <path d="M36 42c4-22 44-22 48 2-8-8-40-8-48-2z" fill="#3b2a22"/>
      <circle cx="51" cy="46" r="5" fill="none" stroke="#1c1915" stroke-width="2"/>
      <circle cx="69" cy="46" r="5" fill="none" stroke="#1c1915" stroke-width="2"/>
      <path d="M56 46h8" stroke="#1c1915" stroke-width="2"/>
      <circle cx="51" cy="46" r="1.6" fill="#1c1915"/>
      <circle cx="69" cy="46" r="1.6" fill="#1c1915"/>
      <path d="M52 58c6 5 12 5 18 0" fill="none" stroke="#1c1915" stroke-width="2"/>
      <circle cx="46" cy="54" r="3" fill="#e7a08a" opacity="0.7"/>
      <circle cx="74" cy="54" r="3" fill="#e7a08a" opacity="0.7"/>
      <rect x="78" y="86" width="16" height="22" rx="3" fill="#f4efe4" stroke="#1c1915"/>
      <path d="M82 92h8M82 98h8" stroke="#1c1915"/>
    </svg>`;
  }
  if (who === "ned") {
    return `<svg viewBox="0 0 120 140" aria-hidden="true">
      <ellipse cx="60" cy="132" rx="34" ry="6" fill="rgba(0,0,0,0.22)"/>
      <path d="M36 80c4 30 10 46 24 48 16-2 22-18 26-48" fill="#1f4e79"/>
      <path d="M40 84h40l-4 12H44z" fill="#e9c46a"/>
      <circle cx="60" cy="46" r="23" fill="#e7c2a0"/>
      <path d="M38 38h44v8H38z" fill="#243444"/>
      <circle cx="52" cy="48" r="2.2" fill="#1c1915"/>
      <circle cx="68" cy="48" r="2.2" fill="#1c1915"/>
      <path d="M54 60c5 3 9 3 14 0" fill="none" stroke="#1c1915" stroke-width="2"/>
      <rect x="44" y="100" width="32" height="20" rx="3" fill="#f7f1e6" stroke="#1c1915"/>
      <path d="M50 108h20M50 114h14" stroke="#1c1915"/>
    </svg>`;
  }
  return `<svg viewBox="0 0 120 140" aria-hidden="true">
    <ellipse cx="60" cy="132" rx="34" ry="6" fill="rgba(0,0,0,0.22)"/>
    <path d="M38 78c3 30 9 46 22 48 15-2 22-18 24-48" fill="#3d4f3a"/>
    <circle cx="60" cy="46" r="23" fill="#d7b08c"/>
    <path d="M36 40c6-18 42-18 48 2v6H36z" fill="#243028"/>
    <circle cx="52" cy="48" r="2.2" fill="#1c1915"/>
    <circle cx="68" cy="48" r="2.2" fill="#1c1915"/>
    <path d="M54 60c5 3 9 3 14 0" fill="none" stroke="#1c1915" stroke-width="2"/>
    <rect x="82" y="62" width="8" height="22" rx="3" fill="#c9a227"/>
    <circle cx="86" cy="58" r="8" fill="#f4d27a"/>
    <circle cx="86" cy="58" r="4" fill="#fff6d0"/>
  </svg>`;
}

export function shortFor(kind) {
  if (kind === "buy") return { who: "willa", title: "Willa", line: "The deed is yours." };
  if (kind === "go") return { who: "ned", title: "Ned", line: "Salary from the bank." };
  if (kind === "jail") return { who: "juniper", title: "Juniper", line: "This way to the cells." };
  if (kind === "win") return { who: "willa", title: "Willa", line: "The block is settled." };
  if (kind === "tax") return { who: "ned", title: "Ned", line: "The bank takes the tax." };
  return null;
}
