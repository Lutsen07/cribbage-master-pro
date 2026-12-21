const PIP = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

function face(n) {
  const on = new Set(PIP[n] || []);
  let cells = "";
  for (let i = 0; i < 9; i++) cells += `<i class="pip${on.has(i) ? " dot" : ""}"></i>`;
  return `<div class="face f${n}">${cells}</div>`;
}

/** Readable die face. data-value is the rolled number. */
export function die3d(value) {
  const shown = value || 1;
  const on = new Set(PIP[shown] || []);
  let cells = "";
  for (let i = 0; i < 9; i++) cells += `<i class="pip${on.has(i) ? " dot" : ""}"></i>`;
  return `<div class="die" data-value="${shown}" aria-label="Die showing ${shown}"><div class="die-face">${cells}</div></div>`;
}
