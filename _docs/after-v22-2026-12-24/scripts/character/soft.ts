import fs from "node:fs"; import zlib from "node:zlib"; import * as THREE from "three";
/** Orthographic software picture of the rig as posed: view direction `dir` (from), centre, half height (m). */
export function picture(root: THREE.Object3D, file: string, dir: THREE.Vector3, at: THREE.Vector3, half: number, size = 520, colour?: (m: THREE.Mesh) => [number, number, number] | null) {
  root.updateMatrixWorld(true);
  const z = dir.clone().normalize(), right = new THREE.Vector3(0, 1, 0).cross(z).normalize(), up = z.clone().cross(right);
  const depth = new Float64Array(size * size).fill(-Infinity), img = new Uint8Array(size * size * 3).fill(235);
  const light = z.clone().multiplyScalar(0.8).add(up.clone().multiplyScalar(0.5)).add(right.clone().multiplyScalar(-0.4)).normalize();
  const meshes: THREE.Mesh[] = []; root.traverseVisible(o => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh); });
  const v = new THREE.Vector3();
  for (const mesh of meshes) {
    const c = colour?.(mesh) ?? [150, 150, 150]; if (!c) continue;
    const n = mesh.geometry.getAttribute("position").count, p = new Float64Array(n * 3), s = size / (2 * half);
    for (let i = 0; i < n; i++) { mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld).sub(at); p[i * 3] = v.dot(right) * s + size / 2; p[i * 3 + 1] = size / 2 - v.dot(up) * s; p[i * 3 + 2] = v.dot(z); }
    const ix = mesh.geometry.index?.array, m = ix ? ix.length : n;
    for (let k = 0; k + 2 < m; k += 3) {
      const a = (ix ? ix[k] : k) * 3, b = (ix ? ix[k + 1] : k + 1) * 3, d = (ix ? ix[k + 2] : k + 2) * 3;
      const l = Math.max(0, Math.ceil(Math.min(p[a], p[b], p[d]))), r = Math.min(size - 1, Math.floor(Math.max(p[a], p[b], p[d])));
      const t = Math.max(0, Math.ceil(Math.min(p[a + 1], p[b + 1], p[d + 1]))), u = Math.min(size - 1, Math.floor(Math.max(p[a + 1], p[b + 1], p[d + 1])));
      if (l > r || t > u) continue;
      const area = (p[b] - p[a]) * (p[d + 1] - p[a + 1]) - (p[d] - p[a]) * (p[b + 1] - p[a + 1]); if (!area) continue;
      const e1 = new THREE.Vector3(p[b] - p[a], -(p[b + 1] - p[a + 1]), (p[b + 2] - p[a + 2]) * s), e2 = new THREE.Vector3(p[d] - p[a], -(p[d + 1] - p[a + 1]), (p[d + 2] - p[a + 2]) * s);
      const nn = e1.cross(e2).normalize(); const L = Math.abs(nn.x * light.dot(right) + nn.y * light.dot(up) + nn.z * light.dot(z)), g = 0.25 + 0.75 * L;
      for (let y = t; y <= u; y++) for (let x = l; x <= r; x++) {
        const q = ((x - p[a]) * (p[d + 1] - p[a + 1]) - (p[d] - p[a]) * (y - p[a + 1])) / area, w = ((p[b] - p[a]) * (y - p[a + 1]) - (x - p[a]) * (p[b + 1] - p[a + 1])) / area;
        if (q < 0 || w < 0 || q + w > 1) continue;
        const dz = p[a + 2] + q * (p[b + 2] - p[a + 2]) + w * (p[d + 2] - p[a + 2]), i = y * size + x;
        if (dz > depth[i]) { depth[i] = dz; for (let h = 0; h < 3; h++) img[i * 3 + h] = Math.min(255, c[h] * g); }
      }
    }
  }
  const raw = Buffer.alloc((size * 3 + 1) * size); for (let y = 0; y < size; y++) { raw[y * (size * 3 + 1)] = 0; Buffer.from(img.buffer, y * size * 3, size * 3).copy(raw, y * (size * 3 + 1) + 1); }
  const crc = (b: Buffer) => (zlib as any).crc32(b) >>> 0; const chunk = (t: string, d: Buffer) => { const o = Buffer.alloc(12 + d.length); o.writeUInt32BE(d.length, 0); o.write(t, 4); d.copy(o, 8); o.writeUInt32BE(crc(o.subarray(4, 8 + d.length)), 8 + d.length); return o; };
  const h = Buffer.alloc(13); h.writeUInt32BE(size, 0); h.writeUInt32BE(size, 4); h[8] = 8; h[9] = 2;
  fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", h), chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]));
}
export const paint = (m: THREE.Mesh): [number, number, number] => m.userData.sourceStaticAttachment ? [230, 90, 40] : m.userData.sourceBody ? [205, 165, 140] : [120, 150, 190];
