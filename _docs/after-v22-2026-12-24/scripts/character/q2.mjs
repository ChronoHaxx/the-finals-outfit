import fs from 'node:fs';
const A='C:/work/the-finals-outfit/assets-2026-12-24/models/';
const a=JSON.parse(fs.readFileSync(A+'reconstructed-assemblies-v1/assets.json','utf8'));
const s=JSON.parse(fs.readFileSync(A+'reconstructed-assemblies-v1/supported-items.json','utf8'));
for (const [k,v] of Object.entries(a.attachmentFrames)) { console.log(k, JSON.stringify(v).slice(0,700)); }
console.log(Object.entries(s).map(([k,v])=>[k,Array.isArray(v)?v.length:(v&&typeof v==='object')?Object.keys(v).length:v]));
const dir=A+'reconstructed-assembly-v2/items/'; const fsn=fs.readdirSync(dir); console.log(fsn.length, fsn.slice(0,5));
const cat=JSON.parse(fs.readFileSync('src/data/items.json','utf8')); const items=Array.isArray(cat)?cat:cat.items; const by=new Map(items.map(i=>[i.id,i]));
const sup=new Set((Array.isArray(s.items)?s.items:Object.keys(s.items)).map(x=>typeof x==='string'?x:x.id));
const hit=[];
for(const f of fsn){ const t=fs.readFileSync(dir+f,'utf8'); if(/clavicle_attachment/i.test(t)){ const id=f.replace(/\.json$/,''); const i=by.get(id); hit.push([id,i?.slot,sup.has(id)]);} }
console.log(hit.length); for(const h of hit) console.log(h.join(' | '));
const slotc={}; for(const i of items){ const k=i.slot; slotc[k]??=[0,0]; slotc[k][0]++; if(sup.has(i.id)) slotc[k][1]++; } console.log(slotc);
