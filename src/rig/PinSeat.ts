import * as THREE from "three";

// (24 Dec 2026) How far a chest item must move outwards to sit on the garment under it. Our rule, not the game's: the game
// moves these items with the chest (DeformationRig.ts, the clavicle-attachment step), but its files hold no push for thick
// tops, and a pin stands 8 to 19 mm off its socket where a puffer jacket stands 30 to 50. The rig measures once in the rest
// pose, when the outfit changes (CharacterRig.refreshPinSeats), and the move then rides along with the pin's own motion.
//
// Both surfaces are read as heights along the pin's outward axis on one grid over the pin's outline: the pin's visible face
// (its highest point per cell) and the garment's top. The pin is judged by that face alone, so an item thick enough to show
// whole stays where it is even when its back is inside the cloth.
//
// A strap or pouch that lies over the pin must not push it out. The garment's own surface is taken as the plane most of the
// lower cells agree on; cells well above it are something lying on top and are left out. When too little of the outline
// belongs to one surface there is no answer to give, and the pin stays.

export interface SeatField {
  /** Height of the pin's visible face per cell, in metres along the outward axis; NaN outside its outline. */
  face: ArrayLike<number>;
  /** Height of the garment's top per cell; NaN where there is none. */
  garment: ArrayLike<number>;
  width: number;
  /** Cell size in metres. */
  step: number;
}
export interface Seat {
  /** Metres outwards: 0 or more. */
  lift: number;
  reason: "clear" | "lifted" | "capped" | "no-surface";
  /** Share of the outline the garment hides before the move, and after it. */
  hiddenBefore: number; hiddenAfter: number;
  /** Share of the garment cells that belong to the surface the pin sits on. */
  surfaceShare: number;
}

/** Cells this far above or below the fitted plane still belong to the cloth (folds, the chest's curve). */
export const SURFACE_BAND = 0.005;
/** The furthest a pin may move. The cropped puffer, the thickest top measured, needs about 31 mm. */
export const MAX_LIFT = 0.04;
/** The face must stand this far above the cloth at rest: with the arms hanging the cloth moves 1 to 2 mm against the pin, so
 *  less left small bites in a pin that was clear at rest. And the share of it that may stay under (single stray cells). */
const CLEARANCE = 0.002, STRAY = 0.02;
const MIN_SURFACE_SHARE = 0.4;

type Cell = { x: number; y: number; face: number; cloth: number };

/** Least-squares plane z = a x + b y + c. Falls back to a level one when the cells do not span a plane. */
function plane(cells: Cell[]): (cell: Cell) => number {
  let sx = 0, sy = 0, sz = 0; const n = cells.length;
  for (const c of cells) { sx += c.x; sy += c.y; sz += c.cloth; }
  const mx = sx / n, my = sy / n, mz = sz / n;
  let xx = 0, xy = 0, yy = 0, xz = 0, yz = 0;
  for (const c of cells) { const x = c.x - mx, y = c.y - my, z = c.cloth - mz; xx += x * x; xy += x * y; yy += y * y; xz += x * z; yz += y * z; }
  const det = xx * yy - xy * xy;
  if (det < 1e-9 * (xx + yy) ** 2 || !Number.isFinite(det)) return () => mz;
  const a = (xz * yy - yz * xy) / det, b = (yz * xx - xz * xy) / det;
  return c => mz + a * (c.x - mx) + b * (c.y - my);
}

/** The cells that agree on one plane, starting from `surface`. */
function grow(cells: Cell[], surface: Cell[]): Cell[] {
  for (let pass = 0; pass < 12; pass++) {
    const at = plane(surface), next = cells.filter(c => Math.abs(c.cloth - at(c)) <= SURFACE_BAND);
    if (next.length < 3) return next;
    if (next.length === surface.length) return next;
    surface = next;
  }
  return surface;
}

export function seatPin(field: SeatField): Seat {
  const cells: Cell[] = []; let outline = 0;
  for (let i = 0; i < field.face.length; i++) {
    if (!Number.isFinite(field.face[i])) continue;
    outline++;
    if (Number.isFinite(field.garment[i]))
      cells.push({ x: (i % field.width) * field.step, y: Math.floor(i / field.width) * field.step, face: field.face[i], cloth: field.garment[i] });
  }
  const hidden = (lift: number) => outline ? cells.filter(c => c.cloth > c.face + lift).length / outline : 0;
  const hiddenBefore = hidden(0);
  const stay = (reason: Seat["reason"], surfaceShare: number): Seat => ({ lift: 0, reason, hiddenBefore, hiddenAfter: hiddenBefore, surfaceShare });
  if (!cells.length) return stay("no-surface", 0);
  // Start from the lowest cells, as whatever lies on the cloth is above it, and grow to every cell that agrees. A wide pin
  // over a curved lapel finds no one surface from there, so then start from more of them.
  const sorted = [...cells].sort((p, q) => p.cloth - q.cloth);
  let surface: Cell[] = [];
  for (const start of [0.4, 0.7, 1]) {
    surface = grow(cells, sorted.slice(0, Math.max(3, Math.ceil(cells.length * start))));
    if (surface.length / cells.length >= MIN_SURFACE_SHARE) break;
  }
  const surfaceShare = surface.length / cells.length;
  if (surfaceShare < MIN_SURFACE_SHARE) return stay("no-surface", surfaceShare);
  const needed = surface.map(c => c.cloth - c.face).sort((p, q) => p - q);
  const depth = needed[Math.min(needed.length - 1, Math.floor(needed.length * (1 - STRAY)))];
  if (depth + CLEARANCE <= 0) return stay("clear", surfaceShare);
  const lift = Math.min(MAX_LIFT, depth + CLEARANCE);
  return { lift, reason: depth + CLEARANCE > MAX_LIFT ? "capped" : "lifted", hiddenBefore, hiddenAfter: hidden(lift), surfaceShare };
}

