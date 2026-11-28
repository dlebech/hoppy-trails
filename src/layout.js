// World layout. x = east, z = south (north is -z). Units: metres.
export const WORLD = { size: 720, seg: 288 };
export const HALF = WORLD.size / 2;
export const CELL = WORLD.size / WORLD.seg;
export const WATER_Y = 0;

export const gorgeZ = (x) => 50 + 8 * Math.sin(x / 40);
export const GORGE_HALF = 7.5;            // non-walkable half-width
export const BRIDGE = { x: 0, zN: 38.5, zS: 61.5, halfW: 1.7, y: 6.5 };
export const PASS = { x: 20, z: -138, halfW: 9 };
export const PEAK = { x: 40, z: -300 };

export const TRAIL = [
  [0, 300], [8, 250], [-10, 185], [12, 125], [0, 76], [0, 24], [-18, -20], [22, -68],
  [12, -112], [20, -138], [20, -168], [-28, -200], [-52, -235], [-22, -262], [-10, -266], [15, -288], [40, -300],
];

export const SITES = {
  trailhead: { x: 0, z: 300, r: 9 },
  junction: { x: -10, z: 185, r: 4 },
  lake: { x: -95, z: 195, r: 40 },
  brewery1: { x: 125, z: 105, r: 11, rot: -2.2, name: 'Almstube' },
  pen: { x: 96, z: 138, r: 10 },
  bridgeS: { x: 0, z: 68, r: 11 },
  bridgeN: { x: 0, z: 32, r: 7 },
  plateBoot: { x: -8, z: 67 },
  platePaw: { x: 8, z: 67 },
  stump: { x: -18, z: -20, r: 4 },
  brewery2: { x: -122, z: -52, r: 11, rot: 1.9, name: 'Hollow Root' },
  chuteA: { x: -84, z: -100 },
  chuteB: { x: -104, z: -70 },
  camp: { x: 2, z: -116, r: 6 },
  ledge: { x: 56, z: -112, r: 4.5 },
  niche: { x: 29.5, z: -133 },
  dig: { x: 8, z: -188, r: 3 },
  tarn: { x: -62, z: -192, r: 13 },
  bell1: { x: -43, z: -186, r: 3.5 },
  bell2: { x: 72, z: -212, r: 4 },
  bell3: { x: -74, z: -250, r: 4 },
  brewery3: { x: -10, z: -276, r: 10, rot: 0.5, name: 'Gipfelstube' },
  cross: { x: 40, z: -300, r: 6 },
};

// 1 = meadow, 2 = forest, 3 = alpine
export function zoneOf(x, z) {
  if (z > gorgeZ(x)) return 1;
  if (z > PASS.z) return 2;
  return 3;
}

export function trailDist(x, z) {
  let best = 1e9;
  for (let i = 0; i < TRAIL.length - 1; i++) {
    const ax = TRAIL[i][0], az = TRAIL[i][1], bx = TRAIL[i + 1][0], bz = TRAIL[i + 1][1];
    const dx = bx - ax, dz = bz - az;
    let t = ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz);
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const d = Math.hypot(x - ax - dx * t, z - az - dz * t);
    if (d < best) best = d;
  }
  return best;
}
