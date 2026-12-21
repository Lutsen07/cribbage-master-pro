/** Original Landlord cast. Shaded figures with hands, clothes, and faces. Not based on published art. */

function face(mood, skin) {
  const mouth = mood === "grin"
    ? `<path d="M72 96c8 11 28 11 36 0" fill="none" stroke="#5a3328" stroke-width="2.4" stroke-linecap="round"/>`
    : mood === "stern"
      ? `<path d="M74 98h32" stroke="#5a3328" stroke-width="2.6" stroke-linecap="round"/>`
      : `<path d="M74 96c7 6 25 6 32 0" fill="none" stroke="#5a3328" stroke-width="2.4" stroke-linecap="round"/>`;
  const brows = mood === "stern"
    ? `<path d="M64 72l14 4M116 76l-14 4" stroke="#3a241c" stroke-width="2.6" stroke-linecap="round"/>`
    : `<path d="M66 74c6-3 12-3 16 0M98 74c6-3 12-3 16 0" fill="none" stroke="#3a241c" stroke-width="2.2" stroke-linecap="round"/>`;
  return `
    ${brows}
    <ellipse cx="76" cy="82" rx="5.2" ry="6" fill="#fff"/>
    <ellipse cx="104" cy="82" rx="5.2" ry="6" fill="#fff"/>
    <circle cx="77" cy="83" r="2.6" fill="#1c1915"/>
    <circle cx="105" cy="83" r="2.6" fill="#1c1915"/>
    <circle cx="78.2" cy="81.8" r="0.9" fill="#fff"/>
    <circle cx="106.2" cy="81.8" r="0.9" fill="#fff"/>
    <path d="M90 86c-1 6-1 8 2 10" fill="none" stroke="${skin}" stroke-width="2"/>
    <ellipse cx="68" cy="90" rx="5" ry="3" fill="#e7a090" opacity="0.55"/>
    <ellipse cx="112" cy="90" rx="5" ry="3" fill="#e7a090" opacity="0.55"/>
    ${mouth}
  `;
}

function hand(x, y, rot, skin) {
  return `<g transform="translate(${x} ${y}) rotate(${rot})">
    <ellipse cx="0" cy="0" rx="7" ry="9" fill="${skin}"/>
    <ellipse cx="-4" cy="-8" rx="2.2" ry="4.2" fill="${skin}"/>
    <ellipse cx="0" cy="-9" rx="2.2" ry="4.6" fill="${skin}"/>
    <ellipse cx="4" cy="-8" rx="2.2" ry="4.2" fill="${skin}"/>
  </g>`;
}