/** A mesh in the rest pose: x, y, z per vertex in metres, and its triangles (without an index, every three vertices). */
export interface Surface { points: Float64Array; index: ArrayLike<number> | null }

/** A mesh's surface through `toRest`, with the morphs it wears now. */
export function restSurface(mesh: THREE.Mesh, toRest: THREE.Matrix4): Surface {
  const count = mesh.geometry.getAttribute("position").count, points = new Float64Array(count * 3), v = new THREE.Vector3();
  // Mesh's own reader: morphs, but not the pose a skinned mesh would add.
  for (let i = 0; i < count; i++) THREE.Mesh.prototype.getVertexPosition.call(mesh, i, v).applyMatrix4(toRest).toArray(points, i * 3);
  return { points, index: mesh.geometry.getIndex()?.array ?? null };
}

/** Cloth further than this behind the pin's back is not under it (an open coat shows the inside of its back panel). */
const BEHIND = 0.02;

/** The highest point along `axis` of the pin and of the garments over each cell of the pin's outline. */
export function seatField(pin: Surface[], garments: Surface[], axis: THREE.Vector3, step = 0.001): SeatField {
  const right = new THREE.Vector3(Math.abs(axis.y) < 0.9 ? 0 : 1, Math.abs(axis.y) < 0.9 ? 1 : 0, 0).cross(axis).normalize();
  const up = new THREE.Vector3().crossVectors(axis, right);
  const along = (p: Float64Array, i: number, v: THREE.Vector3) => p[i] * v.x + p[i + 1] * v.y + p[i + 2] * v.z;
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, back = Infinity;
  for (const { points } of pin) for (let i = 0; i < points.length; i += 3) {
    const x = along(points, i, right), y = along(points, i, up);
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    back = Math.min(back, along(points, i, axis));
  }
  if (!(x1 > x0 && y1 > y0)) return { face: [], garment: [], width: 1, step };
  const width = Math.ceil((x1 - x0) / step) + 1, height = Math.ceil((y1 - y0) / step) + 1;
  const raster = ({ points: p, index }: Surface, into: Float64Array) => {
    const corners = index ? index.length : p.length / 3;
    for (let k = 0; k + 2 < corners; k += 3) {
      const a = (index ? index[k] : k) * 3, b = (index ? index[k + 1] : k + 1) * 3, c = (index ? index[k + 2] : k + 2) * 3;
      const ax = (along(p, a, right) - x0) / step, ay = (along(p, a, up) - y0) / step;
      const bx = (along(p, b, right) - x0) / step, by = (along(p, b, up) - y0) / step;
      const cx = (along(p, c, right) - x0) / step, cy = (along(p, c, up) - y0) / step;
      const l = Math.max(0, Math.ceil(Math.min(ax, bx, cx))), r = Math.min(width - 1, Math.floor(Math.max(ax, bx, cx)));
      const d = Math.max(0, Math.ceil(Math.min(ay, by, cy))), u = Math.min(height - 1, Math.floor(Math.max(ay, by, cy)));
      const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
      if (l > r || d > u || !area) continue;
      const az = along(p, a, axis), bz = along(p, b, axis), cz = along(p, c, axis);
      for (let y = d; y <= u; y++) for (let x = l; x <= r; x++) {
        const s = ((x - ax) * (cy - ay) - (cx - ax) * (y - ay)) / area, q = ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) / area;
        if (s < 0 || q < 0 || s + q > 1) continue;
        const z = az + s * (bz - az) + q * (cz - az), i = y * width + x;
        if (z >= back - BEHIND && !(into[i] >= z)) into[i] = z; // NaN: nothing there yet
      }
    }
  };
  const face = new Float64Array(width * height).fill(NaN), garment = new Float64Array(width * height).fill(NaN);
  for (const part of pin) raster(part, face);
  for (const part of garments) raster(part, garment);
  return { face, garment, width, step };
}
