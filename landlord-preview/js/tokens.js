/** Original shaded tokens. Not copied from any published set. */
export function tokenSvg(id) {
  const common = `viewBox="0 0 64 64" aria-hidden="true"`;
  switch (id) {
    case "scottie":
      return `<svg ${common}><ellipse cx="32" cy="54" rx="16" ry="5" fill="rgba(0,0,0,.25)"/><path d="M14 40c0-10 6-16 12-16 2-8 8-12 14-8 4 2 6 8 4 12 8 2 12 10 8 18-6 4-28 6-38-6z" fill="#2b211c"/><path d="M20 28c2-10 10-14 16-8" fill="none" stroke="#5a4638" stroke-width="3"/><circle cx="24" cy="36" r="2" fill="#f4efe4"/></svg>`;
    case "tophat":
      return `<svg ${common}><ellipse cx="32" cy="54" rx="18" ry="5" fill="rgba(0,0,0,.25)"/><path d="M18 28h28l-3 14H21z" fill="#1c1915"/><path d="M22 28c0-12 20-12 20 0" fill="#111"/><rect x="10" y="40" width="44" height="8" rx="2" fill="#111"/><rect x="18" y="36" width="28" height="4" fill="#c9a227"/></svg>`;
    case "racecar":
      return `<svg ${common}><ellipse cx="32" cy="54" rx="18" ry="5" fill="rgba(0,0,0,.25)"/><path d="M8 36h40c6 0 10 4 8 8H10c-4 0-6-4-2-8z" fill="#c0392b"/><path d="M18 36c2-8 8-12 16-10 4 1 8 6 8 10z" fill="#f7f1e6"/><circle cx="18" cy="46" r="5" fill="#1c1915"/><circle cx="44" cy="46" r="5" fill="#1c1915"/><circle cx="18" cy="46" r="2" fill="#ddd"/><circle cx="44" cy="46" r="2" fill="#ddd"/></svg>`;
    case "battleship":
      return `<svg ${common}><ellipse cx="32" cy="54" rx="18" ry="5" fill="rgba(0,0,0,.25)"/><path d="M8 40h48l-6 10H14z" fill="#1f4e79"/><path d="M16 40l4-8h24l4 8z" fill="#5d6d7e"/><rect x="30" y="22" width="4" height="10" fill="#1c1915"/><path d="M34 22l8 4h-8z" fill="#c0392b"/></svg>`;
    case "thimble":
      return `<svg ${common}><ellipse cx="32" cy="54" rx="14" ry="5" fill="rgba(0,0,0,.25)"/><path d="M20 18h24l6 30H14z" fill="#c5ccd6"/><path d="M22 18h20l2 8H20z" fill="#e9c46a"/><circle cx="26" cy="34" r="2" fill="#6b7280"/><circle cx="36" cy="38" r="2" fill="#6b7280"/><circle cx="30" cy="28" r="2" fill="#6b7280"/></svg>`;
    case "boot":
      return `<svg ${common}><ellipse cx="32" cy="54" rx="16" ry="5" fill="rgba(0,0,0,.25)"/><path d="M22 10h16v18h14v12H16V24h6z" fill="#6b3a2a"/><path d="M24 10h12v6H24z" fill="#8d5a3c"/><rect x="16" y="38" width="36" height="6" rx="2" fill="#3d2914"/></svg>`;
    case "wheelbarrow":
      return `<svg ${common}><ellipse cx="32" cy="54" rx="16" ry="5" fill="rgba(0,0,0,.25)"/><path d="M12 28h28l-4 14H16z" fill="#1e8449"/><circle cx="22" cy="46" r="6" fill="#1c1915"/><circle cx="22" cy="46" r="2" fill="#ddd"/><path d="M36 30l12 2" stroke="#6b3a2a" stroke-width="3"/></svg>`;
    case "cat":
      return `<svg ${common}><ellipse cx="32" cy="54" rx="14" ry="5" fill="rgba(0,0,0,.25)"/><circle cx="32" cy="34" r="14" fill="#d35400"/><path d="M20 26l2-12 8 8M44 26l-2-12-8 8" fill="#d35400"/><circle cx="26" cy="34" r="2" fill="#1c1915"/><circle cx="38" cy="34" r="2" fill="#1c1915"/><path d="M30 40h4" stroke="#1c1915" stroke-width="2"/></svg>`;
    default:
      return `<svg ${common}><circle cx="32" cy="32" r="14" fill="#1c1915"/></svg>`;
  }
}
