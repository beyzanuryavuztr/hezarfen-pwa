// The campus: a company building around a courtyard, served on an İznik plate.
// Everything that never moves is merged into a few meshes (phones hate draw calls).
import * as T from './vendor/three.js';
import { DEPTH, OUTWARD, place } from './plan.js';

export const C = {
  wall: '#f6f4ee', wallIn: '#ece9e0', cobalt: '#1d4e9e', ink: '#12264a', turquoise: '#128583', bole: '#bf3b27',
  saffron: '#e5a93b', wood: '#c68f5c', woodDark: '#8a5a35', grass: '#8cc07a', grassDark: '#6fa961', stone: '#e4ddcf',
  white: '#ffffff', steel: '#8f9bb0', dark: '#26334d', leaf: '#4f9467', leafLight: '#7fb970', cypress: '#2f6d55',
};
export const WALL = 2.5;
const LOW = 1.15;

const unit = {
  box: new T.BoxGeometry(1, 1, 1),
  cyl: new T.CylinderGeometry(1, 1, 1, 14),
  cone: new T.ConeGeometry(1, 1, 9),
  ball: new T.IcosahedronGeometry(1, 2),
  blob: new T.IcosahedronGeometry(1, 1),
};

/** Collects coloured shapes and bakes them into one mesh. */
export class Batch {
  constructor() {
    this.pos = []; this.nor = []; this.col = []; this.idx = [];
    this.base = new T.Matrix4();
    this.m = new T.Matrix4(); this.n = new T.Matrix4();
  }

  /** Following shapes are placed relative to this point and turn. */
  at(x, z, rot = 0, y = 0) {
    this.base.makeRotationY(rot).setPosition(x, y, z);
    return this;
  }

  add(geometry, color, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) {
    const g = geometry;
    this.m.compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(sx, sy, sz));
    this.m.premultiply(this.base);
    const normal = this.n.copy(this.m).invert().transpose();
    const c = new T.Color(color);
    const start = this.pos.length / 3;
    const p = new T.Vector3();
    for (let i = 0; i < g.attributes.position.count; i++) {
      p.fromBufferAttribute(g.attributes.position, i).applyMatrix4(this.m);
      this.pos.push(p.x, p.y, p.z);
      p.fromBufferAttribute(g.attributes.normal, i).transformDirection(normal);
      this.nor.push(p.x, p.y, p.z);
      this.col.push(c.r, c.g, c.b);
    }
    if (g.index) for (const i of g.index.array) this.idx.push(start + i);
    else for (let i = 0; i < g.attributes.position.count; i++) this.idx.push(start + i);
    return this;
  }

  /** Box standing on y. */
  box(w, h, d, x, y, z, color, ry = 0) { return this.add(unit.box, color, x, y + h / 2, z, w, h, d, 0, ry, 0); }
  /** Box with soft edges, for furniture. */
  soft(w, h, d, x, y, z, color, ry = 0, r = 0.05) {
    return this.add(new T.RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.01, h / 2.01, d / 2.01)), color, x, y + h / 2, z, 1, 1, 1, 0, ry, 0);
  }
  cyl(r, h, x, y, z, color, top = r) {
    const g = top === r ? unit.cyl : new T.CylinderGeometry(top / r, 1, 1, 14);
    return this.add(g, color, x, y + h / 2, z, r, h, r);
  }
  cone(r, h, x, y, z, color) { return this.add(unit.cone, color, x, y + h / 2, z, r, h, r); }
  ball(r, x, y, z, color, sy = 1) { return this.add(unit.ball, color, x, y, z, r, r * sy, r); }
  blob(r, x, y, z, color, sy = 1) { return this.add(unit.blob, color, x, y, z, r, r * sy, r, 0, x * 7 + z, 0); }

  mesh(material, { cast = true, receive = true } = {}) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('normal', new T.BufferAttribute(new Float32Array(this.nor), 3));
    g.setAttribute('color', new T.BufferAttribute(new Float32Array(this.col), 3));
    g.setIndex(this.idx);
    const mesh = new T.Mesh(g, material);
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    return mesh;
  }
}

/** Eight-pointed star of two squares, the shape every Seljuk tile starts from. */
function star(r) {
  const s = new T.Shape();
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8;
    const d = i % 2 ? r * 0.765 : r;
    s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * d, Math.sin(a) * d);
  }
  s.closePath();
  return s;
}

function texture(w, h, draw, repeatX = 1) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'));
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.wrapS = T.RepeatWrapping;
  t.repeat.x = repeatX;
  t.anisotropy = 8;
  return t;
}

