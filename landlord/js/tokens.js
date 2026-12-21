/** Simple original token drawings. No official artwork. */
const INK = "#1c1915";

export function tokenSvg(id) {
  const common = `viewBox="0 0 32 32" aria-hidden="true"`;
  switch (id) {
    case "scottie":
      return `<svg ${common}><ellipse cx="16" cy="20" rx="9" ry="6" fill="${INK}"/><circle cx="11" cy="13" r="4" fill="${INK}"/><circle cx="20" cy="12" r="3.2" fill="${INK}"/><rect x="8" y="8" width="3" height="6" fill="${INK}"/><rect x="20" y="7" width="3" height="6" fill="${INK}"/><rect x="22" y="18" width="6" height="2" fill="${INK}"/></svg>`;
    case "tophat":
      return `<svg ${common}><rect x="10" y="6" width="12" height="14" rx="1" fill="${INK}"/><rect x="6" y="19" width="20" height="4" rx="1" fill="${INK}"/><rect x="10" y="16" width="12" height="2" fill="#c9a227"/></svg>`;
    case "racecar":
      return `<svg ${common}><rect x="4" y="14" width="24" height="8" rx="3" fill="#c0392b"/><rect x="10" y="10" width="10" height="6" rx="2" fill="#f4efe4"/><circle cx="10" cy="23" r="3" fill="${INK}"/><circle cx="22" cy="23" r="3" fill="${INK}"/></svg>`;
    case "battleship":
      return `<svg ${common}><path d="M4 20h24l-3 6H8z" fill="#1f4e79"/><rect x="12" y="12" width="8" height="8" fill="#5d6d7e"/><rect x="15" y="7" width="2" height="6" fill="${INK}"/></svg>`;
    case "thimble":
      return `<svg ${common}><path d="M10 8h12l2 16H8z" fill="#b0b7c3"/><path d="M11 8h10v3H11z" fill="#e9c46a"/><circle cx="13" cy="16" r="1" fill="#5c564c"/><circle cx="18" cy="18" r="1" fill="#5c564c"/></svg>`;
    case "boot":
      return `<svg ${common}><path d="M12 5h7v12h7v6H8V12h4z" fill="#6b3a2a"/><rect x="8" y="20" width="18" height="3" fill="#3d2914"/></svg>`;
    case "wheelbarrow":
      return `<svg ${common}><path d="M6 12h16l-2 8H9z" fill="#1e8449"/><circle cx="12" cy="24" r="3" fill="${INK}"/><path d="M20 16h7" stroke="${INK}" stroke-width="2"/></svg>`;
    case "cat":
      return `<svg ${common}><circle cx="16" cy="18" r="8" fill="#d35400"/><path d="M9 12l2-6 4 5M23 12l-2-6-4 5" fill="#d35400"/><circle cx="13" cy="17" r="1.2" fill="${INK}"/><circle cx="19" cy="17" r="1.2" fill="${INK}"/></svg>`;
    default:
      return `<svg ${common}><circle cx="16" cy="16" r="8" fill="${INK}"/></svg>`;
  }
}
