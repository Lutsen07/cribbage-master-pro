/** Original board illustrations. No third-party game art. */

function svg(body) {
  return `<svg class="glyph art" viewBox="0 0 32 32" aria-hidden="true">${body}</svg>`;
}

const GROUP_ART = {
  brown: svg(`<path d="M4 24h24v3H4z" fill="#6b3a2a"/><path d="M7 24V14l5-5 5 5v10" fill="#8d5340"/><path d="M16 24V12l6-6 6 6v12" fill="#6b3a2a"/><rect x="10" y="17" width="3" height="4" fill="#f4efe4"/><rect x="20" y="16" width="3" height="4" fill="#f4efe4"/>`),
  lightBlue: svg(`<path d="M3 22c4-6 8-6 12 0 4-6 8-6 14 0v5H3z" fill="#7ec8e3"/><path d="M6 18c3-8 7-10 10-4 2-5 6-6 10-1" fill="none" stroke="#2f6f8f" stroke-width="1.6"/><circle cx="24" cy="8" r="3" fill="#f4d27a"/>`),
  pink: svg(`<circle cx="16" cy="15" r="8" fill="#f4a6c8"/><circle cx="16" cy="15" r="3" fill="#d63384"/><path d="M16 23v6" stroke="#1e8449" stroke-width="2"/><path d="M16 26c-4 0-6-2-6-2" stroke="#1e8449" stroke-width="1.6" fill="none"/>`),
  orange: svg(`<circle cx="16" cy="17" r="9" fill="#e67e22"/><path d="M16 8c2-4 6-4 7-2-3 1-4 3-4 5" fill="#1e8449"/><path d="M12 16c2 2 6 2 8 0" stroke="#9a4d0f" stroke-width="1.2" fill="none"/>`),
  red: svg(`<path d="M16 27s-9-6-9-13a5 5 0 0 1 9-3 5 5 0 0 1 9 3c0 7-9 13-9 13z" fill="#c0392b"/><path d="M12 14c1-2 3-2 4 0" stroke="#f4efe4" stroke-width="1.2" fill="none"/>`),
  yellow: svg(`<circle cx="16" cy="16" r="6" fill="#f1c40f"/><g stroke="#c9a227" stroke-width="1.8"><path d="M16 3v5M16 24v5M3 16h5M24 16h5M7 7l3 3M22 22l3 3M25 7l-3 3M10 22l-3 3"/></g>`),
  green: svg(`<path d="M16 28V16" stroke="#6b3a2a" stroke-width="2"/><circle cx="16" cy="13" r="8" fill="#1e8449"/><circle cx="11" cy="15" r="5" fill="#27ae60"/><circle cx="21" cy="15" r="5" fill="#196f3d"/>`),
  darkBlue: svg(`<path d="M6 24V12l10-7 10 7v12z" fill="#1a365d"/><rect x="13" y="16" width="6" height="8" fill="#f4efe4"/><rect x="9" y="14" width="3" height="3" fill="#8ec4ee"/><rect x="20" y="14" width="3" height="3" fill="#8ec4ee"/>`),
};

export function groupArt(groupId) {
  return GROUP_ART[groupId] || "";
}

export function specialArt(sp) {
  if (sp.type === "railroad") {
    return svg(`<rect x="4" y="12" width="18" height="10" rx="2" fill="#2c3e50"/><rect x="20" y="9" width="8" height="13" rx="1" fill="#1c2833"/><rect x="7" y="14" width="5" height="4" fill="#f4efe4"/><rect x="14" y="14" width="5" height="4" fill="#f4efe4"/><circle cx="10" cy="24" r="3" fill="#1c1915"/><circle cx="22" cy="24" r="3" fill="#1c1915"/><path d="M23 9V5h3" stroke="#1c1915" stroke-width="1.4" fill="none"/>`);
  }
  if (sp.type === "utility" && sp.index === 12) {
    return svg(`<path d="M18 3L8 18h7l-1 11 12-17h-7z" fill="#c9a227"/><circle cx="16" cy="16" r="13" fill="none" stroke="#8a6a12" stroke-width="1.2"/>`);
  }
  if (sp.type === "utility") {
    return svg(`<path d="M16 4c6 8 8 12 8 16a8 8 0 1 1-16 0c0-4 2-8 8-16z" fill="#3d7ea6"/><path d="M12 20c1 2 3 3 5 2" stroke="#d6eef8" stroke-width="1.4" fill="none"/>`);
  }
  if (sp.type === "chance") {
    return svg(`<rect x="6" y="5" width="20" height="22" rx="3" fill="#c0392b"/><path d="M12 13c0-3 8-3 8 1 0 3-4 3-4 6" stroke="#fff" stroke-width="2" fill="none"/><circle cx="16" cy="24" r="1.4" fill="#fff"/>`);
  }
  if (sp.type === "chest") {
    return svg(`<rect x="4" y="13" width="24" height="13" rx="2" fill="#8a5a2b"/><path d="M4 13c0-6 24-6 24 0" fill="#c9a227"/><rect x="14" y="16" width="4" height="6" rx="1" fill="#f4efe4"/>`);
  }
  if (sp.type === "tax") {
    return svg(`<rect x="8" y="3" width="16" height="26" rx="2" fill="#f7f1e6" stroke="#1c1915"/><path d="M12 10h8M12 15h8M12 20h5" stroke="#1c1915" stroke-width="1.6"/><circle cx="22" cy="24" r="5" fill="#c9a227"/><path d="M22 21v6M20 24h4" stroke="#1c1915" stroke-width="1.2"/>`);
  }
  return "";
}