/** Plate rim: saz leaves and tulips between cobalt bands. */
function rimTexture() {
  return texture(512, 256, (g) => {
    g.fillStyle = '#fbfaf5'; g.fillRect(0, 0, 512, 256);
    g.fillStyle = C.cobalt; g.fillRect(0, 0, 512, 22); g.fillRect(0, 234, 512, 22);
    g.fillStyle = C.turquoise; g.fillRect(0, 30, 512, 7); g.fillRect(0, 219, 512, 7);
    g.lineCap = 'round';
    g.strokeStyle = C.turquoise; g.lineWidth = 7;
    g.beginPath(); // one wave per repeat, so the ends meet
    for (let x = 0; x <= 512; x += 8) g.lineTo(x, 128 + Math.sin((x / 512) * Math.PI * 2) * 48);
    g.stroke();
    const leaf = (x, y, a, color, size) => {
      g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = color;
      g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(size * 0.5, -size * 0.45, size, 0); g.quadraticCurveTo(size * 0.5, size * 0.25, 0, 0);
      g.fill(); g.restore();
    };
    const tulip = (x, y, up) => {
      g.save(); g.translate(x, y); g.scale(1, up ? 1 : -1);
      g.fillStyle = C.cobalt;
      for (const s of [-1, 1]) { g.beginPath(); g.moveTo(0, 30); g.bezierCurveTo(s * 40, 22, s * 34, -18, s * 24, -42); g.quadraticCurveTo(s * 8, -20, 0, 30); g.fill(); }
      g.fillStyle = C.bole; g.beginPath(); g.moveTo(0, 28); g.bezierCurveTo(18, 8, 12, -24, 0, -50); g.bezierCurveTo(-12, -24, -18, 8, 0, 28); g.fill();
      g.restore();
    };
    const flower = (x, y) => {
      g.fillStyle = C.cobalt;
      for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; g.beginPath(); g.arc(x + Math.cos(a) * 17, y + Math.sin(a) * 17, 10, 0, 7); g.fill(); }
      g.fillStyle = '#fbfaf5'; g.beginPath(); g.arc(x, y, 12, 0, 7); g.fill();
      g.fillStyle = C.bole; g.beginPath(); g.arc(x, y, 7, 0, 7); g.fill();
    };
    tulip(128, 112, true); tulip(384, 144, false);
    flower(256, 70); flower(0, 186); flower(512, 186);
    leaf(60, 160, -0.5, C.turquoise, 60); leaf(205, 165, 2.6, C.turquoise, 56); leaf(320, 88, 0.4, C.turquoise, 60); leaf(462, 92, -2.6, C.turquoise, 56);
    leaf(225, 190, 0.1, C.cobalt, 60); leaf(480, 66, 3.1, C.cobalt, 60);
  }, 18);
}

/** Pool floor and lobby floor: star and cross tiles. */
export function tileTexture(repeat) {
  const t = texture(128, 128, (g) => {
    g.fillStyle = '#23a39c'; g.fillRect(0, 0, 128, 128);
    const one = (x, y, r, color) => {
      g.fillStyle = color; g.beginPath();
      for (let i = 0; i < 16; i++) { const a = (i * Math.PI) / 8; const d = i % 2 ? r * 0.765 : r; g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); }
      g.fill();
    };
    one(64, 64, 60, '#e9f5f3'); one(64, 64, 50, C.cobalt); one(64, 64, 20, '#e9f5f3');
  }, repeat);
  t.wrapT = T.RepeatWrapping;
  t.repeat.y = repeat;
  return t;
}

/** What makes each department recognisable: rug colour, and a thing in the free corner. */
const ROOMS = {
  cekirdek: { rug: C.cobalt, wall: emblemWall, nook: trophies },
  komuta: { rug: '#4c78ba', wall: calendar, nook: cabinet },
  yarisma: { rug: C.turquoise, wall: whiteboard, nook: trophies },
  girisim: { rug: '#54658c', wall: screens, nook: rack },
  kariyer: { rug: '#cf6a50', wall: photos, nook: camera },
  bilgi: { rug: '#3f7d6e', wall: shelves, nook: globe },
  topluluk: { rug: '#e0a544', wall: bunting, nook: speaker },
  kalite: { rug: '#7d88a8', wall: checklist, nook: cabinet },
  akademi: { rug: '#4b8f82', wall: blackboard, nook: globe },
  dil: { rug: '#d08b5e', wall: photos, nook: plant },
  'ic-dunya': { rug: '#8fae87', wall: null, nook: lamp },
};
const plain = { rug: '#6c7fb8', wall: whiteboard, nook: plant };

