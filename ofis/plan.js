// Floor plan: turns the staff list into rooms, desks, doors and walking paths.
// Pure math, no three.js, so it is tested with plain node (app/test_js).
//
// The building is a square ring around a courtyard. Every side is a strip of
// rooms; (u, v) are strip coordinates: u along the strip, v from the outer
// wall (0) to the courtyard (DEPTH).

export const DEPTH = 6.6;
const PITCH = 2.2; // width of one desk
const LANE = 1.6; // free lane in every room, from the aisle to the door
const AISLE = 3.0;
const CORRIDOR = 0.9; // distance of the walking ring from the courtyard glass

const cols = (n) => Math.max(1, Math.ceil(n / 2));
const need = (n) => Math.max(4.8, cols(n) * PITCH + LANE);

/** World position of a strip coordinate. North is -z, the entrance is on the south side. */
export function place(side, u, v, width) {
  const h = width / 2;
  switch (side) {
    case 'n': return { x: -h + u, z: -h + v };
    case 's': return { x: -h + u, z: h - v };
    case 'e': return { x: h - v, z: -h + DEPTH + u };
    default: return { x: -h + v, z: -h + DEPTH + u };
  }
}

/** Rotation around y that makes local -z point out of the building. */
export const OUTWARD = { n: 0, s: Math.PI, e: -Math.PI / 2, w: Math.PI / 2 };

function pack(rooms, width) {
  const strips = { n: [], s: [], e: [], w: [] };
  const free = { n: width, s: width, e: width - 2 * DEPTH, w: width - 2 * DEPTH };
  const put = (side, room) => {
    strips[side].push(room);
    free[side] -= room.need;
  };
  const staff = rooms.filter((r) => r.id !== 'lobi').sort((a, b) => b.need - a.need || a.order - b.order);
  // Corner rooms touch the courtyard only with their inner part: the biggest ones go there.
  const corner = (r) => ({ ...r, need: Math.max(r.need, DEPTH + LANE + 0.2) });
  const ends = staff.splice(0, 4).map(corner);
  ['n', 's', 's', 'n'].forEach((side, i) => ends[i] && put(side, ends[i]));
  put('s', rooms.find((r) => r.id === 'lobi'));
  for (const room of staff) {
    const side = ['e', 'w', 'n', 's'].sort((a, b) => free[b] - free[a])[0];
    if (free[side] < room.need) return null;
    put(side, room);
  }
  return Object.values(free).some((f) => f < 0) ? null : strips;
}

export function makePlan(departments) {
  const rooms = departments.map((d, order) => ({ ...d, order, need: need(d.agents.length) }));
  rooms.push({ id: 'lobi', name: 'Giriş', agents: [], need: 6 });
  rooms.push({ id: 'mutfak', name: 'Mutfak', agents: [], need: 4.8, order: 99 });
  let width = 24;
  let strips = null;
  while (!(strips = pack(rooms, width))) width += 0.5;

  const inner = width / 2 - DEPTH; // half size of the courtyard
  const plan = { width, inner, ring: inner - CORRIDOR, rooms: [] };
  for (const side of ['n', 's', 'e', 'w']) {
    const list = strips[side];
    if (side === 'n' || side === 's') {
      // ends stay at the ends, the lobby sits in the middle
      const [a, b, ...rest] = list;
      const lobby = rest.filter((r) => r.id === 'lobi');
      const others = rest.filter((r) => r.id !== 'lobi');
      const half = Math.ceil(others.length / 2);
      list.splice(0, list.length, a, ...others.slice(0, half), ...lobby, ...others.slice(half), ...(b ? [b] : []));
    }
    const length = side === 'n' || side === 's' ? width : width - 2 * DEPTH;
    const spare = (length - list.reduce((s, r) => s + r.need, 0)) / list.length;
    let u = 0;
    list.forEach((r, i) => {
      const len = r.need + spare;
      plan.rooms.push(furnish(r, side, u, len, u + len / 2 < length / 2, width));
      u += len;
    });
  }
  return plan;
}

function furnish(r, side, u0, len, leftHalf, width) {
  const at = (u, v) => place(side, u, v, width);
  let lane = leftHalf ? u0 + len - LANE / 2 : u0 + LANE / 2; // on the side nearer the middle
  if (side === 'n' || side === 's') { // the door must reach the courtyard even if one room fills the side
    lane = Math.max(DEPTH + LANE / 2, Math.min(width - DEPTH - LANE / 2, lane));
  }
  const start = leftHalf ? u0 : u0 + LANE;
  const n = cols(r.agents.length);
  const pitch = (len - LANE) / n;
  const desks = r.agents.map((agent, i) => {
    const front = i % 2 === 1; // odd desks look at the courtyard
    const u = start + pitch * (Math.floor(i / 2) + 0.5);
    const out = OUTWARD[side];
    return {
      agent,
      desk: at(u, front ? 4.95 : 1.15),
      seat: at(u, front ? 4.1 : 2.0),
      rot: front ? out + Math.PI : out,
      way: [at(u, AISLE), at(lane, AISLE), at(lane, DEPTH + CORRIDOR)], // seat to the ring
    };
  });
  const a = at(u0, 0);
  const b = at(u0 + len, DEPTH);
  return {
    id: r.id, name: r.name, side, u0, len, lane, desks,
    rect: { x0: Math.min(a.x, b.x), x1: Math.max(a.x, b.x), z0: Math.min(a.z, b.z), z1: Math.max(a.z, b.z) },
    center: at(u0 + len / 2, DEPTH / 2),
    door: at(lane, DEPTH),
    nook: at(lane, 0.95), // free corner for the thing that makes the room recognisable
  };
}

/** Nearest point of the walking ring (a square with half size r). */
export function toRing(p, r) {
  const c = (n) => Math.max(-r, Math.min(r, n));
  const q = { x: c(p.x), z: c(p.z) };
  if (Math.abs(q.x) === r || Math.abs(q.z) === r) return q;
  return Math.abs(q.x) > Math.abs(q.z) ? { x: Math.sign(q.x) * r, z: q.z } : { x: q.x, z: Math.sign(q.z || 1) * r };
}

/** Walk along the ring from a to b, the shorter way round. */
export function alongRing(a, b, r) {
  const s = (p) => {
    if (p.z === -r) return p.x + r;
    if (p.x === r) return 2 * r + p.z + r;
    if (p.z === r) return 4 * r + (r - p.x);
    return 6 * r + (r - p.z);
  };
  const corners = [{ x: r, z: -r }, { x: r, z: r }, { x: -r, z: r }, { x: -r, z: -r }];
  const total = 8 * r;
  const from = s(a);
  const ahead = (s(b) - from + total) % total;
  const forward = ahead <= total / 2;
  const reach = forward ? ahead : total - ahead;
  const between = corners
    .map((p, i) => {
      const at = ((i + 1) * 2 * r) % total;
      return { p, d: forward ? (at - from + total) % total : (from - at + total) % total };
    })
    .filter((c) => c.d > 1e-6 && c.d < reach - 1e-6)
    .sort((x, y) => x.d - y.d)
    .map((c) => c.p);
  return [a, ...between, b];
}

/** Full path from a courtyard seat to a desk seat. */
export function pathToDesk(seat, desk, r) {
  const door = toRing(desk.way[2], r);
  return [seat, ...alongRing(toRing(seat, r), door, r), desk.way[1], desk.way[0], desk.seat];
}
