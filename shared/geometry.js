// Shapes used by both the server (hit tests) and the client (drawing).
// World space: x is east, z is south, origin is the centre of the arena, 1 unit = 1 yalm.
//
//   { k: 'circle', x, z, r }
//   { k: 'donut',  x, z, ri, ro }
//   { k: 'rect',   x, z, w, h, rot? }   centred; w along x, h along z before rotation
//   { k: 'cone',   x, z, r, f, a }      points along facing f, a is the full angle

export const dist = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);

export function inShape(s, px, pz) {
  const dx = px - s.x;
  const dz = pz - s.z;
  switch (s.k) {
    case 'circle': return dx * dx + dz * dz <= s.r * s.r;
    case 'donut': {
      const d2 = dx * dx + dz * dz;
      return d2 >= s.ri * s.ri && d2 <= s.ro * s.ro;
    }
    case 'rect': {
      const c = Math.cos(s.rot || 0);
      const n = Math.sin(s.rot || 0);
      const lx = dx * c - dz * n;
      const lz = dx * n + dz * c;
      return Math.abs(lx) <= s.w / 2 && Math.abs(lz) <= s.h / 2;
    }
    case 'cone': {
      if (dx * dx + dz * dz > s.r * s.r) return false;
      const off = Math.atan2(dx, dz) - s.f;
      return Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) <= s.a / 2;
    }
    default: throw new Error(`Unknown shape ${s.k}`);
  }
}

/** The spot r yalms from the centre on a compass bearing: 0 is north, 90 is east. */
export const bearing = (r, deg) => [r * Math.sin((deg * Math.PI) / 180), -r * Math.cos((deg * Math.PI) / 180)];

/** Which way to face from a to look at b. */
export const facing = (ax, az, bx = 0, bz = 0) => Math.atan2(bx - ax, bz - az);

/** How far a point is past the edge of the arena; negative inside. */
export const pastEdge = (arena, x, z) => (arena.shape === 'circle' ? Math.hypot(x, z) : Math.max(Math.abs(x), Math.abs(z))) - arena.half;

/** The closest spot at least `margin` inside the edge. */
export function keepInside(arena, x, z, margin = 0) {
  const lim = arena.half - margin;
  if (arena.shape === 'circle') {
    const d = Math.hypot(x, z);
    return d > lim ? [(x / d) * lim, (z / d) * lim] : [x, z];
  }
  return [Math.max(-lim, Math.min(lim, x)), Math.max(-lim, Math.min(lim, z))];
}

/** Where p sits along the segment from a to b: how far along it, and how far off to the side. */
export function alongLine(ax, az, bx, bz, px, pz) {
  const len = dist(ax, az, bx, bz) || 1e-6;
  const [ux, uz] = [(bx - ax) / len, (bz - az) / len];
  const [dx, dz] = [px - ax, pz - az];
  return { len, along: dx * ux + dz * uz, off: Math.abs(dx * uz - dz * ux) };
}

/** A line AoE of the given width starting at a and passing through b. */
export function lineShape(ax, az, bx, bz, length, w) {
  const len = dist(ax, az, bx, bz);
  const ux = len > 1e-6 ? (bx - ax) / len : 0;
  const uz = len > 1e-6 ? (bz - az) / len : -1;
  return {
    k: 'rect', w, h: length,
    x: ax + (ux * length) / 2, z: az + (uz * length) / 2,
    rot: Math.atan2(ux, uz),
  };
}

/** Centre of the floor tile a point is in, on an n by n grid covering an arena of the given half width. */
export function tileCentre(x, z, half, n) {
  const size = (2 * half) / n;
  const snap = (p) => (Math.min(n - 1, Math.max(0, Math.floor((p + half) / size))) + 0.5) * size - half;
  return [snap(x), snap(z)];
}

/** Cut an unrotated rect down to the part that is on the arena. */
export function clipToArena(s, half) {
  const cut = (c, size) => [Math.max(-half, c - size / 2), Math.min(half, c + size / 2)];
  const [x0, x1] = cut(s.x, s.w);
  const [z0, z1] = cut(s.z, s.h);
  return { ...s, x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, h: z1 - z0 };
}

/** Rotate a point clockwise (seen from above) by quarter turns. */
export function quarterTurn([x, z], turns) {
  let p = [x, z];
  for (let i = 0; i < ((turns % 4) + 4) % 4; i++) p = [-p[1], p[0]];
  return p;
}
