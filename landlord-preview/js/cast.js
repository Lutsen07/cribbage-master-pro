/** Original Landlord cast. Shaded figures with outlines, highlights, and faces. */

let castSeq = 0;

function face(mood, skin, lid) {
  const mouth = mood === "grin"
    ? `<path d="M72 97c8 12 28 12 36 0" fill="none" stroke="#4a2a22" stroke-width="2.8" stroke-linecap="round"/>`
    : mood === "stern"
      ? `<path d="M74 99h32" stroke="#4a2a22" stroke-width="3" stroke-linecap="round"/>`
      : `<path d="M74 97c7 7 25 7 32 0" fill="none" stroke="#4a2a22" stroke-width="2.8" stroke-linecap="round"/>`;
  const brows = mood === "stern"
    ? `<path d="M64 71l14 5M116 76l-14 5" stroke="#2a1812" stroke-width="3" stroke-linecap="round"/>`
    : `<path d="M66 73c6-4 12-4 16 0M98 73c6-4 12-4 16 0" fill="none" stroke="#2a1812" stroke-width="2.6" stroke-linecap="round"/>`;
  return `
    ${brows}
    <ellipse cx="76" cy="82" rx="7" ry="7.6" fill="#fff" stroke="#1c1915" stroke-width="2"/>
    <ellipse cx="104" cy="82" rx="7" ry="7.6" fill="#fff" stroke="#1c1915" stroke-width="2"/>
    <circle cx="77.4" cy="83.4" r="3.6" fill="#241810"/>
    <circle cx="105.4" cy="83.4" r="3.6" fill="#241810"/>
    <circle cx="79.2" cy="81.1" r="1.8" fill="#fff"/>
    <circle cx="107.2" cy="81.1" r="1.8" fill="#fff"/>
    <circle cx="75.4" cy="84.8" r="0.9" fill="#fff" opacity="0.8"/>
    <circle cx="103.4" cy="84.8" r="0.9" fill="#fff" opacity="0.8"/>
    <ellipse class="lid" cx="76" cy="82" rx="6.8" ry="7.4" fill="${lid}"/>
    <ellipse class="lid" cx="104" cy="82" rx="6.8" ry="7.4" fill="${lid}"/>
    <path d="M90 86c-1.4 6.4-1.1 9.4 2.4 11.4" fill="none" stroke="#b07858" stroke-width="2.2" stroke-linecap="round"/>
    <ellipse cx="67" cy="91" rx="7" ry="3.8" fill="#e08978" opacity="0.62"/>
    <ellipse cx="113" cy="91" rx="7" ry="3.8" fill="#e08978" opacity="0.62"/>
    ${mouth}
  `;
}

function hand(x, y, rot, skin) {
  return `<g transform="translate(${x} ${y}) rotate(${rot})" stroke="#1c1915" stroke-width="1.5">
    <ellipse cx="0" cy="0" rx="7.4" ry="9.4" fill="${skin}"/>
    <ellipse cx="-4.2" cy="-8" rx="2.4" ry="4.5" fill="${skin}"/>
    <ellipse cx="0" cy="-9.2" rx="2.4" ry="4.9" fill="${skin}"/>
    <ellipse cx="4.2" cy="-8" rx="2.4" ry="4.5" fill="${skin}"/>
    <path d="M-3 2c2 2 6 2 8 0" fill="none" stroke="#c48a6a" stroke-width="1.1"/>
  </g>`;
}