export function castSvg(who, mood = "smile") {
  if (who === "willa") {
    const skin = "#efc2a0";
    return `<svg viewBox="0 0 180 250" aria-hidden="true">
      <defs>
        <linearGradient id="willa-coat" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#2f9a72"/>
          <stop offset="1" stop-color="#145c42"/>
        </linearGradient>
        <linearGradient id="willa-hair" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#5a3b2e"/>
          <stop offset="1" stop-color="#2c1c16"/>
        </linearGradient>
        <radialGradient id="willa-skin" cx="40%" cy="35%" r="70%">
          <stop offset="0" stop-color="#f7d7bc"/>
          <stop offset="1" stop-color="${skin}"/>
        </radialGradient>
      </defs>
      <ellipse cx="90" cy="238" rx="52" ry="8" fill="rgba(0,0,0,.22)"/>
      <path d="M62 168c-8 28-6 52 8 62h40c14-10 16-34 8-62" fill="#1a3f34"/>
      <path d="M48 128c-6 22 2 48 18 58h48c16-10 24-36 18-58-8-16-76-16-84 0z" fill="url(#willa-coat)"/>
      <path d="M70 126c8 18 32 18 40 0" fill="#f4efe4"/>
      <path d="M58 168h64l-4 10H62z" fill="#e9c46a"/>
      <path d="M52 132c-16 8-22 28-16 40" fill="none" stroke="#1f6f54" stroke-width="12" stroke-linecap="round"/>
      <path d="M128 132c16 10 20 30 12 42" fill="none" stroke="#185c45" stroke-width="12" stroke-linecap="round"/>
      ${hand(34, 176, -20, skin)}
      ${hand(146, 178, 25, skin)}
      <rect x="128" y="156" width="26" height="34" rx="3" fill="#f7f1e6" stroke="#1c1915" stroke-width="1.6"/>
      <path d="M134 166h14M134 174h14M134 182h8" stroke="#1c1915" stroke-width="1.2"/>
      <circle cx="90" cy="78" r="34" fill="url(#willa-skin)"/>
      <path d="M56 78c2-36 66-38 70 2-8-18-24-22-36-18-14 4-26 8-34 16z" fill="url(#willa-hair)"/>
      <path d="M58 86c-4 16 2 28 10 32" fill="#3b2a22"/>
      <path d="M122 84c6 14 2 28-8 32" fill="#3b2a22"/>
      <circle cx="90" cy="42" r="10" fill="#3b2a22"/>
      <circle cx="74" cy="80" r="9" fill="none" stroke="#1c1915" stroke-width="2.2"/>
      <circle cx="106" cy="80" r="9" fill="none" stroke="#1c1915" stroke-width="2.2"/>
      <path d="M83 80h14" stroke="#1c1915" stroke-width="2.2"/>
      ${face(mood, "#d7a888")}
    </svg>`;
  }
  if (who === "ned") {
    const skin = "#e4bc98";
    return `<svg viewBox="0 0 180 250" aria-hidden="true">
      <defs>
        <linearGradient id="ned-suit" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#2f6aa3"/>
          <stop offset="1" stop-color="#163a5c"/>
        </linearGradient>
        <radialGradient id="ned-skin" cx="40%" cy="32%" r="70%">
          <stop offset="0" stop-color="#f3d2b4"/>
          <stop offset="1" stop-color="${skin}"/>
        </radialGradient>
      </defs>
      <ellipse cx="90" cy="238" rx="52" ry="8" fill="rgba(0,0,0,.22)"/>
      <path d="M64 170c-6 26-4 50 8 60h36c12-10 14-34 8-60" fill="#12283c"/>
      <path d="M50 126c-4 24 4 50 20 60h40c16-10 24-36 20-60-10-18-70-18-80 0z" fill="url(#ned-suit)"/>
      <path d="M78 124l12 28 12-28" fill="#f7f1e6"/>
      <path d="M86 150h8v22h-8z" fill="#9b2226"/>
      <path d="M54 136c-14 10-18 28-10 40" fill="none" stroke="#1c4d78" stroke-width="12" stroke-linecap="round"/>
      <path d="M126 136c14 10 18 28 10 40" fill="none" stroke="#163a5c" stroke-width="12" stroke-linecap="round"/>
      ${hand(40, 180, -15, skin)}
      ${hand(140, 180, 18, skin)}
      <rect x="62" y="176" width="56" height="36" rx="3" fill="#f4efe4" stroke="#1c1915" stroke-width="1.6"/>
      <path d="M70 188h40M70 196h28M70 204h34" stroke="#1c1915" stroke-width="1.3"/>
      <circle cx="90" cy="78" r="32" fill="url(#ned-skin)"/>
      <path d="M58 70c4-28 60-30 66 2v8H58z" fill="#243444"/>
      <path d="M60 78h60v8H60z" fill="#1a2834"/>
      <rect x="84" y="62" width="12" height="8" rx="1" fill="#c9a227"/>
      ${face(mood, "#cda888")}
      <path d="M68 108c8 8 36 8 44 0" fill="none" stroke="#c4a07e" stroke-width="2"/>
    </svg>`;
  }
  const skin = "#d7b08c";
  return `<svg viewBox="0 0 180 250" aria-hidden="true">
    <defs>
      <linearGradient id="jun-coat" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#5d7356"/>
        <stop offset="1" stop-color="#2c3d2a"/>
      </linearGradient>
      <radialGradient id="jun-skin" cx="38%" cy="32%" r="70%">
        <stop offset="0" stop-color="#ebc8a8"/>
        <stop offset="1" stop-color="${skin}"/>
      </radialGradient>
      <radialGradient id="jun-lamp" cx="40%" cy="40%" r="60%">
        <stop offset="0" stop-color="#fff6d0"/>
        <stop offset="1" stop-color="#e0b14a"/>
      </radialGradient>
    </defs>
    <ellipse cx="90" cy="238" rx="52" ry="8" fill="rgba(0,0,0,.22)"/>
    <path d="M64 170c-6 26-4 50 8 60h36c12-10 14-34 8-60" fill="#243028"/>
    <path d="M48 128c-6 24 4 50 20 60h44c16-10 26-36 20-60-8-18-76-18-84 0z" fill="url(#jun-coat)"/>
    <path d="M70 126h40v12H70z" fill="#c9a227"/>
    <path d="M52 136c-16 10-18 30-8 42" fill="none" stroke="#3d4f3a" stroke-width="12" stroke-linecap="round"/>
    <path d="M128 134c18 6 28 24 18 40" fill="none" stroke="#2c3d2a" stroke-width="12" stroke-linecap="round"/>
    ${hand(40, 182, -18, skin)}
    ${hand(150, 176, 30, skin)}
    <rect x="142" y="128" width="8" height="28" rx="3" fill="#8a6a12"/>
    <circle cx="146" cy="118" r="14" fill="url(#jun-lamp)"/>
    <circle cx="146" cy="118" r="6" fill="#fff8dc"/>
    <circle cx="90" cy="80" r="32" fill="url(#jun-skin)"/>
    <path d="M58 74c6-30 58-32 66 4v10H58z" fill="#243028"/>
    <path d="M54 78h72v8H54z" fill="#1a241c"/>
    <path d="M78 70h24v6H78z" fill="#c9a227"/>
    ${face(mood, "#c49a78")}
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
