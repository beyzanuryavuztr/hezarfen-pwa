// Everyone in the company, drawn with a handful of instanced meshes.
// A person works at the desk, drinks tea in the courtyard, or walks between the two.
import * as T from './vendor/three.js';
import { pathToDesk } from './plan.js';

const SKIN = ['#f2c9a5', '#e0ac84', '#c98e66', '#f7d9bf'];
const HAIR = ['#2b2118', '#5a3a22', '#8c5a2b', '#1c2740', '#b5763a'];
const SHIRT = ['#2f4f86', '#3d7d7c', '#a4523f', '#c99c55', '#7886a8', '#55735f', '#ece6da'];
const TROUSER = ['#2a3348', '#474f60', '#5d5046'];
/** A stable small hash: the same agent always looks the same. */
export const looks = (id) => [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) & 0x3fffffff, 7);

const turn = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

export class People {
  constructor(scene, desks, seats, ring) {
    this.ring = ring;
    this.list = desks.filter((d) => d.agent.enabled).map((desk) => ({
      id: desk.agent.id, desk, h: looks(desk.agent.id), x: desk.seat.x, z: desk.seat.z, yaw: desk.rot,
      mode: 'desk', working: false, seat: null, path: null, done: 0,
    }));
    this.byId = new Map(this.list.map((p) => [p.id, p]));
    this.seats = seats.map((s) => ({ ...s, taken: null }));
    const n = Math.max(1, this.list.length);
    const make = (geometry, pick) => {
      const mesh = new T.InstancedMesh(geometry, new T.MeshLambertMaterial(), n);
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      mesh.castShadow = true;
      mesh.frustumCulled = false;
      this.list.forEach((p, i) => mesh.setColorAt(i, new T.Color(pick(p.h))));
      scene.add(mesh);
      return mesh;
    };
    const limb = (r, l) => new T.CapsuleGeometry(r, l, 3, 8).translate(0, -l / 2, 0); // hangs from its joint
    const skin = (h) => SKIN[h % 4];
    const hair = (h) => HAIR[(h >> 3) % 5];
    const shirt = (h) => SHIRT[(h >> 5) % 7];
    const legs = (h) => TROUSER[(h >> 7) % 3];
    const dark = () => '#1b2233';
    this.parts = {
      torso: make(new T.CapsuleGeometry(0.185, 0.3, 4, 14).scale(1, 1, 0.74), shirt),
      head: make(new T.SphereGeometry(0.185, 18, 14).scale(0.94, 1.1, 1), skin),
      neck: make(new T.CylinderGeometry(0.07, 0.085, 0.16, 10), skin),
      collar: make(new T.TorusGeometry(0.1, 0.032, 6, 14).rotateX(Math.PI / 2), () => '#fbf9f4'),
      cap: make(new T.SphereGeometry(0.205, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52).scale(0.96, 1.1, 1.02).rotateX(0.42), hair),
      long: make(new T.CapsuleGeometry(0.155, 0.2, 3, 12).scale(1.12, 1, 0.55), hair),
      bun: make(new T.SphereGeometry(0.09, 10, 8), hair),
      eyeL: make(new T.SphereGeometry(0.018, 6, 5), dark),
      eyeR: make(new T.SphereGeometry(0.018, 6, 5), dark),
      armL: make(limb(0.066, 0.3), shirt),
      armR: make(limb(0.066, 0.3), shirt),
      handL: make(new T.SphereGeometry(0.07, 8, 6), skin),
      handR: make(new T.SphereGeometry(0.07, 8, 6), skin),
      legL: make(limb(0.085, 0.3), legs),
      legR: make(limb(0.085, 0.3), legs),
    };
    this.b = new T.Matrix4();
    this.m = new T.Matrix4();
    this.q = new T.Quaternion();
    this.e = new T.Euler();
    this.v = new T.Vector3();
    this.one = new T.Vector3(1, 1, 1);
    this.none = new T.Vector3(0, 0, 0);
  }

  /** Who sits in the courtyard when there is no work. */
  seatBreaks(ids) {
    for (const id of ids) {
      const p = this.byId.get(id);
      if (!p || p.seat || p.working) continue;
      const door = p.desk.way[2];
      const far = (s) => Math.hypot(s.x - door.x, s.z - door.z);
      const free = this.seats.filter((s) => !s.taken).sort((a, b) => far(a) - far(b))[0];
      if (!free) return;
      free.taken = p;
      p.seat = free;
      Object.assign(p, { x: free.x, z: free.z, yaw: free.rot, mode: 'tea', path: null });
    }
  }

  spot(p, goal) {
    return goal === 'desk' ? { ...p.desk.seat, yaw: p.desk.rot } : { x: p.seat.x, z: p.seat.z, yaw: p.seat.rot };
  }