// Wall things: x along the wall, hung on the inner face (local +z is the room).
function frame(b, w, h, y, color, x = 0) { b.box(w + 0.12, h + 0.12, 0.05, x, y - 0.06, 0.03, C.woodDark).box(w, h, 0.06, x, y, 0.04, color); }
function whiteboard(b) {
  frame(b, 2.6, 1.0, 1.15, '#ffffff');
  [[-0.9, 0.5, C.bole], [-0.3, 0.8, C.cobalt], [0.45, 0.4, C.turquoise], [0.95, 0.6, C.saffron]].forEach(([x, w, c], i) => b.box(w, 0.07, 0.02, x, 1.4 + (i % 3) * 0.22, 0.08, c));
}
function calendar(b) {
  frame(b, 2.4, 1.1, 1.1, '#ffffff');
  for (let i = 0; i < 18; i++) b.box(0.26, 0.2, 0.02, -0.95 + (i % 6) * 0.38, 1.18 + Math.floor(i / 6) * 0.31, 0.08, ['#dfe7f2', '#cfdcf0', '#cfdcf0', C.saffron, '#cfdcf0', C.turquoise, '#cfdcf0'][(i * 5) % 7]);
}
function blackboard(b) { frame(b, 2.6, 1.0, 1.15, '#2f5d50'); b.box(0.9, 0.04, 0.02, -0.6, 1.75, 0.08, '#e8efe9').box(1.3, 0.04, 0.02, -0.4, 1.55, 0.08, '#e8efe9').box(0.5, 0.04, 0.02, 0.7, 1.4, 0.08, C.saffron); }
function checklist(b) { frame(b, 1.5, 1.1, 1.1, C.ink); for (let i = 0; i < 4; i++) b.box(0.14, 0.14, 0.02, -0.5, 1.2 + i * 0.24, 0.08, '#63c9a0').box(0.75, 0.05, 0.02, 0.12, 1.245 + i * 0.24, 0.08, '#dbe5f3'); }
function screens(b) { for (const x of [-1.05, 0, 1.05]) b.box(0.95, 0.62, 0.06, x, 1.45, 0.04, C.ink).box(0.5, 0.05, 0.02, x - 0.1, 1.85, 0.08, '#6fcfcb').box(0.3, 0.05, 0.02, x - 0.2, 1.72, 0.08, C.saffron).box(0.6, 0.05, 0.02, x - 0.05, 1.59, 0.08, '#9cc0f5'); }
function photos(b) { [[-0.9, 0.6, 0.75, C.saffron], [-0.1, 0.75, 0.55, C.turquoise], [0.75, 0.55, 0.8, C.cobalt]].forEach(([x, w, h, c]) => { frame(b, w, h, 1.3, '#fffaf0', x); b.box(w * 0.6, h * 0.5, 0.02, x, 1.3 + h * 0.25, 0.08, c); }); }
function shelves(b) {
  for (const x of [-1.15, 1.15]) {
    for (let s = 0; s < 3; s++) {
      b.box(2.1, 0.05, 0.28, x, 1.05 + s * 0.45, 0.15, C.wood);
      for (let i = 0; i < 12; i++) b.box(0.11, 0.24 + ((i * 7 + s) % 4) * 0.035, 0.2, x - 0.92 + i * 0.165, 1.1 + s * 0.45, 0.15, [C.cobalt, C.bole, C.saffron, C.turquoise, '#e9e3d3', '#54658c'][(i * 5 + s * 2) % 6]);
    }
  }
}
function bunting(b) { for (let i = 0; i < 9; i++) b.add(unit.cone, [C.bole, C.cobalt, C.saffron, C.turquoise][i % 4], -1.6 + i * 0.4, 1.9 - Math.sin((i / 8) * Math.PI) * 0.22, 0.08, 0.17, 0.34, 0.03, Math.PI, 0, 0); frame(b, 1.4, 0.75, 0.95, '#fffaf0'); b.box(0.9, 0.3, 0.02, 0, 1.15, 0.08, C.bole); }
function emblemWall(b) { b.add(new T.CylinderGeometry(0.62, 0.62, 0.06, 28), C.cobalt, 0, 1.6, 0.05, 1, 1, 1, Math.PI / 2); b.add(new T.ExtrudeGeometry(star(0.5), { depth: 0.03, bevelEnabled: false }), C.saffron, 0, 1.6, 0.08); b.add(new T.CylinderGeometry(0.2, 0.2, 0.04, 20), C.white, 0, 1.6, 0.12, 1, 1, 1, Math.PI / 2); }

