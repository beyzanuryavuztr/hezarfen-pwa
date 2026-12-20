// The Simurg: lives on the fountain, flies to whoever starts working.
import * as T from './vendor/three.js';

const TEAL = '#128583';
const RED = '#bf3b27';
const GOLD = '#e5a93b';

const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);

export class Bird {
  constructor() {
    this.root = new T.Group();
    this.home = new T.Vector3(0, 1.42, 0);
    this.root.position.copy(this.home);
    const r = this.root;
    this.add(r, new T.SphereGeometry(0.2, 14, 10).scale(0.85, 0.85, 1.5), TEAL);
    this.add(r, new T.SphereGeometry(0.13, 12, 10), TEAL, 0, 0.2, -0.28);
    this.add(r, new T.ConeGeometry(0.045, 0.16, 8).rotateX(-Math.PI / 2), GOLD, 0, 0.2, -0.45);
    for (const s of [-1, 0, 1]) this.add(r, new T.ConeGeometry(0.025, 0.22, 6).rotateX(0.5).rotateZ(s * -0.4), RED, s * 0.05, 0.38, -0.2);
    for (const s of [-1, 1]) this.add(r, new T.SphereGeometry(0.022, 6, 5), '#12264a', s * 0.1, 0.23, -0.35);
    const feather = (w, l) => {
      const f = new T.Shape();
      f.moveTo(0, 0);
      f.quadraticCurveTo(w, l * 0.45, 0, l);
      f.quadraticCurveTo(-w, l * 0.45, 0, 0);
      return new T.ShapeGeometry(f).rotateX(Math.PI / 2);
    };
    [[-0.34, RED], [0, GOLD], [0.34, RED], [-0.17, TEAL], [0.17, TEAL]].forEach(([a, c], i) => {
      this.add(r, feather(0.13, i < 3 ? 1.15 : 0.9), c, 0, 0.02 - i * 0.004, 0.2).rotation.set(-0.12, a, 0);
    });
    this.left = this.wing(-1);
    this.right = this.wing(1);
  }

  add(parent, geometry, color, x = 0, y = 0, z = 0) {
    const m = new T.Mesh(geometry, new T.MeshLambertMaterial({ color, side: T.DoubleSide }));
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  }

  wing(s) {
    const g = new T.Group();
    g.position.set(s * 0.1, 0.06, 0);
    const shape = (span, depth) => {
      const f = new T.Shape();
      f.moveTo(0, -0.2);
      f.quadraticCurveTo(span * 0.6, -0.34, span, -0.02);
      f.quadraticCurveTo(span * 0.6, depth * 0.55, span * 0.3, depth);
      f.lineTo(0, depth * 0.75);
      return new T.ShapeGeometry(f).rotateX(Math.PI / 2).scale(s, 1, 1);
    };
    this.add(g, shape(0.95, 0.42), GOLD, 0, -0.006);
    this.add(g, shape(0.78, 0.32), TEAL);
    this.add(g, shape(0.5, 0.2), RED, 0, 0.006);
    this.root.add(g);
    return g;
  }

  flyTo(to, still) {
    const from = this.root.position.clone();
    const far = from.distanceTo(to);
    this.aloft = !to.equals(this.home);
    if (still || far < 0.1) {
      this.root.position.copy(to);
      this.flight = null;
      return;
    }
    this.flight = { from, to: to.clone(), k: 0, seconds: 0.9 + far / 14, rise: 1 + far * 0.14 };
  }

  step(dt, time) {
    const f = this.flight;
    if (f) {
      f.k = Math.min(1, f.k + dt / f.seconds);
      this.root.position.lerpVectors(f.from, f.to, ease(f.k));
      this.root.position.y += Math.sin(ease(f.k) * Math.PI) * f.rise;
      this.root.rotation.y = Math.atan2(-(f.to.x - f.from.x), -(f.to.z - f.from.z));
      if (f.k === 1) this.flight = null;
    }
    const beat = f || this.aloft ? Math.sin(time * (f ? 13 : 7)) * 0.62 + 0.12 : -1.1; // folded down when perched
    this.left.rotation.z = -beat;
    this.right.rotation.z = beat;
  }
}
