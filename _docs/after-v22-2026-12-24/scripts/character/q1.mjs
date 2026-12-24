import fs from 'node:fs';
const A='C:/work/the-finals-outfit/assets-2026-12-24/models/';
const a=JSON.parse(fs.readFileSync(A+'reconstructed-assemblies-v1/assets.json','utf8'));
const s=JSON.parse(fs.readFileSync(A+'reconstructed-assemblies-v1/supported-items.json','utf8'));
console.log(Object.keys(a), Array.isArray(s)?s.length:Object.keys(s).slice(0,10));
for (const k of Object.keys(a)) { const v=a[k]; console.log(k, typeof v, Array.isArray(v)?v.length:(v&&typeof v==='object'?Object.keys(v).length:v)); }
const txt=JSON.stringify(a); console.log('clav', (txt.match(/clavicle_attachment/g)||[]).length);