export function castSvg(who, mood = "smile") {
  const uid = `${who}-${++castSeq}`;
  if (who === "willa") {
    const skin = "#efc2a0";
    return `<svg viewBox="0 0 180 250" aria-hidden="true">
      <defs>
        <linearGradient id="${uid}-coat" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#6aecc0"/>
          <stop offset="0.42" stop-color="#1f7a58"/>
          <stop offset="1" stop-color="#08281e"/>
        </linearGradient>
        <linearGradient id="${uid}-coat-shade" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stop-color="#0e3d2c" stop-opacity="0.62"/>
          <stop offset="0.42" stop-color="#0e3d2c" stop-opacity="0"/>
          <stop offset="1" stop-color="#041810" stop-opacity="0.55"/>
        </linearGradient>
        <linearGradient id="${uid}-hair" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#a06a50"/>
          <stop offset="0.38" stop-color="#4a2e24"/>
          <stop offset="1" stop-color="#140c0a"/>
        </linearGradient>
        <radialGradient id="${uid}-skin" cx="34%" cy="28%" r="72%">
          <stop offset="0" stop-color="#ffe9d4"/>
          <stop offset="0.58" stop-color="${skin}"/>
          <stop offset="1" stop-color="#b87458"/>
        </radialGradient>
      </defs>
      <ellipse cx="90" cy="238" rx="58" ry="10" fill="rgba(0,0,0,.38)"/>
      <path d="M60 166c-8 30-6 54 10 64h40c16-10 18-34 10-64" fill="#0e2c24" stroke="#1c1915" stroke-width="2"/>
      <path d="M46 126c-8 24 2 50 20 60h48c18-10 26-36 20-60-10-18-78-18-88 0z" fill="url(#${uid}-coat)" stroke="#1c1915" stroke-width="2.8"/>
      <path d="M46 126c-8 24 2 50 20 60h48c18-10 26-36 20-60-10-18-78-18-88 0z" fill="url(#${uid}-coat-shade)"/>
      <path d="M58 138c8 22 18 34 28 38" fill="none" stroke="#9af0cc" stroke-width="3.4" opacity="0.42"/>
      <path d="M118 140c-4 20-10 32-18 38" fill="none" stroke="#041810" stroke-width="3.4" opacity="0.38"/>
      <path d="M70 148c8 16 32 16 40 0" fill="none" stroke="#0e3d2c" stroke-width="2.2" opacity="0.5"/>
      <path d="M68 128c10 20 34 20 44 0" fill="#f7f1e6" stroke="#1c1915" stroke-width="1.4"/>
      <path d="M56 166h68l-5 12H61z" fill="#e9c46a" stroke="#1c1915" stroke-width="1.4"/>
      <path d="M58 168h64" stroke="#fff3c4" stroke-width="1.4" opacity="0.8"/>
      <circle cx="90" cy="172" r="2.2" fill="#8a6a12"/>
      <path d="M52 132c-18 8-24 30-16 42" fill="none" stroke="#145c42" stroke-width="15" stroke-linecap="round"/>
      <path d="M128 132c18 10 22 32 12 44" fill="none" stroke="#0a2a20" stroke-width="15" stroke-linecap="round"/>
      ${hand(34, 176, -20, skin)}
      ${hand(146, 178, 25, skin)}
      <rect x="126" y="154" width="28" height="36" rx="3" fill="#fffaf2" stroke="#1c1915" stroke-width="2"/>
      <path d="M126 154h28v8H126z" fill="#1f7a58"/>
      <path d="M132 170h16M132 179h16M132 188h10" stroke="#1c1915" stroke-width="1.4"/>
      <ellipse cx="90" cy="112" rx="16" ry="10" fill="#d7a888"/>
      <circle cx="90" cy="78" r="36" fill="url(#${uid}-skin)" stroke="#1c1915" stroke-width="3.1"/>
      <ellipse cx="76" cy="68" rx="13" ry="9" fill="#fff" opacity="0.5"/>
      <ellipse cx="110" cy="96" rx="18" ry="13" fill="#8d4e38" opacity="0.4"/>
      <path d="M62 86c6 16 18 24 28 26" fill="none" stroke="#8d4e38" stroke-width="3.2" opacity="0.28"/>
      <path d="M68 104c8 8 36 8 44 0" fill="none" stroke="#a86a50" stroke-width="2.6" opacity="0.5"/>
      <ellipse cx="56" cy="84" rx="6" ry="9" fill="#e0b090" stroke="#1c1915" stroke-width="1.6"/>
      <ellipse cx="124" cy="84" rx="6" ry="9" fill="#c88868" stroke="#1c1915" stroke-width="1.6"/>
      <path d="M54 80c2-38 70-40 74 2-8-20-26-24-38-18-14 4-26 8-36 16z" fill="url(#${uid}-hair)" stroke="#1c1915" stroke-width="2.2"/>
      <path d="M62 58c10-10 28-12 40-4" fill="none" stroke="#f0d2be" stroke-width="2.8" opacity="0.78"/>
      <path d="M70 48c4 10 2 18-2 24M96 44c2 12 0 20-3 26" fill="none" stroke="#1a100c" stroke-width="1.3" opacity="0.4"/>
      <path d="M56 86c-6 18 2 30 12 34" fill="#241610"/>
      <path d="M124 84c8 16 2 30-10 34" fill="#1a100c"/>
      <circle cx="90" cy="40" r="12" fill="#241610" stroke="#1c1915" stroke-width="1.4"/>
      <path d="M78 36c6-4 16-4 22 2" fill="none" stroke="#c4a090" stroke-width="2.2"/>
      <circle cx="74" cy="80" r="10.4" fill="none" stroke="#1c1915" stroke-width="2.8"/>
      <circle cx="106" cy="80" r="10.4" fill="none" stroke="#1c1915" stroke-width="2.8"/>
      <path d="M84 80h12" stroke="#1c1915" stroke-width="2.6"/>
      <path d="M66 74c4-3 10-3 14 0" fill="none" stroke="#fff" stroke-width="1.4" opacity="0.55"/>
      ${face(mood, "#d7a888", "#efc2a0")}
    </svg>`;
  }
  if (who === "ned") {
    const skin = "#e4bc98";
    return `<svg viewBox="0 0 180 250" aria-hidden="true">
      <defs>
        <linearGradient id="${uid}-suit" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#7ab8ee"/>
          <stop offset="0.48" stop-color="#1d527f"/>
          <stop offset="1" stop-color="#081420"/>
        </linearGradient>
        <linearGradient id="${uid}-suit-shade" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stop-color="#081420" stop-opacity="0.5"/>
          <stop offset="0.48" stop-color="#081420" stop-opacity="0"/>
          <stop offset="1" stop-color="#040c14" stop-opacity="0.55"/>
        </linearGradient>
        <radialGradient id="${uid}-skin" cx="32%" cy="26%" r="74%">
          <stop offset="0" stop-color="#fde8d2"/>
          <stop offset="0.64" stop-color="${skin}"/>
          <stop offset="1" stop-color="#b07858"/>
        </radialGradient>
        <linearGradient id="${uid}-hat" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#3a5670"/>
          <stop offset="1" stop-color="#0c141c"/>
        </linearGradient>
      </defs>
      <ellipse cx="90" cy="238" rx="58" ry="10" fill="rgba(0,0,0,.38)"/>
      <path d="M62 168c-6 28-4 52 10 62h36c14-10 16-34 10-62" fill="#0c1a28" stroke="#1c1915" stroke-width="2"/>
      <path d="M48 124c-6 26 4 52 22 62h40c18-10 26-36 22-62-12-20-72-20-84 0z" fill="url(#${uid}-suit)" stroke="#1c1915" stroke-width="2.8"/>
      <path d="M48 124c-6 26 4 52 22 62h40c18-10 26-36 22-62-12-20-72-20-84 0z" fill="url(#${uid}-suit-shade)"/>
      <path d="M60 138c8 20 16 32 26 36" fill="none" stroke="#b7dcfa" stroke-width="3.2" opacity="0.36"/>
      <path d="M120 140c-4 18-10 30-18 36" fill="none" stroke="#040c14" stroke-width="3.2" opacity="0.38"/>
      <path d="M76 122l14 30 14-30" fill="#f7f1e6" stroke="#1c1915" stroke-width="1.4"/>
      <path d="M86 150h8v24h-8z" fill="#9b2226" stroke="#1c1915" stroke-width="1.2"/>
      <path d="M88 152h4v18h-4z" fill="#e07074" opacity="0.75"/>
      <circle cx="78" cy="168" r="2.1" fill="#e0b84a" stroke="#1c1915" stroke-width="0.8"/>
      <circle cx="102" cy="168" r="2.1" fill="#e0b84a" stroke="#1c1915" stroke-width="0.8"/>
      <path d="M52 136c-16 10-20 30-10 42" fill="none" stroke="#163a5c" stroke-width="15" stroke-linecap="round"/>
      <path d="M128 136c16 10 20 30 10 42" fill="none" stroke="#0c1e30" stroke-width="15" stroke-linecap="round"/>
      ${hand(40, 180, -15, skin)}
      ${hand(140, 180, 18, skin)}
      <rect x="60" y="174" width="60" height="38" rx="3" fill="#fffaf2" stroke="#1c1915" stroke-width="2"/>
      <path d="M60 174h60v8H60z" fill="#1d527f"/>
      <path d="M68 190h44M68 199h30M68 208h38" stroke="#1c1915" stroke-width="1.4"/>
      <ellipse cx="90" cy="112" rx="15" ry="10" fill="#cda888"/>
      <circle cx="90" cy="78" r="34" fill="url(#${uid}-skin)" stroke="#1c1915" stroke-width="3.1"/>
      <ellipse cx="76" cy="68" rx="12" ry="8" fill="#fff" opacity="0.48"/>
      <ellipse cx="108" cy="96" rx="17" ry="12" fill="#8a5438" opacity="0.4"/>
      <path d="M64 88c6 14 16 22 26 24" fill="none" stroke="#8a5438" stroke-width="3.2" opacity="0.28"/>
      <path d="M70 104c8 7 32 7 40 0" fill="none" stroke="#9a6848" stroke-width="2.4" opacity="0.46"/>
      <ellipse cx="57" cy="84" rx="5.6" ry="8.4" fill="#d4a888" stroke="#1c1915" stroke-width="1.5"/>
      <ellipse cx="123" cy="84" rx="5.6" ry="8.4" fill="#c09070" stroke="#1c1915" stroke-width="1.5"/>
      <path d="M56 70c4-30 64-32 70 2v10H56z" fill="url(#${uid}-hat)" stroke="#1c1915" stroke-width="1.8"/>
      <path d="M58 78h64v9H58z" fill="#101820"/>
      <path d="M62 64c12-8 36-8 50 0" fill="none" stroke="#b7d0e4" stroke-width="1.8" opacity="0.55"/>
      <rect x="83" y="60" width="14" height="9" rx="1" fill="#e0b84a" stroke="#1c1915" stroke-width="1.2"/>
      ${face(mood, "#cda888", "#e4bc98")}
      <path d="M68 108c8 9 36 9 44 0" fill="none" stroke="#b08968" stroke-width="2.4"/>
    </svg>`;
  }
  const skin = "#d7b08c";
  return `<svg viewBox="0 0 180 250" aria-hidden="true">
    <defs>
      <linearGradient id="${uid}-coat" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#a4c49a"/>
        <stop offset="0.48" stop-color="#3d5340"/>
        <stop offset="1" stop-color="#121a14"/>
      </linearGradient>
      <linearGradient id="${uid}-coat-shade" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#101810" stop-opacity="0.5"/>
        <stop offset="0.48" stop-color="#101810" stop-opacity="0"/>
        <stop offset="1" stop-color="#080c08" stop-opacity="0.55"/>
      </linearGradient>
      <radialGradient id="${uid}-skin" cx="32%" cy="26%" r="74%">
        <stop offset="0" stop-color="#f8e2c8"/>
        <stop offset="0.62" stop-color="${skin}"/>
        <stop offset="1" stop-color="#a06c50"/>
      </radialGradient>
      <radialGradient id="${uid}-lamp" cx="36%" cy="32%" r="64%">
        <stop offset="0" stop-color="#fffbe8"/>
        <stop offset="0.5" stop-color="#f0c45a"/>
        <stop offset="1" stop-color="#8a5c0c"/>
      </radialGradient>
      <linearGradient id="${uid}-hat" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#3a5240"/>
        <stop offset="1" stop-color="#0c120e"/>
      </linearGradient>
    </defs>
    <ellipse cx="90" cy="238" rx="58" ry="10" fill="rgba(0,0,0,.38)"/>
    <path d="M62 168c-6 28-4 52 10 62h36c14-10 16-34 10-62" fill="#141c16" stroke="#1c1915" stroke-width="2"/>
    <path d="M46 126c-8 26 4 52 22 62h44c18-10 28-36 22-62-10-20-78-20-88 0z" fill="url(#${uid}-coat)" stroke="#1c1915" stroke-width="2.8"/>
    <path d="M46 126c-8 26 4 52 22 62h44c18-10 28-36 22-62-10-20-78-20-88 0z" fill="url(#${uid}-coat-shade)"/>
    <path d="M58 140c8 20 16 32 26 36" fill="none" stroke="#d0e6c8" stroke-width="3.2" opacity="0.36"/>
    <path d="M120 142c-4 18-10 30-18 36" fill="none" stroke="#080c08" stroke-width="3.2" opacity="0.38"/>
    <path d="M68 124h44v14H68z" fill="#e0b84a" stroke="#1c1915" stroke-width="1.4"/>
    <path d="M70 127h40" stroke="#fff3c4" stroke-width="1.4" opacity="0.8"/>
    <path d="M50 136c-18 10-20 32-8 44" fill="none" stroke="#2c3d2a" stroke-width="15" stroke-linecap="round"/>
    <path d="M128 134c20 6 30 26 18 42" fill="none" stroke="#141c16" stroke-width="15" stroke-linecap="round"/>
    ${hand(40, 182, -18, skin)}
    ${hand(150, 176, 30, skin)}
    <g class="lantern-arm">
      <rect x="142" y="126" width="8" height="30" rx="3" fill="#8a6a12" stroke="#1c1915" stroke-width="1.4"/>
      <circle cx="146" cy="116" r="17" fill="url(#${uid}-lamp)" stroke="#1c1915" stroke-width="1.8"/>
      <circle cx="146" cy="116" r="7" fill="#fff8dc"/>
      <circle cx="141" cy="110" r="2.6" fill="#fff" opacity="0.88"/>
    </g>
    <ellipse cx="90" cy="114" rx="15" ry="10" fill="#c49a78"/>
    <circle cx="90" cy="80" r="34" fill="url(#${uid}-skin)" stroke="#1c1915" stroke-width="3.1"/>
    <ellipse cx="76" cy="70" rx="12" ry="8" fill="#fff" opacity="0.48"/>
    <ellipse cx="108" cy="98" rx="17" ry="12" fill="#7a4630" opacity="0.4"/>
    <path d="M64 90c6 14 16 22 26 24" fill="none" stroke="#7a4630" stroke-width="3.2" opacity="0.28"/>
    <path d="M70 106c8 7 32 7 40 0" fill="none" stroke="#8a5840" stroke-width="2.4" opacity="0.46"/>
    <ellipse cx="57" cy="86" rx="5.6" ry="8.4" fill="#c8a080" stroke="#1c1915" stroke-width="1.5"/>
    <ellipse cx="123" cy="86" rx="5.6" ry="8.4" fill="#b88868" stroke="#1c1915" stroke-width="1.5"/>
    <path d="M56 74c6-32 62-34 70 4v12H56z" fill="url(#${uid}-hat)" stroke="#1c1915" stroke-width="1.8"/>
    <path d="M52 78h76v9H52z" fill="#101610"/>
    <path d="M76 68h28v7H76z" fill="#e0b84a" stroke="#1c1915" stroke-width="1.2"/>
    ${face(mood, "#c49a78", "#d7b08c")}
  </svg>`;
}

