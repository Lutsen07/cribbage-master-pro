/** Original Landlord cast. Shaded figures with outlines, highlights, and faces. */

let castSeq = 0;

function face(mood, lid, iris) {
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
    <ellipse cx="76" cy="82" rx="7.6" ry="8.2" fill="#fffef8" stroke="#1c1915" stroke-width="2.3"/>
    <ellipse cx="104" cy="82" rx="7.6" ry="8.2" fill="#fffef8" stroke="#1c1915" stroke-width="2.3"/>
    <circle cx="77.4" cy="83.4" r="4.1" fill="${iris}"/>
    <circle cx="105.4" cy="83.4" r="4.1" fill="${iris}"/>
    <circle cx="77.4" cy="83.4" r="2.1" fill="#120c08"/>
    <circle cx="105.4" cy="83.4" r="2.1" fill="#120c08"/>
    <circle cx="79.6" cy="80.6" r="2.3" fill="#fff"/>
    <circle cx="107.6" cy="80.6" r="2.3" fill="#fff"/>
    <circle cx="75.1" cy="85.2" r="1.15" fill="#fff" opacity="0.92"/>
    <circle cx="103.1" cy="85.2" r="1.15" fill="#fff" opacity="0.92"/>
    <ellipse class="lid" cx="76" cy="82" rx="7.1" ry="7.7" fill="${lid}"/>
    <ellipse class="lid" cx="104" cy="82" rx="7.1" ry="7.7" fill="${lid}"/>
    <path d="M90 86c-1.4 6.4-1.1 9.4 2.4 11.4" fill="none" stroke="#8a5438" stroke-width="2.4" stroke-linecap="round"/>
    <ellipse cx="67" cy="91" rx="7.4" ry="4" fill="#e08978" opacity="0.72"/>
    <ellipse cx="113" cy="91" rx="7.4" ry="4" fill="#c45c4c" opacity="0.55"/>
    ${mouth}
  `;
}

function hand(x, y, rot, skin, shade) {
  return `<g transform="translate(${x} ${y}) rotate(${rot})" stroke="#1c1915" stroke-width="1.6">
    <ellipse cx="0" cy="0" rx="7.6" ry="9.6" fill="${skin}"/>
    <ellipse cx="2.2" cy="2.4" rx="4.2" ry="5.2" fill="${shade}" opacity="0.35"/>
    <ellipse cx="-4.2" cy="-8" rx="2.4" ry="4.5" fill="${skin}"/>
    <ellipse cx="0" cy="-9.2" rx="2.4" ry="4.9" fill="${skin}"/>
    <ellipse cx="4.2" cy="-8" rx="2.4" ry="4.5" fill="${skin}"/>
    <path d="M-3 2c2 2 6 2 8 0" fill="none" stroke="#8a5438" stroke-width="1.2"/>
  </g>`;
}

export function castSvg(who, mood = "smile") {
  const uid = `${who}-${++castSeq}`;
  if (who === "willa") {
    const skin = "#efc2a0";
    return `<svg viewBox="0 0 180 250" aria-hidden="true">
      <defs>
        <linearGradient id="${uid}-coat" x1="0.1" y1="0" x2="0.95" y2="1">
          <stop offset="0" stop-color="#9af6d2"/>
          <stop offset="0.28" stop-color="#2f9a70"/>
          <stop offset="0.62" stop-color="#146044"/>
          <stop offset="1" stop-color="#041810"/>
        </linearGradient>
        <linearGradient id="${uid}-coat-shade" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stop-color="#083024" stop-opacity="0.72"/>
          <stop offset="0.38" stop-color="#083024" stop-opacity="0"/>
          <stop offset="0.72" stop-color="#02140e" stop-opacity="0.15"/>
          <stop offset="1" stop-color="#010806" stop-opacity="0.7"/>
        </linearGradient>
        <linearGradient id="${uid}-hair" x1="0.2" y1="0" x2="0.8" y2="1">
          <stop offset="0" stop-color="#c48868"/>
          <stop offset="0.32" stop-color="#6a4030"/>
          <stop offset="0.7" stop-color="#2a1812"/>
          <stop offset="1" stop-color="#0c0806"/>
        </linearGradient>
        <radialGradient id="${uid}-skin" cx="32%" cy="26%" r="74%">
          <stop offset="0" stop-color="#fff4e6"/>
          <stop offset="0.46" stop-color="${skin}"/>
          <stop offset="0.82" stop-color="#c88868"/>
          <stop offset="1" stop-color="#8a4e38"/>
        </radialGradient>
        <radialGradient id="${uid}-cheek" cx="50%" cy="40%" r="60%">
          <stop offset="0" stop-color="#f0a090" stop-opacity="0.0"/>
          <stop offset="1" stop-color="#8a4030" stop-opacity="0.55"/>
        </radialGradient>
      </defs>
      <ellipse cx="90" cy="238" rx="60" ry="11" fill="rgba(0,0,0,.48)"/>
      <path d="M60 166c-8 30-6 54 10 64h40c16-10 18-34 10-64" fill="#0a241c" stroke="#1c1915" stroke-width="2.3"/>
      <path d="M68 176c4 22 2 40-2 50" fill="none" stroke="#1a4034" stroke-width="3" opacity="0.7"/>
      <path d="M112 176c-2 22 0 40 4 50" fill="none" stroke="#04140e" stroke-width="3.4" opacity="0.7"/>
      <path d="M46 126c-8 24 2 50 20 60h48c18-10 26-36 20-60-10-18-78-18-88 0z" fill="url(#${uid}-coat)" stroke="#1c1915" stroke-width="3.2"/>
      <path d="M46 126c-8 24 2 50 20 60h48c18-10 26-36 20-60-10-18-78-18-88 0z" fill="url(#${uid}-coat-shade)"/>
      <path d="M52 134c-2 18 4 36 16 46" fill="none" stroke="#d8fff0" stroke-width="4" opacity="0.42"/>
      <path d="M122 138c4 16-2 34-14 46" fill="none" stroke="#02140e" stroke-width="5" opacity="0.45"/>
      <path d="M70 150c10 10 30 10 40 0" fill="none" stroke="#041810" stroke-width="3" opacity="0.4"/>
      <ellipse cx="90" cy="170" rx="30" ry="11" fill="#02140e" opacity="0.28"/>
      <path d="M68 128c10 20 34 20 44 0" fill="#fffaf2" stroke="#1c1915" stroke-width="1.5"/>
      <path d="M72 132c8 10 28 10 36 0" fill="none" stroke="#d8c8b0" stroke-width="2"/>
      <path d="M56 166h68l-5 12H61z" fill="#e9c46a" stroke="#1c1915" stroke-width="1.5"/>
      <path d="M58 168h64" stroke="#fff6d0" stroke-width="1.8" opacity="0.9"/>
      <path d="M60 176h60" stroke="#8a6410" stroke-width="1.4" opacity="0.55"/>
      <circle cx="90" cy="172" r="2.4" fill="#8a6a12" stroke="#5c4308" stroke-width="0.6"/>
      <path d="M52 132c-18 8-24 30-16 42" fill="none" stroke="#1a6a4c" stroke-width="16" stroke-linecap="round"/>
      <path d="M50 136c-10 8-12 22-8 32" fill="none" stroke="#b8f0d8" stroke-width="3" opacity="0.35" stroke-linecap="round"/>
      <path d="M128 132c18 10 22 32 12 44" fill="none" stroke="#08241c" stroke-width="16" stroke-linecap="round"/>
      ${hand(34, 176, -20, skin, "#8a4e38")}
      ${hand(146, 178, 25, skin, "#8a4e38")}
      <rect x="126" y="154" width="28" height="36" rx="3" fill="#fffaf2" stroke="#1c1915" stroke-width="2"/>
      <path d="M126 154h28v8H126z" fill="#1f7a58"/>
      <path d="M128 156h24" stroke="#9af6d2" stroke-width="1.2" opacity="0.7"/>
      <path d="M132 170h16M132 179h16M132 188h10" stroke="#1c1915" stroke-width="1.4"/>
      <ellipse cx="90" cy="112" rx="16" ry="11" fill="#c88868"/>
      <ellipse cx="90" cy="108" rx="12" ry="6" fill="#8a4e38" opacity="0.35"/>
      <circle cx="90" cy="78" r="36" fill="url(#${uid}-skin)" stroke="#1c1915" stroke-width="3.4"/>
      <ellipse cx="72" cy="64" rx="16" ry="11" fill="#fff" opacity="0.7"/>
      <ellipse cx="114" cy="98" rx="18" ry="15" fill="url(#${uid}-cheek)"/>
      <path d="M56 90c8 24 24 34 36 36" fill="none" stroke="#6a3424" stroke-width="6" opacity="0.28"/>
      <path d="M120 68c6 18 4 32-6 42" fill="none" stroke="#fff6ea" stroke-width="3.2" opacity="0.38"/>
      <path d="M66 104c10 9 38 9 48 0" fill="none" stroke="#8a4e38" stroke-width="3" opacity="0.55"/>
      <ellipse cx="56" cy="84" rx="6.2" ry="9.2" fill="#e0b090" stroke="#1c1915" stroke-width="1.7"/>
      <ellipse cx="124" cy="84" rx="6.2" ry="9.2" fill="#c07858" stroke="#1c1915" stroke-width="1.7"/>
      <path d="M54 78c4-38 70-40 74 2-8-20-26-24-38-18-14 4-26 8-36 16z" fill="url(#${uid}-hair)" stroke="#1c1915" stroke-width="2.3"/>
      <path d="M62 56c12-12 30-14 44-4" fill="none" stroke="#f6dcc8" stroke-width="3.2" opacity="0.85"/>
      <path d="M70 46c3 12 1 20-3 26M98 42c2 14-1 22-4 28" fill="none" stroke="#1a100c" stroke-width="1.4" opacity="0.45"/>
      <path d="M56 86c-6 18 2 30 12 34" fill="#241610" stroke="#1c1915" stroke-width="1.2"/>
      <path d="M124 84c8 16 2 30-10 34" fill="#140c0a" stroke="#1c1915" stroke-width="1.2"/>
      <circle cx="90" cy="40" r="12.4" fill="#2a1812" stroke="#1c1915" stroke-width="1.5"/>
      <path d="M80 34c6-5 16-5 22 2" fill="none" stroke="#e0b8a0" stroke-width="2.4"/>
      <circle cx="74" cy="80" r="10.6" fill="none" stroke="#1c1915" stroke-width="2.9"/>
      <circle cx="106" cy="80" r="10.6" fill="none" stroke="#1c1915" stroke-width="2.9"/>
      <path d="M84.4 80h11.2" stroke="#1c1915" stroke-width="2.7"/>
      <path d="M66 73c4-3 10-3 14 0" fill="none" stroke="#fff" stroke-width="1.6" opacity="0.7"/>
      ${face(mood, "#efc2a0", "#3d6a48")}
    </svg>`;
  }
  if (who === "ned") {
    const skin = "#e4bc98";
    return `<svg viewBox="0 0 180 250" aria-hidden="true">
      <defs>
        <linearGradient id="${uid}-suit" x1="0.15" y1="0" x2="0.9" y2="1">
          <stop offset="0" stop-color="#b7e0ff"/>
          <stop offset="0.3" stop-color="#3d86c4"/>
          <stop offset="0.64" stop-color="#163e66"/>
          <stop offset="1" stop-color="#040c14"/>
        </linearGradient>
        <linearGradient id="${uid}-suit-shade" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stop-color="#061018" stop-opacity="0.68"/>
          <stop offset="0.4" stop-color="#061018" stop-opacity="0"/>
          <stop offset="1" stop-color="#02060a" stop-opacity="0.7"/>
        </linearGradient>
        <radialGradient id="${uid}-skin" cx="30%" cy="24%" r="76%">
          <stop offset="0" stop-color="#fff1e0"/>
          <stop offset="0.5" stop-color="${skin}"/>
          <stop offset="1" stop-color="#8a5438"/>
        </radialGradient>
        <linearGradient id="${uid}-hat" x1="0.2" y1="0" x2="0.8" y2="1">
          <stop offset="0" stop-color="#6a8aaa"/>
          <stop offset="0.45" stop-color="#243848"/>
          <stop offset="1" stop-color="#080e14"/>
        </linearGradient>
      </defs>
      <ellipse cx="90" cy="238" rx="60" ry="11" fill="rgba(0,0,0,.48)"/>
      <path d="M62 168c-6 28-4 52 10 62h36c14-10 16-34 10-62" fill="#0a1622" stroke="#1c1915" stroke-width="2.3"/>
      <path d="M70 178c2 20 0 38-2 48" fill="none" stroke="#1a3044" stroke-width="2.6" opacity="0.65"/>
      <path d="M110 178c-1 20 1 38 3 48" fill="none" stroke="#04080c" stroke-width="3" opacity="0.7"/>
      <path d="M48 124c-6 26 4 52 22 62h40c18-10 26-36 22-62-12-20-72-20-84 0z" fill="url(#${uid}-suit)" stroke="#1c1915" stroke-width="3.2"/>
      <path d="M48 124c-6 26 4 52 22 62h40c18-10 26-36 22-62-12-20-72-20-84 0z" fill="url(#${uid}-suit-shade)"/>
      <path d="M54 132c-2 16 4 34 14 44" fill="none" stroke="#e8f6ff" stroke-width="3.6" opacity="0.4"/>
      <path d="M124 136c3 16-2 32-12 44" fill="none" stroke="#02060a" stroke-width="4.4" opacity="0.45"/>
      <ellipse cx="90" cy="172" rx="28" ry="11" fill="#02060a" opacity="0.26"/>
      <path d="M76 122l14 30 14-30" fill="#fffaf2" stroke="#1c1915" stroke-width="1.5"/>
      <path d="M80 128l10 20 10-20" fill="none" stroke="#d8c8b0" stroke-width="1.6"/>
      <path d="M86 150h8v24h-8z" fill="#9b2226" stroke="#1c1915" stroke-width="1.3"/>
      <path d="M88 152h3.2v18h-3.2z" fill="#f0a0a4" opacity="0.8"/>
      <circle cx="78" cy="168" r="2.2" fill="#e0b84a" stroke="#1c1915" stroke-width="0.8"/>
      <circle cx="102" cy="168" r="2.2" fill="#e0b84a" stroke="#1c1915" stroke-width="0.8"/>
      <path d="M52 136c-16 10-20 30-10 42" fill="none" stroke="#1c4a72" stroke-width="16" stroke-linecap="round"/>
      <path d="M50 140c-8 8-10 22-6 32" fill="none" stroke="#c8e6ff" stroke-width="2.8" opacity="0.35" stroke-linecap="round"/>
      <path d="M128 136c16 10 20 30 10 42" fill="none" stroke="#081420" stroke-width="16" stroke-linecap="round"/>
      ${hand(40, 180, -15, skin, "#8a5438")}
      ${hand(140, 180, 18, skin, "#8a5438")}
      <rect x="60" y="174" width="60" height="38" rx="3" fill="#fffaf2" stroke="#1c1915" stroke-width="2"/>
      <path d="M60 174h60v8H60z" fill="#1d527f"/>
      <path d="M62 176h56" stroke="#b7e0ff" stroke-width="1.2" opacity="0.7"/>
      <path d="M68 190h44M68 199h30M68 208h38" stroke="#1c1915" stroke-width="1.4"/>
      <ellipse cx="90" cy="112" rx="15" ry="11" fill="#c09070"/>
      <ellipse cx="90" cy="108" rx="11" ry="6" fill="#8a5438" opacity="0.32"/>
      <circle cx="90" cy="78" r="34" fill="url(#${uid}-skin)" stroke="#1c1915" stroke-width="3.4"/>
      <ellipse cx="72" cy="64" rx="15" ry="10" fill="#fff" opacity="0.68"/>
      <ellipse cx="112" cy="98" rx="17" ry="14" fill="#8a5438" opacity="0.5"/>
      <path d="M58 90c8 22 22 32 34 34" fill="none" stroke="#5c3220" stroke-width="5.4" opacity="0.28"/>
      <path d="M118 70c6 16 3 30-5 40" fill="none" stroke="#fff6ea" stroke-width="3" opacity="0.36"/>
      <path d="M68 104c9 8 35 8 44 0" fill="none" stroke="#8a5438" stroke-width="2.8" opacity="0.52"/>
      <ellipse cx="57" cy="84" rx="5.8" ry="8.6" fill="#d4a888" stroke="#1c1915" stroke-width="1.6"/>
      <ellipse cx="123" cy="84" rx="5.8" ry="8.6" fill="#b88868" stroke="#1c1915" stroke-width="1.6"/>
      <path d="M56 70c4-30 64-32 70 2v10H56z" fill="url(#${uid}-hat)" stroke="#1c1915" stroke-width="1.9"/>
      <path d="M62 62c12-8 36-8 50 0" fill="none" stroke="#d6e8f6" stroke-width="2.2" opacity="0.62"/>
      <path d="M58 78h64v9H58z" fill="#101820"/>
      <path d="M60 80h60" stroke="#6a8aaa" stroke-width="1.2" opacity="0.45"/>
      <rect x="83" y="60" width="14" height="9" rx="1" fill="#e0b84a" stroke="#1c1915" stroke-width="1.2"/>
      <path d="M85 62h10" stroke="#fff3c4" stroke-width="1.2"/>
      ${face(mood, "#e4bc98", "#2a4a68")}
      <path d="M68 108c8 9 36 9 44 0" fill="none" stroke="#8a6048" stroke-width="2.6"/>
    </svg>`;
  }
  const skin = "#d7b08c";
  return `<svg viewBox="0 0 180 250" aria-hidden="true">
    <defs>
      <linearGradient id="${uid}-coat" x1="0.12" y1="0" x2="0.92" y2="1">
        <stop offset="0" stop-color="#d4e8c8"/>
        <stop offset="0.3" stop-color="#6a8a62"/>
        <stop offset="0.64" stop-color="#2c4030"/>
        <stop offset="1" stop-color="#0a100c"/>
      </linearGradient>
      <linearGradient id="${uid}-coat-shade" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#0c140e" stop-opacity="0.66"/>
        <stop offset="0.4" stop-color="#0c140e" stop-opacity="0"/>
        <stop offset="1" stop-color="#040806" stop-opacity="0.7"/>
      </linearGradient>
      <radialGradient id="${uid}-skin" cx="30%" cy="24%" r="76%">
        <stop offset="0" stop-color="#fff0dc"/>
        <stop offset="0.5" stop-color="${skin}"/>
        <stop offset="1" stop-color="#7a4a34"/>
      </radialGradient>
      <radialGradient id="${uid}-lamp" cx="34%" cy="30%" r="66%">
        <stop offset="0" stop-color="#fffef4"/>
        <stop offset="0.38" stop-color="#ffe08a"/>
        <stop offset="0.72" stop-color="#e0a020"/>
        <stop offset="1" stop-color="#6a4408"/>
      </radialGradient>
      <linearGradient id="${uid}-hat" x1="0.2" y1="0" x2="0.85" y2="1">
        <stop offset="0" stop-color="#6a8a68"/>
        <stop offset="0.5" stop-color="#243428"/>
        <stop offset="1" stop-color="#080c08"/>
      </linearGradient>
    </defs>
    <ellipse cx="90" cy="238" rx="60" ry="11" fill="rgba(0,0,0,.48)"/>
    <path d="M62 168c-6 28-4 52 10 62h36c14-10 16-34 10-62" fill="#101812" stroke="#1c1915" stroke-width="2.3"/>
    <path d="M70 178c2 20 0 38-2 48" fill="none" stroke="#243428" stroke-width="2.6" opacity="0.65"/>
    <path d="M110 178c-1 20 1 38 3 48" fill="none" stroke="#060a08" stroke-width="3" opacity="0.7"/>
    <path d="M46 126c-8 26 4 52 22 62h44c18-10 28-36 22-62-10-20-78-20-88 0z" fill="url(#${uid}-coat)" stroke="#1c1915" stroke-width="3.2"/>
    <path d="M46 126c-8 26 4 52 22 62h44c18-10 28-36 22-62-10-20-78-20-88 0z" fill="url(#${uid}-coat-shade)"/>
    <path d="M52 134c-2 16 4 34 14 44" fill="none" stroke="#eef8e8" stroke-width="3.6" opacity="0.4"/>
    <path d="M124 138c3 16-2 32-12 44" fill="none" stroke="#040806" stroke-width="4.4" opacity="0.45"/>
    <ellipse cx="90" cy="172" rx="28" ry="11" fill="#040806" opacity="0.26"/>
    <path d="M68 124h44v14H68z" fill="#e0b84a" stroke="#1c1915" stroke-width="1.5"/>
    <path d="M70 127h40" stroke="#fff6d0" stroke-width="1.6" opacity="0.9"/>
    <path d="M70 136h40" stroke="#8a6410" stroke-width="1.2" opacity="0.5"/>
    <path d="M50 136c-18 10-20 32-8 44" fill="none" stroke="#3a5240" stroke-width="16" stroke-linecap="round"/>
    <path d="M48 140c-8 8-10 22-6 32" fill="none" stroke="#d8ecd0" stroke-width="2.8" opacity="0.32" stroke-linecap="round"/>
    <path d="M128 134c20 6 30 26 18 42" fill="none" stroke="#101812" stroke-width="16" stroke-linecap="round"/>
    ${hand(40, 182, -18, skin, "#7a4a34")}
    ${hand(150, 176, 30, skin, "#7a4a34")}
    <g class="lantern-arm">
      <rect x="142" y="126" width="8" height="30" rx="3" fill="#8a6a12" stroke="#1c1915" stroke-width="1.5"/>
      <path d="M144 128h3" stroke="#f0d080" stroke-width="1.4"/>
      <circle cx="146" cy="116" r="17.5" fill="url(#${uid}-lamp)" stroke="#1c1915" stroke-width="1.9"/>
      <circle cx="146" cy="116" r="7.4" fill="#fff8dc"/>
      <circle cx="140.5" cy="109.5" r="2.8" fill="#fff"/>
      <ellipse cx="152" cy="122" rx="5" ry="7" fill="#8a5c0c" opacity="0.35"/>
    </g>
    <ellipse cx="90" cy="114" rx="15" ry="11" fill="#b88868"/>
    <ellipse cx="90" cy="110" rx="11" ry="6" fill="#7a4a34" opacity="0.32"/>
    <circle cx="90" cy="80" r="34" fill="url(#${uid}-skin)" stroke="#1c1915" stroke-width="3.4"/>
    <ellipse cx="72" cy="66" rx="15" ry="10" fill="#fff" opacity="0.68"/>
    <ellipse cx="112" cy="100" rx="17" ry="14" fill="#7a4630" opacity="0.52"/>
    <path d="M58 92c8 22 22 32 34 34" fill="none" stroke="#4a281c" stroke-width="5.4" opacity="0.28"/>
    <path d="M118 72c6 16 3 30-5 40" fill="none" stroke="#fff6ea" stroke-width="3" opacity="0.36"/>
    <path d="M68 106c9 8 35 8 44 0" fill="none" stroke="#7a4a34" stroke-width="2.8" opacity="0.52"/>
    <ellipse cx="57" cy="86" rx="5.8" ry="8.6" fill="#c8a080" stroke="#1c1915" stroke-width="1.6"/>
    <ellipse cx="123" cy="86" rx="5.8" ry="8.6" fill="#a87858" stroke="#1c1915" stroke-width="1.6"/>
    <path d="M56 74c6-32 62-34 70 4v12H56z" fill="url(#${uid}-hat)" stroke="#1c1915" stroke-width="1.9"/>
    <path d="M62 66c12-8 34-8 48 2" fill="none" stroke="#d8ecd0" stroke-width="2" opacity="0.5"/>
    <path d="M52 78h76v9H52z" fill="#101610"/>
    <path d="M54 80h72" stroke="#6a8a68" stroke-width="1.2" opacity="0.4"/>
    <path d="M76 68h28v7H76z" fill="#e0b84a" stroke="#1c1915" stroke-width="1.2"/>
    <path d="M78 70h24" stroke="#fff3c4" stroke-width="1.1"/>
    ${face(mood, "#d7b08c", "#3a4a32")}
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
