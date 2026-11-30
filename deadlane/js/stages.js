// Ten hand-tuned lanes. Stage 1 and 2 are laid out so a drag to the
// left is the story of the first run, and the second run can be thrown
// on purpose. Later lanes raise the toll.

function gate(z, x, op, value, w = 0.5) {
  return { kind: 'gate', z, x, w, op, value };
}

function horde(z, count, hp, x0, x1, speed) {
  const list = [];
  const cols = Math.min(4, count);
  for (let i = 0; i < count; i++) {
    const c = i % cols;
    const r = Math.floor(i / cols);
    const rowCount = Math.min(cols, count - r * cols);
    const x = rowCount === 1 ? (x0 + x1) / 2 : x0 + ((x1 - x0) * c) / (rowCount - 1);
    list.push({
      kind: 'zombie',
      z: z + r * 1.45,
      x,
      w: 0.22,
      hp,
      speed,
    });
  }
  return list;
}

function lane(spec) {
  const entities = [];
  const goodX = spec.goodLeft ? -0.58 : 0.58;
  const badX = spec.goodLeft ? 0.58 : -0.58;
  let z = 15;
  entities.push(gate(z, goodX, 'add', spec.add1));
  entities.push(gate(z, badX, spec.badOp || 'add', spec.badOp ? spec.badValue : spec.decoy));
  z += 12;
  entities.push(gate(z, goodX, 'mul', 2));
  entities.push(gate(z, badX, spec.divOnBad ? 'div' : 'add', spec.divOnBad ? 2 : spec.decoy));
  z += 11;
  entities.push(gate(z, goodX * 0.15, 'add', spec.add2));
  z += 12;
  if (spec.spikes) {
    entities.push({ kind: 'spike', z, x: badX, w: 0.78 });
    z += 9;
  }
  if (spec.boulder) {
    entities.push({
      kind: 'boulder',
      z,
      x: badX * 0.7,
      w: 0.46,
      hp: spec.boulderHp || 28,
      speed: 3.3,
    });
    z += 9;
  }
  entities.push({
    kind: 'barricade',
    z,
    x: 0,
    w: spec.wallW || 1.92,
    hp: spec.wall,
  });
  z += 14;
  entities.push(...horde(z, spec.zombies, spec.zombieHp, -0.72, 0.72, spec.zSpeed || 1.15));
  z += 12 + Math.ceil(spec.zombies / 4) * 1.2;
  entities.push({
    kind: 'brute',
    z,
    x: 0,
    w: 1.05,
    hp: spec.brute,
    speed: spec.bSpeed || 1.05,
  });
  z += 14;
  if (spec.wall2) {
    entities.push({ kind: 'barricade', z, x: spec.goodLeft ? 0.28 : -0.28, w: 1.15, hp: spec.wall2 });
    z += 12;
  }
  entities.push(...horde(z, Math.max(4, Math.round(spec.zombies * 0.5)), spec.zombieHp, -0.5, 0.5, spec.zSpeed || 1.2));
  z += 16;
  entities.push({
    kind: 'boss',
    z,
    x: 0,
    w: 1.85,
    hp: spec.boss,
    speed: spec.bossSpeed || 0.7,
  });
  return {
    id: spec.id,
    name: spec.name,
    hint: spec.hint,
    bossName: spec.bossName,
    entities,
  };
}

// Stage 1 is explicit so the first-run drag path stays stable.
const stage1 = {
  id: 1,
  name: 'On-Ramp',
  hint: 'Take the left gates',
  bossName: 'The Warden',
  entities: [
    gate(16, -0.58, 'add', 6),
    gate(16, 0.58, 'add', 1),
    gate(28, -0.58, 'mul', 2),
    gate(28, 0.58, 'add', 2),
    gate(38, 0, 'add', 4, 0.46),
    { kind: 'barricade', z: 50, x: 0, w: 1.94, hp: 300 },
    ...horde(66, 10, 8, -0.7, 0.7, 1.12),
    { kind: 'brute', z: 84, x: 0, w: 1.08, hp: 240, speed: 1.02 },
    ...horde(98, 6, 8, -0.45, 0.45, 1.15),
    { kind: 'boss', z: 116, x: 0, w: 1.9, hp: 460, speed: 0.68 },
  ],
};