// Corner things, about one square metre each.
function plant(b) { b.cyl(0.2, 0.36, 0, 0, 0, C.white, 0.26); for (const [x, y, z, r] of [[0, 0.75, 0, 0.36], [0.2, 1.0, 0.08, 0.26], [-0.16, 1.1, -0.06, 0.24]]) b.blob(r, x, y, z, C.leaf); }
function trophies(b) { b.soft(0.95, 0.95, 0.42, 0, 0, 0, C.woodDark); for (const [x, s] of [[-0.28, 0.8], [0.02, 1.15], [0.3, 0.7]]) b.cyl(0.07 * s, 0.07, x, 0.95, 0, C.ink).cyl(0.025, 0.14 * s, x, 1.02, 0, C.saffron).cyl(0.05 * s, 0.18 * s, x, 1.02 + 0.14 * s, 0, C.saffron, 0.12 * s); }
function cabinet(b) { b.soft(0.95, 1.15, 0.45, 0, 0, 0, '#dfe6ef'); for (let i = 0; i < 3; i++) b.box(0.8, 0.02, 0.02, 0, 0.36 + i * 0.36, 0.23, C.steel).box(0.2, 0.04, 0.04, 0, 0.2 + i * 0.36, 0.24, C.cobalt); plantOn(b, 1.15); }
function plantOn(b, y) { b.cyl(0.09, 0.14, 0.2, y, 0, C.bole, 0.12); b.blob(0.2, 0.2, y + 0.28, 0, C.leafLight); }
function rack(b) { b.soft(0.75, 1.75, 0.6, 0, 0, 0, C.dark); for (let i = 0; i < 7; i++) { b.box(0.62, 0.16, 0.02, 0, 0.18 + i * 0.21, 0.3, '#3b4b6d'); b.box(0.05, 0.05, 0.02, -0.22, 0.235 + i * 0.21, 0.32, i % 3 ? '#63c9a0' : C.saffron).box(0.05, 0.05, 0.02, -0.12, 0.235 + i * 0.21, 0.32, '#63c9a0'); } }
function camera(b) { for (const a of [0, 2.1, 4.2]) b.add(unit.cyl, C.dark, Math.cos(a) * 0.18, 0.5, Math.sin(a) * 0.18, 0.022, 1.05, 0.022, Math.sin(a) * -0.33, 0, Math.cos(a) * 0.33); b.soft(0.3, 0.24, 0.36, 0, 1.02, 0, C.ink).add(unit.cyl, C.steel, 0, 1.14, 0.24, 0.08, 0.14, 0.08, Math.PI / 2); b.cyl(0.02, 1.7, 0.5, 0, -0.1, C.dark).soft(0.5, 0.5, 0.1, 0.5, 1.5, -0.05, '#fff6df'); }
function globe(b) { b.soft(0.6, 0.62, 0.5, 0, 0, 0, C.wood).cyl(0.14, 0.05, 0, 0.62, 0, C.woodDark).ball(0.27, 0, 0.97, 0, '#4a90c9').blob(0.2, 0.1, 1.03, 0.1, C.leafLight).blob(0.16, -0.13, 0.9, 0.1, C.leafLight); }
function speaker(b) { b.cyl(0.03, 1.1, 0, 0, 0, C.dark).soft(0.42, 0.62, 0.36, 0, 1.0, 0, C.ink).add(unit.cyl, C.steel, 0, 1.22, 0.18, 0.13, 0.04, 0.13, Math.PI / 2); b.cyl(0.22, 0.04, 0, 0, 0, C.dark); }
function lamp(b) { b.cyl(0.36, 0.14, -0.1, 0, 0.1, C.saffron).cyl(0.34, 0.12, -0.1, 0.14, 0.1, C.bole).cyl(0.02, 1.4, 0.35, 0, -0.1, C.woodDark).cone(0.28, 0.3, 0.35, 1.35, -0.1, '#ffe7b0'); b.blob(0.2, -0.1, 0.42, 0.1, C.leafLight, 0.5); }

function desk(b, d) {
  b.at(d.desk.x, d.desk.z, d.rot);
  // Local -z is where the person looks, the screen stands at the far edge.
  b.soft(1.55, 0.06, 0.74, 0, 0.7, 0, C.wood, 0, 0.03);
  for (const x of [-0.68, 0.68]) b.box(0.06, 0.7, 0.6, x, 0, 0, C.white);
  b.soft(0.36, 0.5, 0.5, 0.45, 0.16, 0, '#dde5ee');
  b.box(0.22, 0.02, 0.16, 0, 0.76, -0.2, C.steel).box(0.05, 0.16, 0.04, 0, 0.77, -0.24, C.steel);
  b.soft(0.82, 0.5, 0.05, 0, 0.9, -0.24, C.dark, 0, 0.02);
  b.soft(0.5, 0.025, 0.17, 0, 0.76, 0.1, '#f2f4f7', 0, 0.01);
  const h = [...d.agent.id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) & 0xffff, 7);
  if (h % 3 === 0) plantSmall(b, -0.6);
  else if (h % 3 === 1) b.cyl(0.05, 0.1, 0.52, 0.76, 0.1, [C.bole, C.cobalt, C.saffron][h % 5 % 3]);
  else b.box(0.24, 0.05, 0.32, -0.56, 0.76, 0.05, C.cobalt).box(0.22, 0.05, 0.3, -0.55, 0.81, 0.04, C.saffron);
  // chair
  b.at(d.seat.x, d.seat.z, d.rot);
  const c = d.agent.enabled ? C.ink : '#b9c3d2';
  b.cyl(0.24, 0.04, 0, 0.03, 0, C.dark).cyl(0.035, 0.36, 0, 0.05, 0, C.steel);
  b.soft(0.5, 0.08, 0.48, 0, 0.38, 0.02, c).soft(0.46, 0.5, 0.07, 0, 0.5, 0.27, c);
}
function plantSmall(b, x) { b.cyl(0.07, 0.11, x, 0.76, 0.05, C.white, 0.09).blob(0.14, x, 0.97, 0.05, C.leaf); }

