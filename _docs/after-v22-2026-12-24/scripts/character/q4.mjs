import fs from 'node:fs';
const e=JSON.parse(fs.readFileSync('src/data/source-equipment-slots.json','utf8'));
console.log(Object.keys(e));
const items=JSON.parse(fs.readFileSync('src/data/items.json','utf8')); const by=new Map(items.map(i=>[i.id,i]));
const c={}; for(const id of e.fullBody){ const s=by.get(id)?.slot; (c[s]??=[]).push(id);} for(const [s,v] of Object.entries(c)) console.log(s,v.length, v.slice(0,40).join(', '));
const occ=e.slotsByItem??{}; const r={}; for(const [id,v] of Object.entries(occ)){ const i=by.get(id); if(!i) continue; if(i.slot==='upperBody'||i.slot==='outerwear') continue; if(v.some(x=>/BodyUpper|Upper/i.test(x))) (r[i.slot]??=[]).push(id+':'+v.join('+')); } for(const [s,v] of Object.entries(r)) console.log('OCC',s,v.length,v.slice(0,80).join('\n   '));
const all={}; for(const v of Object.values(occ)) for(const x of v) all[x]=(all[x]??0)+1; console.log(all);