// Stage 2 opens with a wide red gate on the left. Steering into it
// ends a run. The right gate is the real road.
const stage2 = {
  id: 2,
  name: 'Red Cut',
  hint: 'Red gates bite',
  bossName: 'Gutter King',
  entities: [
    gate(12, -0.62, 'sub', 30, 0.64),
    gate(12, 0.56, 'add', 4, 0.56),
    gate(24, -0.58, 'mul', 2),
    gate(24, 0.58, 'div', 2),
    { kind: 'spike', z: 34, x: -0.55, w: 0.8 },
    { kind: 'barricade', z: 46, x: 0, w: 1.7, hp: 150 },
    ...horde(60, 12, 10, -0.72, 0.72, 1.2),
    { kind: 'brute', z: 78, x: 0.1, w: 1.05, hp: 200, speed: 1.08 },
    { kind: 'boulder', z: 90, x: 0.62, w: 0.46, hp: 36, speed: 3.2 },
    { kind: 'boss', z: 108, x: 0, w: 1.85, hp: 300, speed: 0.66 },
  ],
};

const later = [
  lane({
    id: 3,
    name: 'Quarry',
    hint: 'Boulders keep right',
    bossName: 'Hill Ogre',
    goodLeft: false,
    add1: 6,
    add2: 4,
    decoy: 1,
    wall: 180,
    zombies: 12,
    zombieHp: 12,
    brute: 220,
    boss: 640,
    boulder: true,
  }),
  lane({
    id: 4,
    name: 'Underpass',
    hint: 'Spikes on the right',
    bossName: 'Tunnel Maw',
    goodLeft: true,
    add1: 7,
    add2: 5,
    decoy: 2,
    badOp: 'sub',
    badValue: 4,
    wall: 220,
    zombies: 14,
    zombieHp: 14,
    brute: 260,
    boss: 760,
    spikes: true,
  }),
  lane({
    id: 5,
    name: 'Switchback',
    hint: 'Multiply, then move',
    bossName: 'Mile Eater',
    goodLeft: false,
    add1: 8,
    add2: 5,
    decoy: 2,
    divOnBad: true,
    wall: 260,
    zombies: 16,
    zombieHp: 16,
    brute: 300,
    boss: 900,
    boulder: true,
    boulderHp: 40,
  }),
  lane({
    id: 6,
    name: 'The Pits',
    hint: 'Do not clip the teeth',
    bossName: 'Pit Mother',
    goodLeft: true,
    add1: 8,
    add2: 6,
    decoy: 2,
    badOp: 'sub',
    badValue: 6,
    wall: 300,
    zombies: 16,
    zombieHp: 20,
    brute: 360,
    boss: 1100,
    spikes: true,
    zSpeed: 1.25,
  }),
  lane({
    id: 7,
    name: 'Night Freight',
    hint: 'Rollers on the left',
    bossName: 'Iron Hulk',
    goodLeft: false,
    add1: 9,
    add2: 6,
    decoy: 3,
    badOp: 'sub',
    badValue: 8,
    wall: 340,
    zombies: 18,
    zombieHp: 24,
    brute: 420,
    boss: 1300,
    boulder: true,
    boulderHp: 48,
    bSpeed: 1.12,
  }),
  lane({
    id: 8,
    name: 'Bone Yard',
    hint: 'Two walls',
    bossName: 'Yard Titan',
    goodLeft: true,
    add1: 10,
    add2: 6,
    decoy: 2,
    divOnBad: true,
    wall: 380,
    wall2: 220,
    zombies: 18,
    zombieHp: 28,
    brute: 500,
    boss: 1550,
    spikes: true,
    zSpeed: 1.28,
  }),
  lane({
    id: 9,
    name: 'Last Light',
    hint: 'Spend before you enter',
    bossName: 'Pale Crown',
    goodLeft: false,
    add1: 10,
    add2: 8,
    decoy: 3,
    badOp: 'sub',
    badValue: 10,
    wall: 440,
    zombies: 20,
    zombieHp: 32,
    brute: 600,
    boss: 1850,
    boulder: true,
    boulderHp: 60,
    bossSpeed: 0.78,
    bSpeed: 1.15,
  }),
  lane({
    id: 10,
    name: 'Dead End',
    hint: 'Everything at once',
    bossName: 'End Walker',
    goodLeft: true,
    add1: 12,
    add2: 8,
    decoy: 2,
    badOp: 'sub',
    badValue: 12,
    divOnBad: false,
    wall: 520,
    wall2: 300,
    wallW: 1.7,
    zombies: 22,
    zombieHp: 40,
    brute: 760,
    boss: 2300,
    spikes: true,
    boulder: true,
    boulderHp: 70,
    bossSpeed: 0.82,
    bSpeed: 1.18,
    zSpeed: 1.32,
  }),
];

export const STAGES = [stage1, stage2, ...later];

export function stageById(id) {
  return STAGES[id - 1] || null;
}