  /** Only real work makes people get up: ids come from cards or from the shift log. */
  setWorking(ids, still) {
    for (const p of this.list) {
      const working = ids.has(p.id);
      if (working === p.working) continue;
      p.working = working;
      if (!p.seat) continue; // already at the desk
      const goal = working ? 'desk' : 'tea';
      if (still) {
        Object.assign(p, this.spot(p, goal), { mode: goal, path: null });
        continue;
      }
      const path = pathToDesk(p.seat, p.desk, this.ring);
      if (!working) path.reverse();
      this.walk(p, path, goal, working ? 3 : 5.5);
    }
  }

  walk(p, path, goal, seconds) {
    // Called back halfway: turn around on the same path, never through a wall.
    const pts = p.mode === 'walk' && p.goal !== goal ? this.backwards(p) : path;
    const cut = [0];
    for (let i = 1; i < pts.length; i++) cut.push(cut[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
    const total = cut[cut.length - 1];
    Object.assign(p, { mode: 'walk', goal, path: pts, cut, total, done: 0, speed: Math.max(2.4, total / seconds) });
  }

  backwards(p) {
    const passed = p.path.filter((_, i) => p.cut[i] < p.done);
    return [{ x: p.x, z: p.z }, ...passed.reverse()];
  }

  get walking() {
    return this.list.some((p) => p.mode === 'walk');
  }

  step(dt, time) {
    this.list.forEach((p, i) => {
      if (p.mode === 'walk') this.move(p, dt);
      this.pose(p, i, time + (p.h % 97) / 7);
    });
    for (const mesh of Object.values(this.parts)) mesh.instanceMatrix.needsUpdate = true;
  }

  move(p, dt) {
    p.done += p.speed * dt;
    if (p.done >= p.total) {
      Object.assign(p, this.spot(p, p.goal), { mode: p.goal, path: null });
      return;
    }
    let i = 1;
    while (p.cut[i] < p.done) i++;
    const a = p.path[i - 1];
    const b = p.path[i];
    const k = (p.done - p.cut[i - 1]) / Math.max(1e-6, p.cut[i] - p.cut[i - 1]);
    p.x = a.x + (b.x - a.x) * k;
    p.z = a.z + (b.z - a.z) * k;
    p.yaw = turn(p.yaw, Math.atan2(-(b.x - a.x), -(b.z - a.z)), Math.min(1, dt * 12));
  }

  put(part, i, x, y, z, rx = 0, rz = 0, show = true) {
    this.q.setFromEuler(this.e.set(rx, 0, rz));
    this.m.compose(this.v.set(x, y, z), this.q, show ? this.one : this.none).premultiply(this.b);
    this.parts[part].setMatrixAt(i, this.m);
  }

  /** Local -z is where the person looks. */
  pose(p, i, t) {
    const walk = p.mode === 'walk';
    const busy = p.mode === 'desk' && p.working;
    const sip = p.mode === 'tea' ? Math.max(0, Math.sin(t * 0.55) - 0.72) / 0.28 : 0;
    const stride = walk ? Math.sin(p.done * 3.4) : 0;
    const hip = walk ? 0.5 + Math.abs(stride) * 0.04 : 0.56;
    const breath = Math.sin(t * 1.6) * 0.008;
    const lean = busy ? -0.14 : walk ? -0.08 : 0.03;
    this.b.makeRotationY(p.yaw).setPosition(p.x, 0.08, p.z);
    const y = hip + 0.27;
    this.put('torso', i, 0, y + breath, lean * 0.2, lean);
    const nod = busy ? Math.sin(t * 2.1) * 0.05 : 0;
    const hy = y + 0.56 + breath;
    this.put('neck', i, 0, y + 0.38 + breath, lean * 0.45, lean);
    this.put('collar', i, 0, y + 0.325 + breath, lean * 0.4, lean);
    const hz = lean * 0.55;
    this.put('head', i, 0, hy, hz, nod);
    this.put('cap', i, 0, hy + 0.02, hz + 0.015, nod);
    const style = p.h % 3;
    this.put('long', i, 0, hy - 0.11, hz + 0.12, nod, 0, style === 1);
    this.put('bun', i, 0, hy + 0.15, hz + 0.18, nod, 0, style === 2);
    const open = Math.sin(t * 1.3) < 0.995;
    this.put('eyeL', i, -0.062, hy + 0.01, hz - 0.176, 0, 0, open);
    this.put('eyeR', i, 0.062, hy + 0.01, hz - 0.176, 0, 0, open);
    for (const [s, arm, hand] of [[-1, 'armL', 'handL'], [1, 'armR', 'handR']]) {
      let rx = walk ? stride * s * 0.7 : busy ? 1.25 + Math.sin(t * 13 + s * 1.7) * 0.1 : 0.75;
      if (s > 0) rx += sip * 1.25;
      const ax = s * 0.222;
      const ay = y + 0.23;
      this.put(arm, i, ax, ay, lean * 0.4, rx, s * 0.12);
      this.put(hand, i, ax + s * 0.04, ay - Math.cos(rx) * 0.37, lean * 0.4 - Math.sin(rx) * 0.37);
    }
    for (const [s, leg] of [[-1, 'legL'], [1, 'legR']]) this.put(leg, i, s * 0.105, hip, 0, walk ? -stride * s * 0.75 : 1.2);
  }
}
