import { makeRig, wear, centre, THREE, seat } from "./harness"; import { picture, paint } from "./soft";
const D = "scripts/generated/bughunt/character/out/";
const rig = await makeRig("medium"); let st: any;
for (const [n, top] of [["chain", "streetwear-techcroptop-nylon-chainmail"], ["puffer", "winter-croppedpufferjacket-satin"]]) {
  const r = await wear(rig, { upperBody: top, upperBack: "attachments-sportmedal-01-bronze" }, "masculine", st); st = r.state;
  const c = centre(rig); console.log(n, JSON.stringify(seat(rig)[0]), c.toArray());
  picture(rig.root, D + n + "-front.png", new THREE.Vector3(0.1, 0.1, 1), new THREE.Vector3(0.05, c.y - 0.03, c.z), 0.3, 520, paint);
  picture(rig.root, D + n + "-side.png", new THREE.Vector3(1, 0.15, 0.25), c, 0.15, 520, paint);
  picture(rig.root, D + n + "-top.png", new THREE.Vector3(0.35, 0.9, 0.5), c, 0.15, 520, paint);
}
