/** Original tokens with clear silhouettes and static shading. */
export function tokenSvg(id) {
  const c = `viewBox="0 0 64 64" aria-hidden="true"`;
  switch (id) {
    case "scottie":
      return `<svg ${c}><ellipse cx="34" cy="50" rx="18" ry="8" fill="#3a2a22"/><ellipse cx="34" cy="46" rx="16" ry="8" fill="#5c4033"/><circle cx="20" cy="30" r="9" fill="#3a2a22"/><circle cx="18" cy="28" r="3" fill="#f4efe4"/><rect x="14" y="16" width="5" height="10" rx="2" fill="#2a1d18"/><rect x="24" y="14" width="5" height="12" rx="2" fill="#2a1d18"/><rect x="46" y="40" width="12" height="5" rx="2" fill="#2a1d18"/><rect x="22" y="50" width="5" height="8" fill="#2a1d18"/><rect x="40" y="50" width="5" height="8" fill="#2a1d18"/></svg>`;
    case "tophat":
      return `<svg ${c}><ellipse cx="32" cy="50" rx="24" ry="7" fill="#111"/><ellipse cx="32" cy="48" rx="22" ry="5" fill="#2a2a2a"/><rect x="20" y="14" width="24" height="30" rx="3" fill="#1a1a1a"/><rect x="20" y="36" width="24" height="5" fill="#c9a227"/><rect x="24" y="16" width="6" height="18" fill="#444"/></svg>`;
    case "racecar":
      return `<svg ${c}><path d="M6 36h8l6-12h22l8 12h8v10H6z" fill="#c0392b"/><path d="M22 26h16l4 10H20z" fill="#f7f1e6"/><circle cx="18" cy="48" r="7" fill="#1c1915"/><circle cx="46" cy="48" r="7" fill="#1c1915"/><circle cx="18" cy="48" r="3" fill="#ddd"/><circle cx="46" cy="48" r="3" fill="#ddd"/><rect x="8" y="34" width="10" height="4" fill="#e9c46a"/></svg>`;
    case "battleship":
      return `<svg ${c}><path d="M4 40h56l-8 12H12z" fill="#1f4e79"/><path d="M12 40h40l-4-10H16z" fill="#4d6d8a"/><rect x="28" y="18" width="8" height="14" fill="#2c3e50"/><rect x="31" y="10" width="3" height="10" fill="#1c1915"/><path d="M34 10l10 5H34z" fill="#c0392b"/><circle cx="18" cy="36" r="2" fill="#e9c46a"/><circle cx="46" cy="36" r="2" fill="#e9c46a"/></svg>`;
    case "thimble":
      return `<svg ${c}><path d="M18 16h28l6 34H12z" fill="#d5dbe3"/><path d="M20 16h24v8H20z" fill="#e9c46a"/><path d="M22 18h6v28H22z" fill="#fff" opacity="0.45"/><circle cx="28" cy="34" r="2.4" fill="#6b7280"/><circle cx="38" cy="38" r="2.4" fill="#6b7280"/><circle cx="32" cy="28" r="2.4" fill="#6b7280"/></svg>`;
    case "boot":
      return `<svg ${c}><path d="M22 8h16v22h16v14H14V26h8z" fill="#6b3a2a"/><path d="M24 8h12v8H24z" fill="#8d5a3c"/><path d="M16 40h36v6H16z" fill="#3d2914"/><path d="M26 12h4v16h-4z" fill="#a87452"/></svg>`;
    case "wheelbarrow":
      return `<svg ${c}><path d="M10 24h32l-4 16H14z" fill="#1e8449"/><path d="M12 24h28v4H12z" fill="#27ae60"/><circle cx="22" cy="48" r="8" fill="#1c1915"/><circle cx="22" cy="48" r="3" fill="#ddd"/><path d="M38 28h16" stroke="#6b3a2a" stroke-width="4"/><path d="M50 20v16" stroke="#6b3a2a" stroke-width="4"/></svg>`;
    case "cat":
      return `<svg ${c}><circle cx="32" cy="36" r="16" fill="#d35400"/><path d="M18 28L16 10l14 12z" fill="#d35400"/><path d="M46 28L48 10 34 22z" fill="#d35400"/><path d="M20 26l2-8 6 6z" fill="#f0c7a4"/><path d="M44 26l-2-8-6 6z" fill="#f0c7a4"/><circle cx="26" cy="36" r="2.5" fill="#1c1915"/><circle cx="38" cy="36" r="2.5" fill="#1c1915"/><path d="M30 42h4" stroke="#1c1915" stroke-width="2"/><path d="M32 40v6" stroke="#1c1915" stroke-width="2"/></svg>`;
    default:
      return `<svg ${c}><circle cx="32" cy="32" r="16" fill="#1c1915"/></svg>`;
  }
}
