/** Original Landlord cast. Shaded figures with outlines, highlights, and faces. */

let castSeq = 0;

function face(mood, lid, iris) {
  const mouth = mood === "grin"
    ? `<path d="M73 99c8 13 28 13 36 0" fill="none" stroke="#3a2018" stroke-width="2.8" stroke-linecap="round"/>`
    : mood === "stern"
      ? `<path d="M75 100h32" stroke="#3a2018" stroke-width="3.1" stroke-linecap="round"/>`
      : `<path d="M75 98c7 8 25 8 32 0" fill="none" stroke="#3a2018" stroke-width="2.8" stroke-linecap="round"/>`;
  const brows = mood === "stern"
    ? `<path d="M63 70l16 6M117 76l-16 6" stroke="#24140e" stroke-width="3.1" stroke-linecap="round"/>`
    : `<path d="M65 72c7-5 13-5 18 0M97 72c7-5 13-5 18 0" fill="none" stroke="#24140e" stroke-width="2.7" stroke-linecap="round"/>`;
  return `
    ${brows}
    <ellipse cx="76" cy="83" rx="8.2" ry="8.8" fill="#fffef8" stroke="#1c1915" stroke-width="2.4"/>
    <ellipse cx="104" cy="83" rx="8.2" ry="8.8" fill="#fffef8" stroke="#1c1915" stroke-width="2.4"/>
    <circle cx="77.6" cy="84.4" r="4.5" fill="${iris}"/>
    <circle cx="105.6" cy="84.4" r="4.5" fill="${iris}"/>
    <circle cx="77.6" cy="84.4" r="2.3" fill="#120c08"/>
    <circle cx="105.6" cy="84.4" r="2.3" fill="#120c08"/>
    <circle cx="80.1" cy="81.2" r="2.5" fill="#fff"/>
    <circle cx="108.1" cy="81.2" r="2.5" fill="#fff"/>
    <circle cx="75.2" cy="86.4" r="1.25" fill="#fff" opacity="0.95"/>
    <circle cx="103.2" cy="86.4" r="1.25" fill="#fff" opacity="0.95"/>
    <ellipse class="lid" cx="76" cy="83" rx="7.6" ry="8.2" fill="${lid}"/>
    <ellipse class="lid" cx="104" cy="83" rx="7.6" ry="8.2" fill="${lid}"/>
    <path d="M90 87c-1.5 6.8-1.2 10 2.6 12" fill="none" stroke="#8a5438" stroke-width="2.5" stroke-linecap="round"/>
    <ellipse cx="66" cy="93" rx="8" ry="4.4" fill="#e08978" opacity="0.78"/>
    <ellipse cx="114" cy="93" rx="8" ry="4.4" fill="#c45c4c" opacity="0.58"/>
    ${mouth}
  `;
}

function hand(x, y, rot, skin, shade) {
  return `<g transform="translate(${x} ${y}) rotate(${rot})" stroke="#1c1915" stroke-width="1.7">
    <ellipse cx="0" cy="0" rx="8.2" ry="10.2" fill="${skin}"/>
    <ellipse cx="2.4" cy="2.6" rx="4.4" ry="5.4" fill="${shade}" opacity="0.38"/>
    <ellipse cx="-4.4" cy="-8.4" rx="2.5" ry="4.8" fill="${skin}"/>
    <ellipse cx="0" cy="-9.6" rx="2.5" ry="5.2" fill="${skin}"/>
    <ellipse cx="4.4" cy="-8.4" rx="2.5" ry="4.8" fill="${skin}"/>
    <path d="M-3.2 2.2c2.2 2.2 6.4 2.2 8.4 0" fill="none" stroke="#8a5438" stroke-width="1.2"/>
  </g>`;
}

