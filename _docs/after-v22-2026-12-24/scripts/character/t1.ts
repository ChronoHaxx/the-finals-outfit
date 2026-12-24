import { makeRig, wear, pins, seat, centre, missing } from "./harness";
const rig = await makeRig("medium");
const r = await wear(rig, { upperBody: "casual-basictshirt-cotton-white", upperBack: "attachments-sportmedal-01-bronze" });
console.log(r.errors, r.unavailable, pins(rig).length, JSON.stringify(seat(rig)), centre(rig).toArray());
console.log(missing.slice(0, 20));
console.log(rig.equippedItemIds());
