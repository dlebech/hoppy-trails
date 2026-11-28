// Usage: node inspect_glb.mjs file.glb ...  — prints animations, meshes, attributes, triangle counts
import fs from 'fs';
for (const f of process.argv.slice(2)) {
  const buf = fs.readFileSync(f);
  const len = buf.readUInt32LE(12);
  const j = JSON.parse(buf.slice(20, 20 + len).toString());
  console.log(`== ${f}`);
  const acc = j.accessors;
  const anims = (j.animations || []).map(a => {
    let max = 0;
    for (const s of a.samplers) max = Math.max(max, acc[s.input].max?.[0] ?? 0);
    return `${a.name}(${max.toFixed(2)}s, ${a.channels.length}ch)`;
  });
  console.log('animations:', anims.join(', '));
  console.log('meshes:', j.meshes.length, 'skins:', (j.skins || []).length, 'joints:', j.skins?.[0]?.joints.length,
    'materials:', (j.materials || []).length, 'textures:', (j.textures || []).length, 'nodes:', j.nodes.length);
  for (const m of j.meshes) {
    let tris = 0;
    for (const p of m.primitives) {
      tris += (p.indices !== undefined ? acc[p.indices].count : acc[p.attributes.POSITION].count) / 3;
      console.log(` mesh ${m.name} attrs:`, Object.keys(p.attributes).join(','));
    }
    console.log(` tris: ${tris}`);
  }
  const pa = j.meshes[0].primitives[0].attributes.POSITION;
  console.log(' bounds min', acc[pa].min.map(v => v.toFixed(3)), 'max', acc[pa].max.map(v => v.toFixed(3)));
}
