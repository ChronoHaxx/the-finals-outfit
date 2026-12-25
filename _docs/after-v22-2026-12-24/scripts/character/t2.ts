import { makeRig, wear, pins, seat, centre, body, THREE, setFail, missing } from "./harness";
import { newOutfitPassState } from "../../../../src/rig/OutfitPass";
const PIN = "attachments-sportmedal-01-bronze", TEE = "casual-basictshirt-cotton-white", PUFF = "winter-croppedpufferjacket-satin", HOOD = "streetwear-hoodie-cotton-yellow", COAT = "cowboy-coat-leather-sponsorospuze";
const f = (v: THREE.Vector3) => v.toArray().map(n => (n * 1000).toFixed(2)).join(", ");
const show = (label: string, rig: any, r?: any) => console.log(label.padEnd(58), f(centre(rig)), "lift", seat(rig).map((s: any) => (s.lift * 1000).toFixed(2) + " " + s.reason).join("/"), rig.equippedItemIds().join("+"), r?.errors?.join("|") ?? "", r?.unavailable?.join(",") ?? "");
for (const cls of ["medium", "light", "heavy"] as const) {
  console.log("==", cls);
  const fresh = async (b: any, bt = "masculine") => { const rig = await makeRig(cls); const r = await wear(rig, b, bt); return { rig, r }; };
  let { rig, r } = await fresh({ upperBody: PUFF, upperBack: PIN }); show("fresh puffer+pin", rig, r);
  const st = r.state;
  show("same pass again", rig, await wear(rig, { upperBody: PUFF, upperBack: PIN }, "masculine", st));
  show("-> tee", rig, await wear(rig, { upperBody: TEE, upperBack: PIN }, "masculine", st));
  show("-> puffer", rig, await wear(rig, { upperBody: PUFF, upperBack: PIN }, "masculine", st));
  show("-> no top", rig, await wear(rig, { upperBack: PIN }, "masculine", st));
  await wear(rig, { upperBody: PUFF }, "masculine", st);
  show("pin off, on", rig, await wear(rig, { upperBody: PUFF, upperBack: PIN }, "masculine", st));
  setFail(/CroppedPuffer|BasicTshirt/);
  show("tee fails", rig, await wear(rig, { upperBody: TEE, upperBack: PIN }, "masculine", st));
  setFail(null);
  show("tee ok after", rig, await wear(rig, { upperBody: TEE, upperBack: PIN }, "masculine", st));
  show("fresh tee+pin", (await fresh({ upperBody: TEE, upperBack: PIN })).rig);
  if (cls === "medium") {
    show("masc -> androgynous (worn)", rig, await wear(rig, { upperBody: TEE, upperBack: PIN }, "androgynous", st));
    show("fresh androgynous tee+pin", (await fresh({ upperBody: TEE, upperBack: PIN }, "androgynous")).rig);
    const a = await fresh({ upperBody: TEE, upperBack: PIN }, "androgynous");
    show("andro -> masculine (worn)", a.rig, await wear(a.rig, { upperBody: TEE, upperBack: PIN }, "masculine", a.r.state));
    const p = await fresh({ upperBody: PUFF, upperBack: PIN }, "masculine");
    show("puffer masc -> andro (worn)", p.rig, await wear(p.rig, { upperBody: PUFF, upperBack: PIN }, "androgynous", p.r.state));
    show("fresh andro puffer", (await fresh({ upperBody: PUFF, upperBack: PIN }, "androgynous")).rig);
  }
}
console.log([...new Set(missing)].slice(0, 20));