/** Courtyard seats: three round tables with stools. */
export function teaSeats(plan) {
  const t = plan.inner * 0.56;
  return [[-t, t], [t, t], [t, -t]].flatMap(([x, z]) => [0, 1, 2, 3].map((i) => {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    return { x: x + Math.cos(a) * 1.05, z: z + Math.sin(a) * 1.05, rot: Math.atan2(Math.cos(a), Math.sin(a)), table: { x, z } };
  }));
}

function tree(b, x, z, s, colors = [C.leaf, C.leafLight]) {
  b.at(x, z, x + z).cyl(0.16 * s, 1.5 * s, 0, 0, 0, C.woodDark, 0.1 * s);
  [[0, 2.2, 0, 1.0], [0.65, 1.85, 0.2, 0.7], [-0.6, 1.95, -0.25, 0.74], [0.1, 1.8, 0.7, 0.62], [-0.1, 2.85, 0.05, 0.62]]
    .forEach(([dx, y, dz, r], i) => b.blob(r * s, dx * s, y * s, dz * s, colors[i % colors.length], 0.9));
}
function cypress(b, x, z, s) { b.at(x, z).cyl(0.1 * s, 0.5 * s, 0, 0, 0, C.woodDark); b.add(unit.ball, C.cypress, 0, 2.1 * s, 0, 0.55 * s, 1.9 * s, 0.55 * s); }
function tulips(b, x, z, w, rot = 0) {
  b.at(x, z, rot).soft(w, 0.16, 0.62, 0, 0.02, 0, '#9a6b47');
  for (let i = 0; i < w * 4; i++) {
    const px = -w / 2 + 0.15 + i * 0.25; const pz = i % 2 ? 0.14 : -0.14;
    if (px > w / 2 - 0.1) break;
    b.box(0.03, 0.3, 0.03, px, 0.15, pz, C.leaf).add(unit.blob, [C.bole, C.saffron, C.white, C.bole][i % 4], px, 0.5, pz, 0.085, 0.13, 0.085);
  }
}

