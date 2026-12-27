const PIP = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

export function faceHtml(n) {
  const on = new Set(PIP[n] || []);
  let cells = "";
  for (let i = 0; i < 9; i++) cells += `<i class="pip${on.has(i) ? " dot" : ""}"></i>`;
  return `<div class="die-face" data-face="${n}">${cells}</div>`;
}

function face(n, cls) {
  return `<div class="face ${cls}">${faceHtml(n)}</div>`;
}

/** Six-sided die. Opposite faces sum to 7. Rest pose shows `value` toward the camera. */
export function die3d(value) {
  const shown = value || 1;
  return `<div class="die" data-value="${shown}" aria-label="Die showing ${shown}">
    <div class="cube show-${shown}">
      ${face(1, shown === 1 ? "f1 front" : "f1")}${face(6, shown === 6 ? "f6 front" : "f6")}${face(3, shown === 3 ? "f3 front" : "f3")}${face(4, shown === 4 ? "f4 front" : "f4")}${face(2, shown === 2 ? "f2 front" : "f2")}${face(5, shown === 5 ? "f5 front" : "f5")}
    </div>
  </div>`;
}

export const DIE_SHOW = {
  1: "rotateX(0deg) rotateY(0deg)",
  2: "rotateX(-90deg) rotateY(0deg)",
  3: "rotateX(0deg) rotateY(-90deg)",
  4: "rotateX(0deg) rotateY(90deg)",
  5: "rotateX(90deg) rotateY(0deg)",
  6: "rotateX(0deg) rotateY(180deg)",
};
