/** Original Landlord cast. Not based on any published game art. */
export function castSvg(who) {
  if (who === "willa") {
    return `<svg viewBox="0 0 80 96" aria-hidden="true">
      <ellipse cx="40" cy="90" rx="22" ry="5" fill="rgba(0,0,0,0.18)"/>
      <rect x="24" y="46" width="32" height="36" rx="10" fill="#1f6f54"/>
      <circle cx="40" cy="30" r="16" fill="#f0c7a4"/>
      <path d="M24 28c2-14 30-14 32 0" fill="#3b2a22"/>
      <circle cx="34" cy="30" r="3.2" fill="none" stroke="#1c1915" stroke-width="1.6"/>
      <circle cx="46" cy="30" r="3.2" fill="none" stroke="#1c1915" stroke-width="1.6"/>
      <path d="M37 30h6" stroke="#1c1915" stroke-width="1.4"/>
      <path d="M34 38c4 3 8 3 12 0" fill="none" stroke="#1c1915" stroke-width="1.4"/>
      <rect x="52" y="54" width="10" height="14" rx="2" fill="#e9c46a"/>
    </svg>`;
  }
  if (who === "ned") {
    return `<svg viewBox="0 0 80 96" aria-hidden="true">
      <ellipse cx="40" cy="90" rx="22" ry="5" fill="rgba(0,0,0,0.18)"/>
      <rect x="22" y="48" width="36" height="34" rx="8" fill="#1f4e79"/>
      <rect x="28" y="52" width="24" height="8" rx="2" fill="#e9c46a"/>
      <circle cx="40" cy="30" r="15" fill="#e7c2a0"/>
      <path d="M26 24h28v6H26z" fill="#2c3e50"/>
      <circle cx="35" cy="31" r="1.6" fill="#1c1915"/>
      <circle cx="45" cy="31" r="1.6" fill="#1c1915"/>
      <rect x="30" y="64" width="20" height="14" rx="2" fill="#f4efe4"/>
    </svg>`;
  }
  return `<svg viewBox="0 0 80 96" aria-hidden="true">
    <ellipse cx="40" cy="90" rx="22" ry="5" fill="rgba(0,0,0,0.18)"/>
    <rect x="24" y="46" width="32" height="36" rx="9" fill="#3d4f3a"/>
    <circle cx="40" cy="30" r="15" fill="#d7b08c"/>
    <path d="M25 26c4-12 26-12 30 0v4H25z" fill="#243028"/>
    <circle cx="35" cy="31" r="1.6" fill="#1c1915"/>
    <circle cx="45" cy="31" r="1.6" fill="#1c1915"/>
    <rect x="54" y="40" width="6" height="16" rx="2" fill="#e9c46a"/>
    <circle cx="57" cy="38" r="5" fill="#f4d27a"/>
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