export function buildCampus(plan) {
  const W = plan.width; const H = W / 2; const I = plan.inner;
  const solid = new T.MeshLambertMaterial({ vertexColors: true });
  const group = new T.Group();
  const spots = []; // where lamps shine after dark

  // Plate: white porcelain with a painted rim.
  const R = H * 1.62;
  const plate = new T.Mesh(
    new T.LatheGeometry([[0.01, -1.6], [R * 0.62, -1.6], [R * 0.7, -1.15], [R + 5.2, 0.55]].map(([x, y]) => new T.Vector2(x, y)), 96),
    new T.MeshLambertMaterial({ color: '#e8eef3', side: T.DoubleSide }));
  const rim = new T.Mesh(
    new T.LatheGeometry([[R, 0.02], [R + 0.3, -0.1], [R + 4.6, 0.62], [R + 5.2, 0.55]].map(([x, y]) => new T.Vector2(x, y)), 96),
    new T.MeshLambertMaterial({ map: rimTexture(), side: T.DoubleSide }));
  rim.receiveShadow = true;
  group.add(plate, rim);

  const ground = new Batch();
  const disc = (r, y, color) => ground.at(0, 0).add(new T.CircleGeometry(r, 72), color, 0, y, 0, 1, 1, 1, -Math.PI / 2);
  disc(R + 0.1, 0, C.grass);
  ground.box(W + 2.4, 0.05, W + 2.4, 0, 0, 0, C.stone);
  ground.box(3, 0.04, R - H, 0, 0.01, H + (R - H) / 2, C.stone); // path to the door
  for (let i = 0; i < 5; i++) ground.box(2.6, 0.02, 0.08, 0, 0.05, H + 2.2 + i * 1.6, '#cfc6b4');
  ground.box(I * 2, 0.05, I * 2, 0, 0.03, 0, '#efe8da');
  const g = I - 1.7; // garden inside the walking ring
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) ground.soft(g - 0.75, 0.06, g - 0.75, x * (g + 0.75) / 2, 0.06, z * (g + 0.75) / 2, (x * z > 0) ? C.grass : '#98c985', 0, 0.02);
  for (const r of plan.rooms) {
    const w = r.rect.x1 - r.rect.x0; const d = r.rect.z1 - r.rect.z0;
    ground.box(w, 0.06, d, r.center.x, 0.03, r.center.z, '#dcb98c');
    const along = r.side === 'n' || r.side === 's';
    for (let i = 1; i * 0.8 < (along ? d : w); i++) {
      if (along) ground.box(w, 0.005, 0.025, r.center.x, 0.09, r.rect.z0 + i * 0.8, '#cda677');
      else ground.box(0.025, 0.005, d, r.rect.x0 + i * 0.8, 0.09, r.center.z, '#cda677');
    }
    const look = ROOMS[r.id] ?? plain;
    if (r.desks.length) ground.soft(w - 1.1, 0.03, d - 1.1, r.center.x, 0.09, r.center.z, look.rug, 0, 0.01).soft(w - 1.5, 0.035, d - 1.5, r.center.x, 0.09, r.center.z, mix(look.rug, '#ffffff', 0.14), 0, 0.01);
  }
  group.add(ground.mesh(solid, { cast: false }));

  // Star pool in the middle.
  const poolMat = new T.MeshLambertMaterial({ map: tileTexture(0.55) });
  const pool = new T.Mesh(new T.ShapeGeometry(star(2.5)), poolMat);
  pool.rotation.x = -Math.PI / 2; pool.position.y = 0.12;
  const water = new T.Mesh(new T.ShapeGeometry(star(2.5)), new T.MeshLambertMaterial({ color: '#49c6cf', transparent: true, opacity: 0.55, emissive: '#0b5c63', emissiveIntensity: 0.35 }));
  water.rotation.x = -Math.PI / 2; water.position.y = 0.26;
  group.add(pool, water);

  const b = new Batch();
  const edge = star(2.85); edge.holes.push(star(2.45));
  b.at(0, 0).add(new T.ExtrudeGeometry(edge, { depth: 0.26, bevelEnabled: false }), C.white, 0, 0.08, 0, 1, 1, 1, -Math.PI / 2);
  b.cyl(0.3, 0.7, 0, 0.1, 0, C.white, 0.14).cyl(0.3, 0.1, 0, 0.78, 0, C.cobalt, 0.62).cyl(0.06, 0.4, 0, 0.85, 0, C.white).ball(0.1, 0, 1.28, 0, C.saffron);
  // Tea tables
  const seats = teaSeats(plan);
  for (const s of seats) b.at(s.x, s.z).cyl(0.22, 0.4, 0, 0.05, 0, C.woodDark, 0.25).cyl(0.26, 0.07, 0, 0.42, 0, C.bole);
  for (const s of seats.filter((_, i) => i % 4 === 0)) {
    b.at(s.table.x, s.table.z).cyl(0.3, 0.04, 0, 0.08, 0, C.woodDark).cyl(0.05, 0.62, 0, 0.1, 0, C.woodDark).cyl(0.62, 0.06, 0, 0.7, 0, C.saffron).cyl(0.54, 0.065, 0, 0.7, 0, '#fbf3dc');
    b.cyl(0.11, 0.16, 0, 0.76, 0, C.steel, 0.08).cyl(0.08, 0.12, 0, 0.92, 0, C.cobalt, 0.06); // two-storey teapot
    for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2 + Math.PI / 4; b.cyl(0.05, 0.02, Math.cos(a) * 0.38, 0.765, Math.sin(a) * 0.38, C.white).cyl(0.028, 0.09, Math.cos(a) * 0.38, 0.78, Math.sin(a) * 0.38, C.bole, 0.035); }
  }
  const t = I * 0.56;
  tree(b, -t, -t, 1.45);
  b.at(-t, -t).cyl(1.1, 0.34, 0, 0.06, 0, C.wood, 1.1).cyl(0.9, 0.36, 0, 0.06, 0, C.grassDark, 0.9); // bench around the plane tree
  for (const [x, z, r] of [[0, -g + 0.6, 0], [0, g - 0.6, 0], [-g + 0.6, 0, Math.PI / 2], [g - 0.6, 0, Math.PI / 2]]) tulips(b, x, z, 1.4, r);

  for (const r of plan.rooms) {
    for (const d of r.desks) desk(b, d);
    const rot = OUTWARD[r.side];
    if (r.desks.length) {
      (ROOMS[r.id] ?? plain).nook(b.at(r.nook.x, r.nook.z, rot)); // back to the outer wall
    }
    if (r.id === 'lobi') lobby(b, r);
    if (r.id === 'mutfak') kitchen(b, r, rot, W);
  }

  // Inner walls between rooms are low, so you can look in from any side.
  for (const side of ['n', 's', 'e', 'w']) {
    const list = plan.rooms.filter((r) => r.side === side);
    for (const r of list.slice(1)) {
      const p = place(side, r.u0, DEPTH / 2, W);
      const along = side === 'n' || side === 's';
      b.at(p.x, p.z).box(along ? 0.14 : DEPTH, LOW, along ? DEPTH : 0.14, 0, 0.05, 0, C.wallIn).box(along ? 0.2 : DEPTH, 0.06, along ? DEPTH : 0.2, 0, LOW + 0.05, 0, C.cobalt);
    }
  }
  // Corner rooms: the part of their long wall that faces the neighbour strip.
  for (const sz of [-1, 1]) for (const sx of [-1, 1]) b.at(sx * (I + DEPTH / 2), sz * I).box(DEPTH, LOW, 0.14, 0, 0.05, 0, C.wallIn).box(DEPTH, 0.06, 0.2, 0, LOW + 0.05, 0, C.cobalt);

  // Glass around the courtyard with an opening at every door.
  const glass = new Batch();
  for (const side of ['n', 's', 'e', 'w']) {
    const along = side === 'n' || side === 's';
    const fixed = (side === 'n' || side === 'w' ? -1 : 1) * I;
    const doors = plan.rooms.filter((r) => r.side === side).map((r) => (along ? r.door.x : r.door.z)).sort((p, q) => p - q);
    const cuts = [-I, ...doors.flatMap((d) => [d - 0.6, d + 0.6]), I];
    for (let i = 0; i < cuts.length; i += 2) {
      const a = cuts[i]; const len = cuts[i + 1] - a;
      if (len < 0.05) continue;
      const mid = a + len / 2;
      const put = (batch, w, h, d, y, color, off = 0) => batch.at(along ? mid + off : fixed, along ? fixed : mid + off).box(along ? w : d, h, along ? d : w, 0, y, 0, color);
      put(glass, len, 1.75, 0.04, 0.2, '#bfe3ec');
      put(b, len, 0.14, 0.12, 0.06, C.ink); put(b, len, 0.08, 0.1, 1.95, C.ink);
      const n = Math.max(1, Math.round(len / 1.5));
      for (let k = 0; k <= n; k++) put(b, 0.07, 1.9, 0.08, 0.1, C.ink, -len / 2 + (k * len) / n);
    }
  }
  const pane = new T.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.2, depthWrite: false });
  group.add(glass.mesh(pane, { cast: false, receive: false }));

  // Garden
  for (const [x, z, s] of [[-H - 4, -H + 3, 1.5], [-H - 5.5, 4, 1.25], [H + 4.5, -6, 1.4], [H + 5, 7, 1.2], [-9, -H - 4.5, 1.45], [5, -H - 5.5, 1.3], [12, -H - 3.6, 1.1], [-12, H + 4, 1.2], [13, H + 3.6, 1.3]]) tree(b, x, z, s, x > 0 ? [C.leafLight, '#9ac86f'] : undefined);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) cypress(b, s * 2.7, H + 3 + i * 2.9, 1 - i * 0.08);
  for (const [x, z] of [[-H - 3.4, -5], [H + 3.2, 0.5], [-2, -H - 3.4]]) cypress(b, x, z, 1.15);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) tulips(b, s * (4.4 + i * 3.6), H + 1.75, 3);
  for (let i = -2; i <= 2; i++) { tulips(b, H + 1.75, i * 5, 3, Math.PI / 2); tulips(b, -H - 1.75, i * 5, 3, Math.PI / 2); }
  const post = (x, z) => { b.at(x, z).cyl(0.06, 1.9, 0, 0, 0, C.ink).ball(0.2, 0, 2.02, 0, '#fff3cf'); spots.push({ x, z, r: 2.6 }); };
  for (const s of [-1, 1]) { post(s * 1.9, H + 1.8); post(s * 1.9, H + 7.4); post(s * (H + 1.9), H + 1.9); post(s * (H + 1.9), -H - 1.9); }
  bench(b, 6, H + 4.4, Math.PI); bench(b, -6.2, H + 4.8, Math.PI); bench(b, H + 3.8, 3, Math.PI / 2);

  group.add(b.mesh(solid));
  const walls = outerWalls(plan, solid, pane, spots);
  group.add(...walls.map((w) => w.group));
  for (const r of plan.rooms) spots.push({ x: r.center.x, z: r.center.z, r: 3.4, room: r.id });
  return { group, walls, water, seats, spots, radius: R, post: { x: 1.7, z: H + 1.25 } };
}

