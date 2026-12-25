import fs from 'node:fs';
const e=JSON.parse(fs.readFileSync('src/data/source-equipment-slots.json','utf8'));
console.log(Object.keys(e).slice(0,5), JSON.stringify(e).slice(0,600));
const items=JSON.parse(fs.readFileSync('src/data/items.json','utf8')); const by=new Map(items.map(i=>[i.id,i]));
const m=e.items??e;
const up=[];
for(const [id,v] of Object.entries(m)){ const i=by.get(id); const t=JSON.stringify(v); if(i && i.slot!=='upperBody'&&i.slot!=='outerwear' && /BodyUpper|UpperBody|Torso|Chest/i.test(t)) up.push([id,i.slot,i.name,t]); }
console.log(up.length); up.slice(0,60).forEach(x=>console.log(x.join(' | ')));