export function shortFor(kind) {
  if (kind === "buy") return { who: "willa", title: "Willa", line: "The deed is yours.", mood: "grin" };
  if (kind === "go") return { who: "ned", title: "Ned", line: "Salary from the bank.", mood: "grin" };
  if (kind === "jail") return { who: "juniper", title: "Juniper", line: "This way to the cells.", mood: "stern" };
  if (kind === "win") return { who: "willa", title: "Willa", line: "The block is settled.", mood: "grin" };
  if (kind === "tax") return { who: "ned", title: "Ned", line: "The bank takes the tax.", mood: "stern" };
  if (kind === "build") return { who: "willa", title: "Willa", line: "A new roof goes up.", mood: "smile" };
  if (kind === "hotel") return { who: "willa", title: "Willa", line: "The hotel is open for guests.", mood: "grin" };
  if (kind === "mortgage") return { who: "ned", title: "Ned", line: "The deed is pledged.", mood: "stern" };
  if (kind === "auction") return { who: "ned", title: "Ned", line: "Going once.", mood: "smile" };
  if (kind === "trade") return { who: "willa", title: "Willa", line: "A fair swap.", mood: "smile" };
  if (kind === "bust") return { who: "juniper", title: "Juniper", line: "The books are closed.", mood: "stern" };
  return null;
}