function mix(a, c, k) { return '#' + new T.Color(a).lerp(new T.Color(c), k).getHexString(); }
function bench(b, x, z, rot) { b.at(x, z, rot).soft(1.7, 0.08, 0.5, 0, 0.42, 0, C.wood).soft(1.7, 0.4, 0.07, 0, 0.55, 0.24, C.wood); for (const s of [-0.7, 0.7]) b.box(0.08, 0.42, 0.44, s, 0, 0, C.ink); }

function lobby(b, r) {
  const { x, z } = r.center;
  b.at(x, z).soft(2.6, 0.95, 0.6, 0, 0.09, -1.5, C.cobalt).soft(2.8, 0.07, 0.78, 0, 1.02, -1.5, C.white).box(2.6, 0.1, 0.02, 0, 0.5, -1.19, C.saffron);
  for (const s of [-1, 1]) {
    b.at(x + s * 2.2, z + 0.6, s * -Math.PI / 2).soft(1.7, 0.34, 0.7, 0, 0.12, 0, C.turquoise, 0, 0.1).soft(1.7, 0.5, 0.2, 0, 0.35, -0.3, C.turquoise, 0, 0.08);
    b.at(x + s * 2.3, z + 2.5); plant(b);
  }
}
function kitchen(b, r, rot, W) {
  const p = place(r.side, r.u0 + r.len / 2, 0.55, W);
  const w = r.len - 0.6;
  b.at(p.x, p.z, rot).soft(w, 0.85, 0.62, 0, 0.09, 0, C.white).soft(w + 0.05, 0.06, 0.68, 0, 0.94, 0, C.woodDark, 0, 0.02);
  b.soft(0.8, 1.75, 0.66, w / 2 - 0.4, 0.09, 0, C.bole, 0, 0.1).box(0.04, 0.5, 0.04, w / 2 - 0.7, 0.9, 0.35, C.white);
  b.cyl(0.17, 0.34, -0.9, 1.0, 0, C.saffron, 0.21).cyl(0.2, 0.05, -0.9, 1.34, 0, C.saffron, 0.1).cyl(0.1, 0.16, -0.9, 1.39, 0, C.white, 0.08); // samovar
  for (let i = 0; i < 4; i++) b.cyl(0.05, 0.1, -0.35 + i * 0.16, 1.0, 0.1, [C.cobalt, C.white, C.turquoise, C.bole][i]);
  const t = place(r.side, r.u0 + r.len / 2, 3.6, W);
  b.at(t.x, t.z).cyl(0.05, 0.75, 0, 0.1, 0, C.woodDark).cyl(0.75, 0.06, 0, 0.82, 0, C.wood);
  for (let i = 0; i < 3; i++) b.cyl(0.2, 0.5, Math.cos(i * 2.1) * 1.15, 0.09, Math.sin(i * 2.1) * 1.15, C.turquoise);
}

