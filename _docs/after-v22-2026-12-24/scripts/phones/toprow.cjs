// Width of the viewer's top button row (CharacterViewer.tsx) from its Tailwind classes and the UI font's advances.
const zlib=require('zlib'),fs=require('fs');
const b=fs.readFileSync('node_modules/@fontsource-variable/saira/files/saira-latin-wdth-normal.woff2');
const n=b.readUInt16BE(12);let p=48;
const tags=['cmap','head','hhea','hmtx','maxp','name','OS/2','post','cvt ','fpgm','glyf','loca','prep','CFF ','VORG','EBDT','EBLC','gasp','hdmx','kern','LTSH','PCLT','VDMX','vhea','vmtx','BASE','GDEF','GPOS','GSUB','EBSC','JSTF','MATH','CBDT','CBLC','COLR','CPAL','SVG ','sbix','acnt','avar','bdat','bloc','bsln','cvar','fdsc','feat','fmtx','fvar','gvar','hsty','just','lcar','mort','morx','opbd','prop','trak','Zapf','Silf','Glat','Gloc','Feat','Sill'];
const v=()=>{let r=0;for(;;){const c=b[p++];r=r*128+(c&127);if(!(c&128))return r}};
let off=0;const T={};
for(let i=0;i<n;i++){const f=b[p++];const ti=f&63;let tag;if(ti===63){tag=b.toString('latin1',p,p+4);p+=4}else tag=tags[ti];const tv=f>>6;const ol=v();let len=ol;if((tag==='glyf'||tag==='loca')?tv!==3:tv!==0)len=v();T[tag]={off,len};off+=len}
const d=zlib.brotliDecompressSync(b.subarray(p,p+b.readUInt32BE(20)));
const t=k=>d.subarray(T[k].off,T[k].off+T[k].len);
const upm=t('head').readUInt16BE(18),nh=t('hhea').readUInt16BE(34),hm=t('hmtx');
const adv=g=>hm.readUInt16BE(Math.min(g,nh-1)*4);
const cm=t('cmap');let map={};
for(let i=0;i<cm.readUInt16BE(2);i++){const o=cm.readUInt32BE(4+i*8+4);if(cm.readUInt16BE(o)===4){const s=cm.readUInt16BE(o+6)/2;for(let k=0;k<s;k++){const e=cm.readUInt16BE(o+14+k*2),st=cm.readUInt16BE(o+16+s*2+k*2),dl=cm.readInt16BE(o+16+s*4+k*2),roff=o+16+s*6+k*2,ro=cm.readUInt16BE(roff);for(let c=st;c<=e&&c<65535;c++){let g=ro?cm.readUInt16BE(roff+ro+(c-st)*2):c;if(ro&&!g)continue;map[c]=(g+dl)&65535}}}}
const raw=s=>[...s.toUpperCase()].reduce((a,c)=>a+adv(map[c.codePointAt(0)]??0),0)/upm*10;
// Calibrated on the repository's own measurement: "the full-screen button starts 24 px from the left edge at 390 px"
// (CharacterViewer.tsx:620, look Studio). Everything but the look's name is fixed by classes.
const icon=10+15+8+9+10, fixed=(32+6+32)+12+icon*3+6*3+(10+14+8+8+9+10); // two groups, gaps, three icon buttons, Lighting less its text
const studio=390-12-24-fixed;
const scale=(studio-1.4*6)/raw('Studio');
const text=s=>raw(s)*scale+1.4*[...s].length;
console.log('fixed',fixed,'"Studio" text',studio,'scale vs default instance',scale.toFixed(3));
for(const w of [430,393,390,375,360,320]){
  console.log(`\n${w} px wide: left edge of Full screen (32 px wide) / Hide UI, by look name on the Lighting button`);
  for(const s of ['Studio','Season 12 menu','Fullbright','Nighttime','Link · Studio','Link · Lobby','Link · Custom','Link · Season 12 menu']){
    const left=w-12-fixed-text(s);
    console.log(`  ${s.padEnd(24)} ${left.toFixed(0).padStart(5)} / ${(left+38).toFixed(0).padStart(4)}  ${left<=-32?'FULL SCREEN OFF SCREEN':left<0?`${(-left).toFixed(0)} px cut`:''}${left+38<=-32?' + HIDE UI OFF SCREEN':''}`);
  }
}