export function castSvg(who, mood = "smile") {
  const uid = `${who}-${++castSeq}`;
  if (who === "willa") {
    const skin = "#efc2a0";
    return `<svg viewBox="0 0 180 250" aria-hidden="true">
      <defs>
        <linearGradient id="${uid}-coat" x1="0.08" y1="0" x2="0.96" y2="1">
          <stop offset="0" stop-color="#b8ffe0"/>
          <stop offset="0.26" stop-color="#34a878"/>
          <stop offset="0.62" stop-color="#146044"/>
          <stop offset="1" stop-color="#03140e"/>
        </linearGradient>
        <linearGradient id="${uid}-coat-shade" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stop-color="#083024" stop-opacity="0.78"/>
          <stop offset="0.4" stop-color="#083024" stop-opacity="0"/>
          <stop offset="1" stop-color="#010806" stop-opacity="0.74"/>
        </linearGradient>
        <linearGradient id="${uid}-hair" x1="0.15" y1="0" x2="0.85" y2="1">
          <stop offset="0" stop-color="#d49a78"/>
          <stop offset="0.34" stop-color="#6a4030"/>
          <stop offset="0.72" stop-color="#2a1812"/>
          <stop offset="1" stop-color="#0a0604"/>
        </linearGradient>
        <radialGradient id="${uid}-skin" cx="30%" cy="24%" r="76%">
          <stop offset="0" stop-color="#fff6ea"/>
          <stop offset="0.44" stop-color="${skin}"/>
          <stop offset="0.8" stop-color="#c88868"/>
          <stop offset="1" stop-color="#7a4030"/>
        </radialGradient>
        <radialGradient id="${uid}-cheek" cx="50%" cy="40%" r="60%">
          <stop offset="0" stop-color="#f0a090" stop-opacity="0"/>
          <stop offset="1" stop-color="#8a4030" stop-opacity="0.58"/>
        </radialGradient>
      </defs>
      <ellipse cx="90" cy="240" rx="62" ry="10" fill="rgba(0,0,0,.5)"/>
      <path d="M58 168c-10 32-7 56 12 66h40c18-10 20-36 12-66" fill="#0a241c" stroke="#1c1915" stroke-width="2.4"/>
      <path d="M68 178c4 22 2 40-2 50" fill="none" stroke="#1a4034" stroke-width="3.2" opacity="0.72"/>
      <path d="M112 178c-2 22 0 40 4 50" fill="none" stroke="#04140e" stroke-width="3.6" opacity="0.72"/>
      <path d="M42 124c-10 28 2 54 22 64h52c20-10 30-38 22-64-12-20-84-20-96 0z" fill="url(#${uid}-coat)" stroke="#1c1915" stroke-width="3.3"/>
      <path d="M42 124c-10 28 2 54 22 64h52c20-10 30-38 22-64-12-20-84-20-96 0z" fill="url(#${uid}-coat-shade)"/>
      <path d="M50 134c-2 20 6 38 18 48" fill="none" stroke="#e8fff4" stroke-width="4.2" opacity="0.46"/>
      <path d="M124 138c4 18-2 36-16 48" fill="none" stroke="#02140e" stroke-width="5.2" opacity="0.48"/>
      <path d="M68 152c12 12 34 12 46 0" fill="none" stroke="#041810" stroke-width="3.2" opacity="0.42"/>
      <ellipse cx="90" cy="172" rx="32" ry="12" fill="#02140e" opacity="0.3"/>
      <path d="M66 126c12 22 36 22 48 0" fill="#fffaf2" stroke="#1c1915" stroke-width="1.6"/>
      <path d="M70 131c9 11 31 11 40 0" fill="none" stroke="#d8c8b0" stroke-width="2.1"/>
      <path d="M54 168h72l-6 13H60z" fill="#e9c46a" stroke="#1c1915" stroke-width="1.6"/>
      <path d="M56 170h68" stroke="#fff6d0" stroke-width="1.9" opacity="0.92"/>
      <path d="M58 178h64" stroke="#8a6410" stroke-width="1.5" opacity="0.55"/>
      <circle cx="90" cy="174" r="2.6" fill="#8a6a12" stroke="#5c4308" stroke-width="0.7"/>
      <path d="M50 132c-20 10-26 32-16 46" fill="none" stroke="#1a6a4c" stroke-width="17" stroke-linecap="round"/>
      <path d="M48 136c-11 9-13 24-8 34" fill="none" stroke="#c8f8e0" stroke-width="3.2" opacity="0.38" stroke-linecap="round"/>
      <path d="M130 132c20 12 24 34 12 46" fill="none" stroke="#08241c" stroke-width="17" stroke-linecap="round"/>
      ${hand(32, 178, -22, skin, "#8a4e38")}
      ${hand(148, 180, 26, skin, "#8a4e38")}
      <rect x="126" y="154" width="30" height="38" rx="3" fill="#fffaf2" stroke="#1c1915" stroke-width="2.1"/>
      <path d="M126 154h30v9H126z" fill="#1f7a58"/>
      <path d="M128 156h26" stroke="#9af6d2" stroke-width="1.3" opacity="0.75"/>
      <path d="M132 172h18M132 181h18M132 190h12" stroke="#1c1915" stroke-width="1.5"/>
      <ellipse cx="90" cy="114" rx="17" ry="12" fill="#c88868"/>
      <ellipse cx="90" cy="109" rx="13" ry="6.4" fill="#8a4e38" opacity="0.38"/>
      <path d="M54 86c0-28 16-46 36-46s36 18 36 46c0 24-14 40-36 40S54 110 54 86z" fill="url(#${uid}-skin)" stroke="#1c1915" stroke-width="3.4"/>
      <ellipse cx="72" cy="64" rx="17" ry="12" fill="#fff" opacity="0.72"/>
      <ellipse cx="116" cy="100" rx="19" ry="16" fill="url(#${uid}-cheek)"/>
      <path d="M56 92c8 26 26 36 38 38" fill="none" stroke="#6a3424" stroke-width="6.2" opacity="0.3"/>
      <path d="M122 68c6 20 4 34-6 44" fill="none" stroke="#fff6ea" stroke-width="3.4" opacity="0.4"/>
      <path d="M66 106c11 10 39 10 50 0" fill="none" stroke="#8a4e38" stroke-width="3.1" opacity="0.55"/>
      <ellipse cx="54" cy="86" rx="6.6" ry="9.6" fill="#e0b090" stroke="#1c1915" stroke-width="1.8"/>
      <ellipse cx="126" cy="86" rx="6.6" ry="9.6" fill="#c07858" stroke="#1c1915" stroke-width="1.8"/>
      <path d="M52 78c4-42 74-44 78 4-10-22-28-26-40-20-16 5-28 10-38 16z" fill="url(#${uid}-hair)" stroke="#1c1915" stroke-width="2.4"/>
      <path d="M60 54c14-14 34-16 48-4" fill="none" stroke="#f6dcc8" stroke-width="3.4" opacity="0.88"/>
      <path d="M70 44c3 13 1 22-4 28M100 40c2 15-1 24-4 30" fill="none" stroke="#1a100c" stroke-width="1.5" opacity="0.48"/>
      <path d="M54 88c-8 20 2 34 14 38" fill="#241610" stroke="#1c1915" stroke-width="1.3"/>
      <path d="M126 86c10 18 2 34-12 38" fill="#140c0a" stroke="#1c1915" stroke-width="1.3"/>
      <circle cx="90" cy="38" r="13.2" fill="#2a1812" stroke="#1c1915" stroke-width="1.6"/>
      <path d="M79 32c7-6 18-6 24 2" fill="none" stroke="#e0b8a0" stroke-width="2.5"/>
      <circle cx="74" cy="81" r="11.2" fill="none" stroke="#1c1915" stroke-width="3"/>
      <circle cx="106" cy="81" r="11.2" fill="none" stroke="#1c1915" stroke-width="3"/>
      <path d="M85 81h10.4" stroke="#1c1915" stroke-width="2.8"/>
      <path d="M65 73c5-4 11-4 16 0" fill="none" stroke="#fff" stroke-width="1.7" opacity="0.74"/>
      ${face(mood, "#efc2a0", "#3d6a48")}
    </svg>`;
  }
  if (who === "ned") {
    const skin = "#e4bc98";
    return `<svg viewBox="0 0 180 250" aria-hidden="true">
      <defs>
        <linearGradient id="${uid}-suit" x1="0.12" y1="0" x2="0.92" y2="1">
          <stop offset="0" stop-color="#c8e8ff"/>
          <stop offset="0.28" stop-color="#3d86c4"/>
          <stop offset="0.64" stop-color="#163e66"/>
          <stop offset="1" stop-color="#03080e"/>
        </linearGradient>
        <linearGradient id="${uid}-suit-shade" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stop-color="#061018" stop-opacity="0.72"/>
          <stop offset="0.42" stop-color="#061018" stop-opacity="0"/>
          <stop offset="1" stop-color="#02060a" stop-opacity="0.74"/>
        </linearGradient>
        <radialGradient id="${uid}-skin" cx="28%" cy="22%" r="78%">
          <stop offset="0" stop-color="#fff3e4"/>
          <stop offset="0.48" stop-color="${skin}"/>
          <stop offset="1" stop-color="#7a4830"/>
        </radialGradient>
        <linearGradient id="${uid}-hat" x1="0.18" y1="0" x2="0.84" y2="1">
          <stop offset="0" stop-color="#7a9aba"/>
          <stop offset="0.46" stop-color="#243848"/>
          <stop offset="1" stop-color="#060a10"/>
        </linearGradient>
      </defs>
      <ellipse cx="90" cy="240" rx="62" ry="10" fill="rgba(0,0,0,.5)"/>
      <path d="M60 170c-8 30-5 54 12 64h36c16-10 18-36 12-64" fill="#0a1622" stroke="#1c1915" stroke-width="2.4"/>
      <path d="M70 180c2 20 0 38-2 48" fill="none" stroke="#1a3044" stroke-width="2.8" opacity="0.68"/>
      <path d="M110 180c-1 20 1 38 3 48" fill="none" stroke="#04080c" stroke-width="3.2" opacity="0.72"/>
      <path d="M44 122c-8 28 4 56 24 66h44c20-10 30-38 24-66-12-22-80-22-92 0z" fill="url(#${uid}-suit)" stroke="#1c1915" stroke-width="3.3"/>
      <path d="M44 122c-8 28 4 56 24 66h44c20-10 30-38 24-66-12-22-80-22-92 0z" fill="url(#${uid}-suit-shade)"/>
      <path d="M52 132c-2 18 6 36 16 46" fill="none" stroke="#eef8ff" stroke-width="3.8" opacity="0.42"/>
      <path d="M126 136c4 18-2 34-14 46" fill="none" stroke="#02060a" stroke-width="4.6" opacity="0.48"/>
      <ellipse cx="90" cy="174" rx="30" ry="12" fill="#02060a" opacity="0.28"/>
      <path d="M74 120l16 32 16-32" fill="#fffaf2" stroke="#1c1915" stroke-width="1.6"/>
      <path d="M78 127l12 22 12-22" fill="none" stroke="#d8c8b0" stroke-width="1.7"/>
      <path d="M86 152h8v26h-8z" fill="#9b2226" stroke="#1c1915" stroke-width="1.4"/>
      <path d="M88 154h3.4v20H88z" fill="#f0a0a4" opacity="0.82"/>
      <circle cx="77" cy="170" r="2.4" fill="#e0b84a" stroke="#1c1915" stroke-width="0.8"/>
      <circle cx="103" cy="170" r="2.4" fill="#e0b84a" stroke="#1c1915" stroke-width="0.8"/>
      <path d="M50 136c-18 12-22 32-10 46" fill="none" stroke="#1c4a72" stroke-width="17" stroke-linecap="round"/>
      <path d="M48 140c-9 9-11 24-6 34" fill="none" stroke="#d4eeff" stroke-width="3" opacity="0.38" stroke-linecap="round"/>
      <path d="M130 136c18 12 22 32 10 46" fill="none" stroke="#081420" stroke-width="17" stroke-linecap="round"/>
      ${hand(38, 182, -16, skin, "#8a5438")}
      ${hand(142, 182, 18, skin, "#8a5438")}
      <rect x="58" y="176" width="64" height="40" rx="3" fill="#fffaf2" stroke="#1c1915" stroke-width="2.1"/>
      <path d="M58 176h64v9H58z" fill="#1d527f"/>
      <path d="M60 178h60" stroke="#b7e0ff" stroke-width="1.3" opacity="0.74"/>
      <path d="M66 194h48M66 203h32M66 212h40" stroke="#1c1915" stroke-width="1.5"/>
      <ellipse cx="90" cy="114" rx="16" ry="12" fill="#c09070"/>
      <ellipse cx="90" cy="109" rx="12" ry="6.4" fill="#8a5438" opacity="0.34"/>
      <path d="M56 86c0-26 15-44 34-44s34 18 34 44c0 23-13 38-34 38S56 109 56 86z" fill="url(#${uid}-skin)" stroke="#1c1915" stroke-width="3.4"/>
      <ellipse cx="72" cy="64" rx="16" ry="11" fill="#fff" opacity="0.7"/>
      <ellipse cx="114" cy="100" rx="18" ry="15" fill="#8a5438" opacity="0.52"/>
      <path d="M58 92c8 24 24 34 36 36" fill="none" stroke="#5c3220" stroke-width="5.6" opacity="0.3"/>
      <path d="M120 70c6 18 3 32-6 42" fill="none" stroke="#fff6ea" stroke-width="3.1" opacity="0.38"/>
      <path d="M68 106c10 9 36 9 46 0" fill="none" stroke="#8a5438" stroke-width="2.9" opacity="0.54"/>
      <ellipse cx="55" cy="86" rx="6.2" ry="9" fill="#d4a888" stroke="#1c1915" stroke-width="1.7"/>
      <ellipse cx="125" cy="86" rx="6.2" ry="9" fill="#b88868" stroke="#1c1915" stroke-width="1.7"/>
      <path d="M54 68c4-32 68-34 74 4v12H54z" fill="url(#${uid}-hat)" stroke="#1c1915" stroke-width="2"/>
      <path d="M62 60c14-10 40-10 54 0" fill="none" stroke="#d6e8f6" stroke-width="2.4" opacity="0.66"/>
      <path d="M56 78h68v10H56z" fill="#101820"/>
      <path d="M58 80h64" stroke="#6a8aaa" stroke-width="1.3" opacity="0.48"/>
      <rect x="82" y="58" width="16" height="10" rx="1.2" fill="#e0b84a" stroke="#1c1915" stroke-width="1.3"/>
      <path d="M84 60h12" stroke="#fff3c4" stroke-width="1.3"/>
      ${face(mood, "#e4bc98", "#2a4a68")}
      <path d="M68 110c8 10 36 10 44 0" fill="none" stroke="#8a6048" stroke-width="2.7"/>
    </svg>`;
  }
  const skin = "#d7b08c";
  return `<svg viewBox="0 0 180 250" aria-hidden="true">
    <defs>
      <linearGradient id="${uid}-coat" x1="0.1" y1="0" x2="0.94" y2="1">
        <stop offset="0" stop-color="#e0f0d4"/>
        <stop offset="0.28" stop-color="#6a8a62"/>
        <stop offset="0.64" stop-color="#2c4030"/>
        <stop offset="1" stop-color="#080c08"/>
      </linearGradient>
      <linearGradient id="${uid}-coat-shade" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#0c140e" stop-opacity="0.7"/>
        <stop offset="0.42" stop-color="#0c140e" stop-opacity="0"/>
        <stop offset="1" stop-color="#040806" stop-opacity="0.74"/>
      </linearGradient>
      <radialGradient id="${uid}-skin" cx="28%" cy="22%" r="78%">
        <stop offset="0" stop-color="#fff2e0"/>
        <stop offset="0.48" stop-color="${skin}"/>
        <stop offset="1" stop-color="#6e4030"/>
      </radialGradient>
      <radialGradient id="${uid}-lamp" cx="32%" cy="28%" r="68%">
        <stop offset="0" stop-color="#fffef6"/>
        <stop offset="0.36" stop-color="#ffe08a"/>
        <stop offset="0.72" stop-color="#e0a020"/>
        <stop offset="1" stop-color="#5c3a06"/>
      </radialGradient>
      <linearGradient id="${uid}-hat" x1="0.18" y1="0" x2="0.86" y2="1">
        <stop offset="0" stop-color="#7a9a74"/>
        <stop offset="0.5" stop-color="#243428"/>
        <stop offset="1" stop-color="#060806"/>
      </linearGradient>
    </defs>
    <ellipse cx="90" cy="240" rx="62" ry="10" fill="rgba(0,0,0,.5)"/>
    <path d="M60 170c-8 30-5 54 12 64h36c16-10 18-36 12-64" fill="#101812" stroke="#1c1915" stroke-width="2.4"/>
    <path d="M70 180c2 20 0 38-2 48" fill="none" stroke="#243428" stroke-width="2.8" opacity="0.68"/>
    <path d="M110 180c-1 20 1 38 3 48" fill="none" stroke="#060a08" stroke-width="3.2" opacity="0.72"/>
    <path d="M42 124c-10 28 4 56 24 66h48c20-10 30-38 24-66-12-22-84-22-96 0z" fill="url(#${uid}-coat)" stroke="#1c1915" stroke-width="3.3"/>
    <path d="M42 124c-10 28 4 56 24 66h48c20-10 30-38 24-66-12-22-84-22-96 0z" fill="url(#${uid}-coat-shade)"/>
    <path d="M50 134c-2 18 6 36 16 46" fill="none" stroke="#f2faee" stroke-width="3.8" opacity="0.42"/>
    <path d="M126 138c4 18-2 34-14 46" fill="none" stroke="#040806" stroke-width="4.6" opacity="0.48"/>
    <ellipse cx="90" cy="174" rx="30" ry="12" fill="#040806" opacity="0.28"/>
    <path d="M66 122h48v16H66z" fill="#e0b84a" stroke="#1c1915" stroke-width="1.6"/>
    <path d="M68 125h44" stroke="#fff6d0" stroke-width="1.7" opacity="0.92"/>
    <path d="M68 136h44" stroke="#8a6410" stroke-width="1.3" opacity="0.52"/>
    <path d="M48 136c-20 12-22 34-8 48" fill="none" stroke="#3a5240" stroke-width="17" stroke-linecap="round"/>
    <path d="M46 140c-9 9-11 24-6 34" fill="none" stroke="#e0f0d8" stroke-width="3" opacity="0.34" stroke-linecap="round"/>
    <path d="M130 134c22 8 32 28 18 46" fill="none" stroke="#101812" stroke-width="17" stroke-linecap="round"/>
    ${hand(38, 184, -18, skin, "#7a4a34")}
    ${hand(152, 178, 30, skin, "#7a4a34")}
    <g class="lantern-arm">
      <rect x="142" y="124" width="9" height="32" rx="3" fill="#8a6a12" stroke="#1c1915" stroke-width="1.6"/>
      <path d="M144 126h3.4" stroke="#f0d080" stroke-width="1.5"/>
      <circle cx="146.5" cy="114" r="18.5" fill="url(#${uid}-lamp)" stroke="#1c1915" stroke-width="2"/>
      <circle cx="146.5" cy="114" r="8" fill="#fff8dc"/>
      <circle cx="140.5" cy="107" r="3" fill="#fff"/>
      <ellipse cx="153" cy="120" rx="5.4" ry="7.4" fill="#8a5c0c" opacity="0.38"/>
    </g>
    <ellipse cx="90" cy="116" rx="16" ry="12" fill="#b88868"/>
    <ellipse cx="90" cy="111" rx="12" ry="6.4" fill="#7a4a34" opacity="0.34"/>
    <path d="M56 88c0-26 15-44 34-44s34 18 34 44c0 23-13 38-34 38S56 111 56 88z" fill="url(#${uid}-skin)" stroke="#1c1915" stroke-width="3.4"/>
    <ellipse cx="72" cy="66" rx="16" ry="11" fill="#fff" opacity="0.7"/>
    <ellipse cx="114" cy="102" rx="18" ry="15" fill="#7a4630" opacity="0.54"/>
    <path d="M58 94c8 24 24 34 36 36" fill="none" stroke="#4a281c" stroke-width="5.6" opacity="0.3"/>
    <path d="M120 72c6 18 3 32-6 42" fill="none" stroke="#fff6ea" stroke-width="3.1" opacity="0.38"/>
    <path d="M68 108c10 9 36 9 46 0" fill="none" stroke="#7a4a34" stroke-width="2.9" opacity="0.54"/>
    <ellipse cx="55" cy="88" rx="6.2" ry="9" fill="#c8a080" stroke="#1c1915" stroke-width="1.7"/>
    <ellipse cx="125" cy="88" rx="6.2" ry="9" fill="#a87858" stroke="#1c1915" stroke-width="1.7"/>
    <path d="M54 72c6-34 66-36 74 6v12H54z" fill="url(#${uid}-hat)" stroke="#1c1915" stroke-width="2"/>
    <path d="M62 64c14-10 38-10 52 2" fill="none" stroke="#d8ecd0" stroke-width="2.2" opacity="0.54"/>
    <path d="M50 78h80v10H50z" fill="#101610"/>
    <path d="M52 80h76" stroke="#6a8a68" stroke-width="1.3" opacity="0.42"/>
    <path d="M75 66h30v8H75z" fill="#e0b84a" stroke="#1c1915" stroke-width="1.3"/>
    <path d="M77 68h26" stroke="#fff3c4" stroke-width="1.2"/>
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
  if (kind === "bust") return { who: "juniper", title: "Juniper", line: "That player is out.", mood: "stern" };
  if (kind === "leave") return { who: "juniper", title: "Juniper", line: "The gate is open. Go on.", mood: "smile" };
  return null;
}