/** Four outer walls. The ones between you and the rooms sink, see office.js. */
function outerWalls(plan, solid, pane, spots) {
  const W = plan.width; const H = W / 2;
  return ['n', 's', 'e', 'w'].map((side) => {
    const b = new Batch(); const glass = new Batch();
    const rooms = plan.rooms.filter((r) => r.side === side);
    const windows = [];
    let gap = null;
    // Built in local space: x along the wall, +z into the building.
    const flipX = side === 's' || side === 'w' ? -1 : 1;
    const x0 = (r) => (side === 'n' || side === 's' ? -H + r.u0 : -H + DEPTH + r.u0);
    const extra = new Batch();
    for (const r of rooms) {
      const mid = (x0(r) + r.len / 2) * flipX;
      if (r.id === 'lobi') { gap = [mid - 1.3, mid + 1.3]; continue; }
      const thing = (ROOMS[r.id] ?? plain).wall;
      const wide = thing ? 1.9 : 0;
      if (thing && r.desks.length) { extra.at(mid, 0.13); thing(extra); }
      for (const s of [-1, 1]) {
        const from = wide + 0.35; const to = r.len / 2 - 0.4;
        if (to - from > 0.9) windows.push([mid + s * ((from + to) / 2), Math.min(to - from, 1.9)]);
      }
      if (!thing && r.len > 3) windows.push([mid, Math.min(r.len - 1.4, 3)]);
    }
    const full = (a, c, y, h, color, d = 0.22) => { if (c - a > 0.01) b.box(c - a, h, d, (a + c) / 2, y, 0, color); };
    const opens = [...windows.map(([x, w]) => [x - w / 2, x + w / 2, 0.85, 2.05]), ...(gap ? [[gap[0], gap[1], 0, 2.2]] : [])].sort((p, q) => p[0] - q[0]);
    let x = -H;
    for (const [a, c, low, high] of opens) {
      full(x, a, 0, WALL, C.wall); full(a, c, 0, low, C.wall); full(a, c, high, WALL - high, C.wall);
      if (low) {
        glass.box(c - a, high - low, 0.05, (a + c) / 2, low, 0, '#a9d8ea');
        full(a, c, low - 0.04, 0.06, C.cobalt, 0.34); b.box(0.06, high - low, 0.1, (a + c) / 2, low, 0, C.white);
      }
      x = c;
    }
    full(x, H, 0, WALL, C.wall);
    b.box(W + 0.3, 0.12, 0.34, 0, WALL, 0, C.cobalt);
    // İznik band along the foot of the façade
    for (let k = 0; k * 0.9 < W - 0.6; k++) {
      const px = -H + 0.7 + k * 0.9;
      if (gap && px > gap[0] - 0.4 && px < gap[1] + 0.4) continue;
      b.box(0.8, 0.4, 0.12, px, 0.16, -0.16, k % 2 ? C.cobalt : C.turquoise).add(unit.box, C.white, px, 0.36, -0.225, 0.2, 0.2, 0.02, 0, 0, Math.PI / 4);
    }
    if (gap) { // porch
      b.box(3.6, 0.14, 1.9, (gap[0] + gap[1]) / 2, 2.32, -0.95, C.cobalt);
      for (const s of [-1.6, 1.6]) b.cyl(0.08, 2.3, (gap[0] + gap[1]) / 2 + s, 0, -1.75, C.white);
    }
    const group = new T.Group();
    const parts = new T.Group(); // boards hang on the wall and vanish with it
    parts.add(extra.mesh(solid));
    group.add(b.mesh(solid), glass.mesh(pane, { cast: false, receive: false }), parts);
    const p = { n: [0, -H], s: [0, H], e: [H, 0], w: [-H, 0] }[side];
    group.position.set(p[0], 0, p[1]);
    group.rotation.y = OUTWARD[side];
    const normal = new T.Vector3(p[0], 0, p[1]).normalize();
    return { side, group, parts, normal, height: 1 };
  });
}
