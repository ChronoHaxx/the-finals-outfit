import fs from "node:fs";
import { makeRig, wear, pins, seat, THREE } from "./harness";
import { restSurface, seatField, seatPin } from "../../../../src/rig/PinSeat";
import { clavicleOutward } from "../../../../src/rig/DeformationRig";
const a = JSON.parse(fs.readFileSync("C:/work/the-finals-outfit/assets-2026-12-24/models/reconstructed-assemblies-v1/assets.json", "utf8"));
const T = "/Game/Discovery"; for (const [k, v] of Object.entries<any>(a.meshes)) if (/TechCropTop_M\./.test(k)) console.log(k, JSON.stringify(v, null, 1));
const def = JSON.parse(fs.readFileSync("C:/work/the-finals-outfit/assets-2026-12-24/models/reconstructed-assembly-v2/items/streetwear-techcroptop-nylon-chainmail.json", "utf8")); console.log(JSON.stringify(def).slice(0, 2500));
export function perPart(rig: any, slotNames = ["upperBody", "outerwear"]) {
  const spine = rig.bodyRestInverses.get("spine_03").clone().invert(), out = clavicleOutward(spine);
  const p = pins(rig).map(m => restSurface(m, spine.clone().multiply(new THREE.Matrix4().fromArray(m.userData.unseatedBind)).multiply(m.bindMatrix)));
  const res: any[] = [];
  for (const s of slotNames) for (const mesh of rig.equipped.get(s)?.meshes ?? []) {
    const i = mesh.skeleton.bones.findIndex((b: any) => rig.bonesByName.get(b.name) === b);
    const surf = restSurface(mesh, rig.bodyRestInverses.get(mesh.skeleton.bones[i].name).clone().invert().multiply(mesh.skeleton.boneInverses[i]).multiply(mesh.bindMatrix));
    const f = seatField(p, [surf], out); let n = 0, o = 0, above = 0; const d: number[] = [];
    for (let k = 0; k < f.face.length; k++) if (Number.isFinite(f.face[k])) { o++; if (Number.isFinite(f.garment[k])) { n++; d.push((f.garment[k] - f.face[k]) * 1000); } }
    d.sort((x, y) => x - y);
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    res.push({ mesh: mesh.userData.sourceMesh.split(".").pop(), src: mats.map((m: any) => m.userData.sourceMaterial?.split(".").pop()).join(), sec: mesh.geometry.userData.sourceSection?.MaterialIndex, cover: (n / o).toFixed(2), over: d.length ? [d[0], d[d.length >> 1], d[d.length - 1]].map(x => x.toFixed(1)).join("/") : "-" , alone: (seatPin(f).lift * 1000).toFixed(1) });
  }
  return res;
}
const rig = await makeRig("medium"); let st: any;
for (const top of ["streetwear-techcroptop-nylon-chainmail", "winter-croppedpufferjacket-satin", "streetwear-commandojacket-canvas-trentila", "actionhero-sentineltop-nylon-yellow", "meta-bottorso-wood"]) for (const pin of ["attachments-sportmedal-01-bronze", "attachments-detectivebadge-01"]) {
  const r = await wear(rig, { upperBody: top, upperBack: pin }, "masculine", st); st = r.state;
  console.log(top, pin, JSON.stringify(seat(rig)[0])); console.table(perPart(rig));
}
