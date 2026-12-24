import fs from 'node:fs'; import path from 'node:path';
const A='C:/work/the-finals-outfit/assets-2026-12-24/models/';
const a=JSON.parse(fs.readFileSync(A+'reconstructed-assemblies-v1/assets.json','utf8'));
const by=new Map(Object.entries(a.meshes)); let k=Object.entries(a.meshes)[0]; console.log(JSON.stringify(k).slice(0,600));
const have=[]; for(const [key,v] of Object.entries(a.meshes)){ const u=v.url??v; const p=path.join(A,'reconstructed-assemblies-v1',u); if(fs.existsSync(p)) have.push([key.split('.').pop(),u,fs.statSync(p).size]); }
console.log(have.length); have.forEach(h=>console.log(h.join(' ')));
console.log(JSON.stringify(a.archetypes).slice(0,1500));
