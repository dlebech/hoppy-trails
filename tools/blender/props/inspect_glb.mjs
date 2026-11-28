// node tools/blender/props/inspect_glb.mjs [file.glb]
// Prints name, tris, bbox size (glTF space, Y-up), COLOR_0 for each mesh node,
// and checks every name required by the props brief.
import fs from 'node:fs';
const file = process.argv[2] || new URL('../../../public/assets/props.glb', import.meta.url).pathname;
const buf = fs.readFileSync(file);
const jsonLen = buf.readUInt32LE(12);
const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
const REQUIRED = `PineA PineB PineSnow Larch DeadTree Stump Bush GrassTuft Fern RockA RockB RockC Boulder Cairn
Hops Gentian Edelweiss Juniper Elderflower SpruceTips Chanterelle Cloudberry Moonbloom Barley
Brewery Barrel Mug Signpost TrailMarker Bench Campfire Lantern PlatePaw PlateBoot PlateRock
Gate GatePost FencePiece LogBridge Log Crate Bell Page Bone Stick Flag Cross
FlowerA FlowerB FlowerC Reeds LilyPad Jetty Cow Marmot Woodpile RockSnow Haystack`.split(/\s+/);
const LIMITS = { PineA: 220, PineB: 220, GrassTuft: 24, Fern: 40, Brewery: 2500,
  Hops: 150, Gentian: 150, Edelweiss: 150, Juniper: 150, Elderflower: 150, SpruceTips: 150,
  Chanterelle: 150, Cloudberry: 150, Moonbloom: 150, Barley: 150,
  FlowerA: 30, FlowerB: 30, FlowerC: 30, Reeds: 40, Jetty: 250, Cow: 350, Marmot: 120 };
let total = 0, bad = 0;
const rows = [];
for (const node of gltf.nodes) {
  if (node.mesh === undefined) continue;
  const mesh = gltf.meshes[node.mesh];
  let tris = 0, hasCol = true, min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9];
  for (const p of mesh.primitives) {
    tris += (p.indices !== undefined ? gltf.accessors[p.indices].count : gltf.accessors[p.attributes.POSITION].count) / 3;
    if (p.attributes.COLOR_0 === undefined) hasCol = false;
    const a = gltf.accessors[p.attributes.POSITION];
    for (let i = 0; i < 3; i++) { min[i] = Math.min(min[i], a.min[i]); max[i] = Math.max(max[i], a.max[i]); }
  }
  total += tris;
  const size = max.map((v, i) => (v - min[i]).toFixed(2));
  const lim = LIMITS[node.name];
  const flag = (lim && tris > lim ? ` OVER(${lim})` : '') + (hasCol ? '' : ' NO_COLOR_0') +
    (mesh.primitives.length > 1 ? ' MULTI_PRIM' : '') + (node.translation && node.translation.some(v => Math.abs(v) > 1e-6) ? ' NOT_AT_ORIGIN' : '');
  if (flag) bad++;
  rows.push(`${node.name.padEnd(12)} tris=${String(tris).padStart(5)}  size(x,y,z)=${size.join(' x ')}  min=${min.map(v => v.toFixed(2)).join(',')}  COLOR_0=${hasCol}${flag}`);
}
console.log(rows.join('\n'));
const names = new Set(gltf.nodes.map(n => n.name));
const missing = REQUIRED.filter(n => !names.has(n));
const extra = [...names].filter(n => !REQUIRED.includes(n));
console.log(`\nmeshes=${rows.length} totalTris=${total} materials=${gltf.materials?.map(m => m.name).join(',')} textures=${gltf.textures?.length || 0} fileKB=${(buf.length / 1024).toFixed(0)}`);
console.log(`missing: ${missing.join(' ') || 'none'}   extra: ${extra.join(' ') || 'none'}   flagged rows: ${bad}`);
if (missing.length || bad) process.exitCode = 1;
