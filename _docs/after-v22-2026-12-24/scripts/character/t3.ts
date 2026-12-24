import { makeRig, wear, pins, seat, THREE, missing } from "./harness";
import { restSurface, seatField, seatPin } from "../../../../src/rig/PinSeat";
import { clavicleOutward } from "../../../../src/rig/DeformationRig";
const TOPS = ["casual-basictshirt-cotton-white","casual-tshirt-cotton-pink","starterset-shirt-cotton-blackyellow","streetwear-hoodie-cotton-yellow","streetwear-jacket-nylon-red","cowboy-jeansjacket-neon","actionhero-sentineltop-nylon-yellow","streetwear-techcroptop-nylon-chainmail","winter-croppedpufferjacket-satin","streetwear-commandojacket-canvas-trentila","fancydress-weddingdressgown-lace","meta-bottorso-wood"];
const OUT = ["cowboy-coat-leather-sponsorospuze", "cowboy-poncho-owl"];
const PINS = ["attachment-geofence-01","attachment-rosebrooch-01","attachments-cansoda-ospuze-01","attachments-clover-01","attachments-detectivebadge-01","attachments-pizzaplushie-01","attachments-sportmedal-01-bronze","casual-mapleleaf-plastic-red","cowboy-claviclepistol-base","military-claviclegun-steel","streetwear-heartclavicle-metal"];
for (const cls of ["medium", "light", "heavy"] as const) {
  const rig = await makeRig(cls); let st: any;
  for (const b of [...TOPS.map(upperBody => ({ upperBody })), ...OUT.map(outerwear => ({ outerwear }))]) {
    const line: string[] = []; let err = "", un = "";
    for (const p of PINS) {
      const r = await wear(rig, { ...b, upperBack: p }, "masculine", st); st = r.state; err ||= r.errors.join(); un ||= r.unavailable.join();
      const s = seat(rig)[0]; line.push(s ? `${(s.lift * 1000).toFixed(1)}${s.reason[0]}${s.hiddenBefore.toFixed(2)}>${s.hiddenAfter.toFixed(2)}` : "-");
    }
    const parts = [...new Set((rig as any).equipped.get("upperBody")?.meshes.map((m: any) => m.userData.sourceMesh.split(".").pop()) ?? []), ...new Set((rig as any).equipped.get("outerwear")?.meshes.map((m: any) => "O:" + m.userData.sourceMesh.split(".").pop()) ?? [])];
    console.log(cls, Object.values(b)[0], "[" + parts.join(",") + "]", err, un ? "UN " + un : ""); console.log("   ", line.join("  "));
  }
}
console.log([...new Set(missing)].slice(0, 20));
