// The campus: an architect's model of the company, served on an İznik plate.
// Plaster, marble, walnut and brass carry the building. Cobalt is kept for the tiles.
// Everything that never moves is merged into a few meshes (phones hate draw calls).
import * as T from './vendor/three.js';
import { DEPTH, OUTWARD, place } from './plan.js';

export const C = {
  wall: '#f5f1e8', wallIn: '#ebe6db', cobalt: '#234a94', ink: '#1b2945', turquoise: '#2b8587', bole: '#ab432f',
  saffron: '#d6a24a', brass: '#c79a4e', wood: '#b99471', woodDark: '#735643', grass: '#9fb584', grassDark: '#86a06e',
  hedge: '#5b7d55', stone: '#e6dfd1', white: '#fbf9f4', steel: '#9ba4b3', dark: '#2b3347', leaf: '#5d8260', leafLight: '#86a56f', cypress: '#41695a',
};
export const WALL = 2.5;
const LOW = 1.05;

const unit = {
  box: new T.BoxGeometry(1, 1, 1),
  cyl: new T.CylinderGeometry(1, 1, 1, 14),
  cone: new T.ConeGeometry(1, 1, 9),
  ball: new T.IcosahedronGeometry(1, 2),
  blob: new T.IcosahedronGeometry(1, 1),
  leaf: new T.CircleGeometry(0.6, 5),
};

/** Small repeatable random numbers, so the garden looks the same every day. */
function seeded(seed) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let v = Math.imul(s ^ (s >>> 15), 1 | s);
    v = (v + Math.imul(v ^ (v >>> 7), 61 | v)) ^ v;
    return ((v ^ (v >>> 14)) >>> 0) / 4294967296;
  };
}

/** Collects coloured shapes and bakes them into one mesh. */
export class Batch {
  constructor() {
    this.pos = []; this.nor = []; this.col = []; this.idx = [];
    this.base = new T.Matrix4();
    this.ground = 0.78; // how dark a shape gets where it meets the floor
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
      const s = this.ground + (1 - this.ground) * Math.min(1, Math.max(0, p.y / 0.9));
      p.fromBufferAttribute(g.attributes.normal, i).transformDirection(normal);
      this.nor.push(p.x, p.y, p.z);
      this.col.push(c.r * s, c.g * s, c.b * s);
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

  /** A crown of small leaves around a dark core. Leaves face outwards, so the light rolls over them. */
  leaves(x, y, z, rx, ry, n, size, colors) {
    const rnd = seeded(Math.round((x + 40) * 31 + (z + 40) * 17 + y * 7 + this.pos.length));
    this.add(unit.ball, mix(colors[0], '#22382f', 0.35), x, y, z, rx * 0.86, ry * 0.86, rx * 0.86);
    const front = new T.Vector3(0, 0, 1);
    const dir = new T.Vector3();
    const q = new T.Quaternion();
    const e = new T.Euler();
    for (let i = 0; i < n; i++) {
      const h = 1 - (2 * (i + 0.5)) / n;
      const a = i * 2.39996; // golden angle: an even spread
      const s = Math.sqrt(1 - h * h);
      const out = 0.86 + rnd() * 0.2;
      dir.set(Math.cos(a) * s, h, Math.sin(a) * s);
      e.setFromQuaternion(q.setFromUnitVectors(front, dir));
      const k = size * (0.75 + rnd() * 0.6);
      const color = mix(mix(colors[0], colors[1], rnd()), '#22382f', Math.max(0, -h) * 0.45);
      this.add(unit.leaf, color, x + dir.x * rx * out, y + h * ry * out, z + dir.z * rx * out, k, k, 1, e.x + (rnd() - 0.5) * 0.7, e.y + (rnd() - 0.5) * 0.7, rnd() * 3);
    }
    return this;
  }

  /** uv(x, y, z) gives the texture place of a vertex, for floors and tile bands. */
  mesh(material, { cast = true, receive = true, uv = null } = {}) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('normal', new T.BufferAttribute(new Float32Array(this.nor), 3));
    g.setAttribute('color', new T.BufferAttribute(new Float32Array(this.col), 3));
    if (uv) {
      const at = [];
      for (let i = 0; i < this.pos.length; i += 3) at.push(...uv(this.pos[i], this.pos[i + 1], this.pos[i + 2]));
      g.setAttribute('uv', new T.BufferAttribute(new Float32Array(at), 2));
    }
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

/** Plate rim: a fine cobalt scroll on white porcelain, closed by a gold line. */
function rimTexture() {
  return texture(512, 256, (g) => {
    g.fillStyle = '#fbfaf6'; g.fillRect(0, 0, 512, 256);
    g.fillStyle = C.cobalt; g.fillRect(0, 0, 512, 34); g.fillRect(0, 226, 512, 30);
    g.fillStyle = C.brass; g.fillRect(0, 40, 512, 5); g.fillRect(0, 215, 512, 5);
    g.fillStyle = '#fbfaf6';
    for (let x = 16; x < 512; x += 32) { g.beginPath(); g.arc(x, 17, 6, 0, 7); g.fill(); }
    g.lineCap = 'round'; g.strokeStyle = C.cobalt; g.lineWidth = 4.5;
    g.beginPath(); // one wave per repeat, so the ends meet
    for (let x = 0; x <= 512; x += 8) g.lineTo(x, 130 + Math.sin((x / 512) * Math.PI * 2) * 40);
    g.stroke();
    const leaf = (x, y, a, size) => {
      g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = C.cobalt;
      g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(size * 0.5, -size * 0.42, size, 0); g.quadraticCurveTo(size * 0.5, size * 0.16, 0, 0);
      g.fill(); g.restore();
    };
    const flower = (x, y, k) => {
      g.fillStyle = C.cobalt;
      for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; g.beginPath(); g.arc(x + Math.cos(a) * 18 * k, y + Math.sin(a) * 18 * k, 10 * k, 0, 7); g.fill(); }
      g.fillStyle = '#fbfaf6'; g.beginPath(); g.arc(x, y, 13 * k, 0, 7); g.fill();
      g.fillStyle = C.turquoise; g.beginPath(); g.arc(x, y, 8 * k, 0, 7); g.fill();
    };
    flower(128, 112, 1.25); flower(384, 148, 1.25); flower(256, 82, 0.75); flower(0, 180, 0.75); flower(512, 180, 0.75);
    for (const [x, y, a, s] of [[40, 152, -0.7, 50], [196, 158, 2.5, 46], [296, 108, 0.7, 50], [452, 104, -2.5, 46], [210, 180, 0.2, 56], [466, 76, 3.0, 56], [76, 70, 0.3, 44], [330, 194, -0.3, 44]]) leaf(x, y, a, s);
  }, 20);
}

/** The tile band along the foot of the facade: one tulip under a pointed arch per tile. */
function friezeTexture() {
  return texture(128, 128, (g) => {
    g.fillStyle = C.cobalt; g.fillRect(0, 0, 128, 128);
    g.fillStyle = '#f7f4ec'; g.beginPath(); g.moveTo(12, 116); g.lineTo(12, 62); g.quadraticCurveTo(16, 26, 64, 12); g.quadraticCurveTo(112, 26, 116, 62); g.lineTo(116, 116); g.fill();
    g.strokeStyle = C.turquoise; g.lineWidth = 6; g.lineCap = 'round';
    g.beginPath(); g.moveTo(64, 112); g.lineTo(64, 70); g.moveTo(64, 108); g.quadraticCurveTo(34, 102, 28, 72); g.moveTo(64, 108); g.quadraticCurveTo(94, 102, 100, 72); g.stroke();
    g.fillStyle = C.bole; g.beginPath(); g.moveTo(64, 80); g.bezierCurveTo(38, 76, 44, 48, 50, 34); g.lineTo(64, 52); g.lineTo(78, 34); g.bezierCurveTo(84, 48, 90, 76, 64, 80); g.fill();
    g.fillStyle = C.brass; g.fillRect(0, 0, 128, 6); g.fillRect(0, 122, 128, 6);
  });
}

/** Chevron boards, pale so that the batch colour decides the wood. */
function boardTexture() {
  const rnd = seeded(7);
  return tiled(texture(256, 256, (g) => {
    for (let c = 0; c < 4; c++) {
      const rise = c % 2 ? 44 : -44;
      const x = c * 64;
      const tones = Array.from({ length: 8 }, () => 226 + Math.floor(rnd() * 29));
      g.save(); g.beginPath(); g.rect(x, 0, 64, 256); g.clip();
      g.strokeStyle = 'rgba(90,60,35,.35)'; g.lineWidth = 1.5;
      for (let k = -3; k < 11; k++) {
        const v = tones[(k + 8) % 8];
        const y = k * 32;
        g.fillStyle = `rgb(${v},${v - 3},${v - 8})`;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + 64, y + rise); g.lineTo(x + 64, y + rise + 32); g.lineTo(x, y + 32); g.closePath();
        g.fill(); g.stroke();
      }
      g.restore();
    }
  }));
}

/** Cut stone in a running bond. */
function stoneTexture() {
  const rnd = seeded(3);
  return tiled(texture(256, 256, (g) => {
    for (let y = 0; y < 4; y++) {
      for (let x = -1; x < 2; x++) {
        const v = 236 + ((((x + 2) % 2) * 5 + y * 7) % 15);
        const left = x * 128 + (y % 2) * 64;
        g.fillStyle = `rgb(${v},${v - 1},${v - 4})`; g.fillRect(left, y * 64, 128, 64);
        g.strokeStyle = 'rgba(120,105,80,.28)'; g.lineWidth = 2; g.strokeRect(left, y * 64, 128, 64);
      }
    }
    for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(120,105,80,${rnd() * 0.08})`; g.fillRect(rnd() * 254, rnd() * 254, 2, 2); }
  }));
}

/** Short grass with a little movement in it. */
function lawnTexture() {
  const rnd = seeded(11);
  return tiled(texture(256, 256, (g) => {
    g.fillStyle = '#f2f2ee'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 5200; i++) { g.fillStyle = rnd() < 0.5 ? `rgba(60,90,50,${rnd() * 0.22})` : `rgba(255,255,225,${rnd() * 0.35})`; g.fillRect(rnd() * 254, rnd() * 252, 1.4, 4); }
  }));
}

/** Woven rug, drawn in greys and tinted per department. */
function rugTexture() {
  return texture(256, 256, (g) => {
    g.fillStyle = '#f4f2ec'; g.fillRect(0, 0, 256, 256);
    g.fillStyle = '#dedbd4'; g.fillRect(8, 8, 240, 240);
    g.strokeStyle = '#fbfaf6'; g.lineWidth = 3; g.strokeRect(17, 17, 222, 222);
    g.fillStyle = '#efede7'; g.fillRect(28, 28, 200, 200);
    g.beginPath(); g.rect(28, 28, 200, 200); g.clip();
    g.strokeStyle = '#ffffff'; g.lineWidth = 2.5;
    for (let i = -8; i < 16; i++) for (const s of [1, -1]) { g.beginPath(); g.moveTo(28 + i * 25, 28); g.lineTo(28 + i * 25 + s * 200, 228); g.stroke(); }
  });
}

/** Soft dark spot, the shade under things. With edge it is the shade along the walls of a room. */
function shadeTexture(edge) {
  return texture(128, 128, (g) => {
    if (!edge) {
      const f = g.createRadialGradient(64, 64, 8, 64, 64, 64);
      f.addColorStop(0, 'rgba(38,28,22,1)'); f.addColorStop(0.5, 'rgba(38,28,22,.5)'); f.addColorStop(1, 'rgba(38,28,22,0)');
      g.fillStyle = f; g.fillRect(0, 0, 128, 128);
      return;
    }
    for (const [x0, y0, x1, y1] of [[0, 0, 22, 0], [128, 0, 106, 0], [0, 0, 0, 22], [0, 128, 0, 106]]) {
      const f = g.createLinearGradient(x0, y0, x1, y1);
      f.addColorStop(0, 'rgba(38,28,22,.75)'); f.addColorStop(1, 'rgba(38,28,22,0)');
      g.fillStyle = f; g.fillRect(0, 0, 128, 128);
    }
  });
}

function tiled(t) { t.wrapT = T.RepeatWrapping; return t; }

/** Pool floor and lobby floor: star and cross tiles. */
export function tileTexture(repeat) {
  const t = texture(128, 128, (g) => {
    g.fillStyle = C.turquoise; g.fillRect(0, 0, 128, 128);
    const one = (x, y, r, color) => {
      g.fillStyle = color; g.beginPath();
      for (let i = 0; i < 16; i++) { const a = (i * Math.PI) / 8; const d = i % 2 ? r * 0.765 : r; g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); }
      g.fill();
    };
    one(64, 64, 60, '#e9f5f3'); one(64, 64, 50, C.cobalt); one(64, 64, 20, '#e9f5f3');
  }, repeat);
  t.wrapT = T.RepeatWrapping;
  t.repeat.y = repeat;
  t.offset.set(0.5, 0.5); // one star right in the middle
  return t;
}

/** What makes each department recognisable: rug colour, and a thing in the free corner. */
const ROOMS = {
  cekirdek: { rug: '#7f97c2', wall: emblemWall, nook: trophies },
  komuta: { rug: '#a3b4cd', wall: calendar, nook: cabinet },
  yarisma: { rug: '#93b9b6', wall: whiteboard, nook: trophies },
  girisim: { rug: '#a0a9bf', wall: screens, nook: rack },
  kariyer: { rug: '#dcab9a', wall: photos, nook: camera },
  bilgi: { rug: '#a3bcae', wall: shelves, nook: globe },
  topluluk: { rug: '#e2c99b', wall: bunting, nook: speaker },
  kalite: { rug: '#b8bfcc', wall: checklist, nook: cabinet },
  akademi: { rug: '#a8c2b9', wall: blackboard, nook: globe },
  dil: { rug: '#dcbea6', wall: photos, nook: plant },
  'ic-dunya': { rug: '#c2cdb7', wall: null, nook: lamp },
};
const plain = { rug: '#8a96b8', wall: whiteboard, nook: plant };
/** Colour of a department, also used by its name tag. */
export const tone = (id) => (ROOMS[id] ?? plain).rug;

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
  b.soft(1.6, 0.05, 0.76, 0, 0.71, 0, C.wood, 0, 0.02);
  for (const x of [-0.72, 0.72]) for (const z of [-0.3, 0.3]) b.box(0.045, 0.71, 0.045, x, 0, z, C.dark);
  b.box(1.4, 0.3, 0.025, 0, 0.38, -0.3, C.white); // modesty panel
  b.soft(0.36, 0.5, 0.5, 0.48, 0.12, 0.02, C.white);
  for (const y of [0.28, 0.45]) b.box(0.14, 0.02, 0.02, 0.48, y, 0.275, C.brass);
  b.box(0.22, 0.02, 0.16, 0, 0.76, -0.2, C.steel).box(0.05, 0.16, 0.04, 0, 0.77, -0.24, C.steel);
  b.soft(0.84, 0.5, 0.035, 0, 0.9, -0.235, C.dark, 0, 0.015);
  b.soft(0.5, 0.025, 0.17, 0, 0.76, 0.1, '#f2f4f7', 0, 0.01);
  const h = [...d.agent.id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) & 0xffff, 7);
  if (h % 3 === 0) plantSmall(b, -0.6);
  else if (h % 3 === 1) b.cyl(0.05, 0.1, 0.52, 0.76, 0.1, [C.bole, C.cobalt, C.white][h % 5 % 3]);
  else b.box(0.24, 0.05, 0.32, -0.56, 0.76, 0.05, C.cobalt).box(0.22, 0.05, 0.3, -0.55, 0.81, 0.04, C.saffron);
  if (h % 4 === 1) b.cyl(0.09, 0.02, -0.62, 0.76, -0.2, C.brass).cyl(0.012, 0.42, -0.62, 0.78, -0.2, C.brass).cone(0.12, 0.13, -0.56, 1.14, -0.16, C.brass); // lamp
  // chair
  b.at(d.seat.x, d.seat.z, d.rot);
  const c = d.agent.enabled ? '#3b4761' : '#c9cdd3';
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
  b.at(x, z, x + z).cyl(0.13 * s, 1.5 * s, 0, 0, 0, C.woodDark, 0.08 * s);
  for (const [dx, y, dz, r, n] of [[0, 2.3, 0, 0.95, 120], [0.6, 1.95, 0.25, 0.62, 60], [-0.55, 2.0, -0.2, 0.66, 60], [0.05, 1.9, 0.62, 0.55, 50]]) b.leaves(dx * s, y * s, dz * s, r * s, r * 0.86 * s, Math.round(n * 1.4), 0.2 * s, colors);
}
function cypress(b, x, z, s) { b.at(x, z).cyl(0.07 * s, 0.4 * s, 0, 0, 0, C.woodDark).leaves(0, 1.95 * s, 0, 0.42 * s, 1.75 * s, 110, 0.17 * s, [C.cypress, '#5c8a6c']); }
/** A bed of tulips inside a clipped edge. */
function tulips(b, x, z, w, rot = 0) {
  b.at(x, z, rot).soft(w, 0.2, 0.74, 0, 0.02, 0, C.hedge, 0, 0.06).box(w - 0.2, 0.02, 0.52, 0, 0.21, 0, C.leaf);
  const rnd = seeded(Math.round(x * 13 + z * 29));
  for (let i = 0; i < w * 9; i++) {
    const px = (rnd() - 0.5) * (w - 0.35); const pz = (rnd() - 0.5) * 0.42; const h = 0.3 + rnd() * 0.12;
    b.box(0.015, h - 0.18, 0.015, px, 0.2, pz, C.leafLight).add(unit.blob, [C.bole, C.bole, '#f3e7da', '#d88e7c'][Math.floor(rnd() * 4)], px, h + 0.05, pz, 0.05, 0.085, 0.05);
  }
}
/** Clipped box hedge with a ball at each end. */
function hedge(b, x, z, w, rot) {
  b.at(x, z, rot).soft(w, 0.34, 0.36, 0, 0.05, 0, C.hedge, 0, 0.08);
  for (const s of [-1, 1]) b.leaves((s * w) / 2, 0.48, 0, 0.3, 0.3, 40, 0.11, [C.hedge, C.leafLight]);
}
function pot(b, x, z) { b.at(x, z).cyl(0.24, 0.46, 0, 0.04, 0, C.white, 0.32).cyl(0.325, 0.04, 0, 0.48, 0, C.brass).cyl(0.035, 0.6, 0, 0.5, 0, C.woodDark).leaves(0, 1.3, 0, 0.4, 0.4, 70, 0.13, [C.leaf, C.leafLight]); }

/** A pointed arch of width w around x, resting on columns. */
const ARCH = { h: 1.95, spring: 1.12, apex: 1.74 };
function arch(b, x, w, { h, spring, apex } = ARCH, depth = 0.16) {
  const s = new T.Shape();
  const e = 0.09; // half a column
  s.moveTo(-w / 2, h); s.lineTo(-w / 2, spring); s.lineTo(-w / 2 + e, spring);
  s.quadraticCurveTo(-w / 2 + e, apex - 0.16, 0, apex);
  s.quadraticCurveTo(w / 2 - e, apex - 0.16, w / 2 - e, spring);
  s.lineTo(w / 2, spring); s.lineTo(w / 2, h); s.closePath();
  return b.add(new T.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 6 }), C.white, x, 0, -depth / 2);
}
function column(b, x, spring, r = 0.065) {
  return b.cyl(r * 1.7, 0.09, x, 0.06, 0, C.stone).cyl(r, spring - 0.2, x, 0.12, 0, C.white).cyl(r * 1.05, 0.1, x, spring - 0.1, 0, C.brass, r * 1.8);
}

/** The crown gate in front of the lobby: the one tall thing of the campus. */
const STAR = new T.ShapeGeometry(star(1));
function gate(b, x, z) {
  b.at(x, z);
  for (const s of [-1, 1]) {
    b.box(0.62, 3.3, 0.7, s * 1.55, 0.04, 0, C.white).box(0.72, 0.16, 0.8, s * 1.55, 0.04, 0, C.stone);
    b.box(0.34, 2.1, 0.03, s * 1.55, 0.7, 0.36, C.cobalt).box(0.24, 2.0, 0.03, s * 1.55, 0.75, 0.365, C.white);
    for (let i = 0; i < 4; i++) b.add(STAR, i % 2 ? C.turquoise : C.cobalt, s * 1.55, 1.02 + i * 0.48, 0.385, 0.13, 0.13, 1);
  }
  arch(b, 0, 2.5, { h: 3.34, spring: 1.75, apex: 2.75 }, 0.6);
  b.box(3.74, 0.46, 0.72, 0, 3.34, 0, C.cobalt).box(3.9, 0.1, 0.84, 0, 3.8, 0, C.white).box(3.78, 0.05, 0.76, 0, 3.31, 0, C.brass);
  for (let i = -3; i <= 3; i++) b.add(STAR, i ? C.white : C.brass, i * 0.5, 3.57, 0.37, i ? 0.13 : 0.2, i ? 0.13 : 0.2, 1);
}

export function buildCampus(plan) {
  const W = plan.width; const H = W / 2; const I = plan.inner;
  const solid = new T.MeshLambertMaterial({ vertexColors: true });
  const group = new T.Group();
  const spots = []; // where lamps shine after dark

  // Plate: white porcelain with a painted rim.
  const R = H * 1.6;
  const plate = new T.Mesh(
    new T.LatheGeometry([[0.01, -1.6], [R * 0.62, -1.6], [R * 0.7, -1.15], [R + 3.8, 0.45]].map(([x, y]) => new T.Vector2(x, y)), 96),
    new T.MeshLambertMaterial({ color: '#dfe5ec', side: T.DoubleSide }));
  const rim = new T.Mesh(
    new T.LatheGeometry([[R, 0.02], [R + 0.3, -0.1], [R + 3.4, 0.5], [R + 3.8, 0.45]].map(([x, y]) => new T.Vector2(x, y)), 96),
    new T.MeshLambertMaterial({ map: rimTexture(), side: T.DoubleSide }));
  rim.receiveShadow = true;
  group.add(plate, rim);

  const flat = () => Object.assign(new Batch(), { ground: 1 });
  const planar = (k) => ({ cast: false, uv: (x, _, z) => [x * k, z * k] });
  const tiles = (map) => new T.MeshLambertMaterial({ vertexColors: true, map });
  const lawn = flat();
  const paving = flat();
  const boards = flat();
  lawn.at(0, 0).add(new T.CircleGeometry(R + 0.1, 72), C.grass, 0, 0, 0, 1, 1, 1, -Math.PI / 2);
  paving.box(W + 2.6, 0.05, W + 2.6, 0, 0, 0, C.stone);
  paving.box(3.4, 0.045, R - H, 0, 0.005, H + (R - H) / 2, C.stone); // path to the gate
  paving.box(I * 2, 0.05, I * 2, 0, 0.03, 0, C.white);
  const g = I - 1.7; // garden inside the walking ring
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const cx = (x * (g + 0.85)) / 2; const cz = (z * (g + 0.85)) / 2; const side = g - 0.85;
    paving.soft(side + 0.16, 0.06, side + 0.16, cx, 0.055, cz, '#d3c9b6', 0, 0.02);
    lawn.soft(side, 0.07, side, cx, 0.06, cz, C.grassDark, 0, 0.02);
  }
  for (const s of teaSeats(plan).filter((_, i) => i % 4 === 0)) paving.at(s.table.x, s.table.z).add(new T.CircleGeometry(1.75, 48), C.white, 0, 0.14, 0, 1, 1, 1, -Math.PI / 2);
  for (const r of plan.rooms) boards.box(r.rect.x1 - r.rect.x0, 0.06, r.rect.z1 - r.rect.z0, r.center.x, 0.03, r.center.z, r.id === 'lobi' ? '#f3ede1' : '#d9bd9c');
  group.add(lawn.mesh(tiles(lawnTexture()), planar(0.22)), paving.mesh(tiles(stoneTexture()), planar(0.36)), boards.mesh(tiles(boardTexture()), planar(0.42)));

  /** Flat pictures on the floor: rugs and soft shade. */
  const layer = (map, list, y, extra = {}) => {
    const mesh = new T.InstancedMesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new T.MeshLambertMaterial({ map, ...extra }), list.length);
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    const m = new T.Matrix4();
    const v = new T.Vector3();
    list.forEach((s, i) => {
      mesh.setMatrixAt(i, m.makeRotationY(s.rot ?? 0).scale(v.set(s.w, 1, s.d)).setPosition(s.x, y, s.z));
      if (s.color) mesh.setColorAt(i, new T.Color(s.color));
    });
    group.add(mesh);
  };
  const spread = (r, less) => ({ x: r.center.x, z: r.center.z, w: r.rect.x1 - r.rect.x0 - less, d: r.rect.z1 - r.rect.z0 - less });
  const soft = { transparent: true, depthWrite: false };
  layer(rugTexture(), plan.rooms.filter((r) => r.desks.length).map((r) => ({ ...spread(r, 1.5), color: tone(r.id) })), 0.1);
  layer(shadeTexture(true), plan.rooms.map((r) => spread(r, 0)), 0.112, { ...soft, opacity: 0.42 });

  // Star pool in the middle.
  const poolMat = new T.MeshLambertMaterial({ map: tileTexture(0.55) });
  const pool = new T.Mesh(new T.ShapeGeometry(star(2.5)), poolMat);
  pool.rotation.x = -Math.PI / 2; pool.position.y = 0.12;
  const water = new T.Mesh(new T.ShapeGeometry(star(2.5)), new T.MeshLambertMaterial({ color: '#7cc8cc', transparent: true, opacity: 0.5, emissive: '#0b5c63', emissiveIntensity: 0.25 }));
  water.rotation.x = -Math.PI / 2; water.position.y = 0.26;
  group.add(pool, water);

  const b = new Batch();
  const edge = star(2.85); edge.holes.push(star(2.45));
  b.at(0, 0).add(new T.ExtrudeGeometry(edge, { depth: 0.26, bevelEnabled: false }), C.white, 0, 0.08, 0, 1, 1, 1, -Math.PI / 2);
  b.cyl(0.3, 0.7, 0, 0.1, 0, C.white, 0.14).cyl(0.3, 0.1, 0, 0.78, 0, C.white, 0.62).cyl(0.63, 0.04, 0, 0.87, 0, C.brass).cyl(0.06, 0.4, 0, 0.85, 0, C.white).ball(0.1, 0, 1.28, 0, C.saffron);
  // Tea tables
  const seats = teaSeats(plan);
  for (const s of seats) b.at(s.x, s.z).cyl(0.22, 0.4, 0, 0.05, 0, C.woodDark, 0.25).cyl(0.26, 0.07, 0, 0.42, 0, C.cobalt);
  for (const s of seats.filter((_, i) => i % 4 === 0)) {
    b.at(s.table.x, s.table.z).cyl(0.3, 0.04, 0, 0.08, 0, C.woodDark).cyl(0.05, 0.62, 0, 0.1, 0, C.woodDark).cyl(0.62, 0.05, 0, 0.7, 0, C.brass).cyl(0.58, 0.055, 0, 0.7, 0, C.white);
    b.cyl(0.11, 0.16, 0, 0.76, 0, C.steel, 0.08).cyl(0.08, 0.12, 0, 0.92, 0, C.cobalt, 0.06); // two-storey teapot
    for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2 + Math.PI / 4; b.cyl(0.05, 0.02, Math.cos(a) * 0.38, 0.765, Math.sin(a) * 0.38, C.white).cyl(0.028, 0.09, Math.cos(a) * 0.38, 0.78, Math.sin(a) * 0.38, C.bole, 0.035); }
  }
  const t = I * 0.56;
  tree(b, -t, -t, 1.45);
  b.at(-t, -t).cyl(1.1, 0.34, 0, 0.06, 0, C.wood, 1.1).cyl(0.9, 0.36, 0, 0.06, 0, C.grassDark, 0.9); // bench around the plane tree
  // Hedges only along the cross paths: people walk in from the ring side.
  const run = g - 3.5;
  if (run > 0.6) {
    for (const s of [-1, 1]) for (const e of [-1, 1]) {
      hedge(b, s * 1.12, e * (3.3 + run / 2), run, Math.PI / 2);
      hedge(b, e * (3.3 + run / 2), s * 1.12, run, 0);
    }
  }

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
      b.at(p.x, p.z).box(along ? 0.14 : DEPTH, LOW, along ? DEPTH : 0.14, 0, 0.05, 0, C.wallIn).box(along ? 0.18 : DEPTH, 0.045, along ? DEPTH : 0.18, 0, LOW + 0.05, 0, C.wood);
    }
  }
  // Corner rooms: the part of their long wall that faces the neighbour strip.
  for (const sz of [-1, 1]) for (const sx of [-1, 1]) b.at(sx * (I + DEPTH / 2), sz * I).box(DEPTH, LOW, 0.14, 0, 0.05, 0, C.wallIn).box(DEPTH, 0.045, 0.18, 0, LOW + 0.05, 0, C.wood);

  // An arcade around the courtyard: glass in every bay but the doors.
  const glass = new Batch();
  for (const side of ['n', 's', 'e', 'w']) {
    const along = side === 'n' || side === 's';
    const fixed = (side === 'n' || side === 'w' ? -1 : 1) * I;
    const doors = plan.rooms.filter((r) => r.side === side).map((r) => (along ? r.door.x : r.door.z)).sort((p, q) => p - q);
    const cuts = [-I, ...doors.flatMap((d) => [d - 0.7, d + 0.7]), I];
    for (const batch of [b, glass]) batch.at(along ? 0 : fixed, along ? fixed : 0, along ? 0 : -Math.PI / 2);
    const feet = new Set();
    for (let i = 0; i < cuts.length - 1; i++) {
      const door = i % 2 === 1;
      const len = cuts[i + 1] - cuts[i];
      if (len < 0.05) continue;
      const n = door ? 1 : Math.max(1, Math.round(len / 1.5));
      const w = len / n;
      for (let k = 0; k < n; k++) {
        const x = cuts[i] + (k + 0.5) * w;
        feet.add((x - w / 2).toFixed(2)).add((x + w / 2).toFixed(2));
        if (w > 0.6) arch(b, x, w);
        else b.box(w, ARCH.h - ARCH.spring, 0.16, x, ARCH.spring, 0, C.white);
        if (!door) glass.box(Math.max(0.05, w - 0.1), ARCH.apex - 0.1, 0.03, x, 0.08, 0, '#cfe6ea');
      }
    }
    for (const x of feet) column(b, Number(x), ARCH.spring);
    b.box(I * 2 + 0.2, 0.05, 0.22, 0, ARCH.h, 0, C.brass);
  }
  const pane = new T.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.16, depthWrite: false });
  group.add(glass.mesh(pane, { cast: false, receive: false }));

  // Garden
  for (const [x, z, s] of TREES(H)) tree(b, x, z, s, x > 0 ? ['#6f8f5c', '#9db57a'] : undefined);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) cypress(b, s * 2.75, H + 3.2 + i * 2.5, 0.95 - i * 0.08);
  for (const [x, z] of [[-H - 3.4, -5], [H + 3.2, 0.5], [-2, -H - 3.4]]) cypress(b, x, z, 1.15);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) tulips(b, s * (4.4 + i * 3.6), H + 1.75, 3);
  for (let i = -2; i <= 2; i++) { tulips(b, H + 1.75, i * 5, 3, Math.PI / 2); tulips(b, -H - 1.75, i * 5, 3, Math.PI / 2); }
  const post = (x, z) => { b.at(x, z).cyl(0.12, 0.12, 0, 0, 0, C.dark).cyl(0.035, 1.9, 0, 0, 0, C.dark).cyl(0.08, 0.04, 0, 1.84, 0, C.brass).ball(0.15, 0, 1.98, 0, '#fff0cc'); spots.push({ x, z, r: 2.6 }); };
  for (const s of [-1, 1]) { post(s * 1.9, H + 1.8); post(s * 1.9, H + 7.4); post(s * (H + 1.9), H + 1.9); post(s * (H + 1.9), -H - 1.9); }
  bench(b, 6, H + 4.4, Math.PI); bench(b, -6.2, H + 4.8, Math.PI); bench(b, H + 3.8, 3, Math.PI / 2);

  gate(b, 0, H + 0.62);
  for (const s of [-1, 1]) pot(b, s * 2.45, H + 0.95);
  group.add(b.mesh(solid));
  layer(shadeTexture(false), [
    ...plan.rooms.flatMap((r) => r.desks.flatMap((d) => [{ ...d.desk, rot: d.rot, w: 2.1, d: 1.35 }, { ...d.seat, w: 1.15, d: 1.15 }])),
    ...TREES(H).map(([x, z, s]) => ({ x, z, w: 3.4 * s, d: 3.4 * s })),
    ...seats.map((s) => ({ x: s.x, z: s.z, w: 0.95, d: 0.95 })),
    { x: -t, z: -t, w: 4.6, d: 4.6 }, { x: 0, z: H + 0.7, w: 5.2, d: 2.4 },
  ], 0.145, { ...soft, opacity: 0.5 });
  const walls = outerWalls(plan, solid, pane, spots);
  group.add(...walls.map((w) => w.group));
  for (const r of plan.rooms) spots.push({ x: r.center.x, z: r.center.z, r: 3.4, room: r.id });
  return { group, walls, water, seats, spots, radius: R, post: { x: 0, z: H + 3.6 } };
}

const TREES = (H) => [[-H - 4, -H + 3, 1.5], [-H - 5.5, 4, 1.25], [H + 4.5, -6, 1.4], [H + 5, 7, 1.2], [-9, -H - 4.5, 1.45], [5, -H - 5.5, 1.3], [12, -H - 3.6, 1.1], [-12, H + 4, 1.2], [13, H + 3.6, 1.3]];
function mix(a, c, k) { return '#' + new T.Color(a).lerp(new T.Color(c), k).getHexString(); }
function bench(b, x, z, rot) { b.at(x, z, rot).soft(1.7, 0.08, 0.5, 0, 0.42, 0, C.wood).soft(1.7, 0.4, 0.07, 0, 0.55, 0.24, C.wood); for (const s of [-0.7, 0.7]) b.box(0.08, 0.42, 0.44, s, 0, 0, C.ink); }

function lobby(b, r) {
  const { x, z } = r.center;
  b.at(x, z).soft(2.6, 0.95, 0.6, 0, 0.09, -1.5, C.wood).soft(2.8, 0.07, 0.78, 0, 1.02, -1.5, C.white).box(2.6, 0.04, 0.02, 0, 0.3, -1.19, C.brass);
  for (const s of [-1, 1]) {
    b.at(x + s * 2.2, z + 0.6, s * -Math.PI / 2).soft(1.7, 0.34, 0.7, 0, 0.12, 0, C.turquoise, 0, 0.1).soft(1.7, 0.5, 0.2, 0, 0.35, -0.3, C.turquoise, 0, 0.08);
    b.at(x + s * 2.3, z + 2.5); plant(b);
  }
}
function kitchen(b, r, rot, W) {
  const p = place(r.side, r.u0 + r.len / 2, 0.55, W);
  const w = r.len - 0.6;
  b.at(p.x, p.z, rot).soft(w, 0.85, 0.62, 0, 0.09, 0, C.white).soft(w + 0.05, 0.06, 0.68, 0, 0.94, 0, C.wood, 0, 0.02);
  b.soft(0.8, 1.75, 0.66, w / 2 - 0.4, 0.09, 0, '#d8dde2', 0, 0.1).box(0.04, 0.5, 0.04, w / 2 - 0.7, 0.9, 0.35, C.white);
  b.cyl(0.17, 0.34, -0.9, 1.0, 0, C.saffron, 0.21).cyl(0.2, 0.05, -0.9, 1.34, 0, C.saffron, 0.1).cyl(0.1, 0.16, -0.9, 1.39, 0, C.white, 0.08); // samovar
  for (let i = 0; i < 4; i++) b.cyl(0.05, 0.1, -0.35 + i * 0.16, 1.0, 0.1, [C.cobalt, C.white, C.turquoise, C.bole][i]);
  const t = place(r.side, r.u0 + r.len / 2, 3.6, W);
  b.at(t.x, t.z).cyl(0.05, 0.75, 0, 0.1, 0, C.woodDark).cyl(0.75, 0.06, 0, 0.82, 0, C.wood);
  for (let i = 0; i < 3; i++) b.cyl(0.2, 0.5, Math.cos(i * 2.1) * 1.15, 0.09, Math.sin(i * 2.1) * 1.15, C.turquoise);
}

/** Four outer walls. The ones between you and the rooms sink, see office.js. */
function outerWalls(plan, solid, pane, spots) {
  const W = plan.width; const H = W / 2;
  const TILE = 0.56;
  const tile = new T.MeshLambertMaterial({ vertexColors: true, map: friezeTexture() });
  return ['n', 's', 'e', 'w'].map((side) => {
    const b = new Batch(); const glass = new Batch(); const frieze = Object.assign(new Batch(), { ground: 1 });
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
    const opens = [...windows.map(([x, w]) => [x - w / 2, x + w / 2, 0.8, 2.1]), ...(gap ? [[gap[0], gap[1], 0, 2.2]] : [])].sort((p, q) => p[0] - q[0]);
    let x = -H;
    for (const [a, c, low, high] of opens) {
      full(x, a, 0, WALL, C.wall); full(a, c, 0, low, C.wall); full(a, c, high, WALL - high, C.wall);
      if (low) {
        glass.box(c - a, high - low, 0.05, (a + c) / 2, low, 0, '#a9d8ea');
        full(a, c, low - 0.04, 0.05, C.stone, 0.36); full(a, c, high - 0.03, 0.03, C.brass, 0.26);
        const n = Math.max(2, Math.round((c - a) / 0.65));
        for (let k = 0; k <= n; k++) b.box(0.035, high - low, 0.08, a + ((c - a) * k) / n, low, 0, C.dark);
      }
      x = c;
    }
    full(x, H, 0, WALL, C.wall);
    b.box(W + 0.34, 0.1, 0.36, 0, WALL, 0, C.white).box(W + 0.26, 0.035, 0.29, 0, WALL - 0.035, 0, C.brass);
    // İznik band along the foot of the facade. It keeps its height when the wall sinks.
    for (const [a, c] of gap ? [[-H - 0.12, gap[0] - 0.6], [gap[1] + 0.6, H + 0.12]] : [[-H - 0.12, H + 0.12]]) frieze.box(c - a, TILE, 0.03, (a + c) / 2, 0.06, -0.13, C.white);
    const group = new T.Group();
    const parts = new T.Group(); // boards hang on the wall and vanish with it
    parts.add(extra.mesh(solid));
    const band = frieze.mesh(tile, { cast: false, uv: (px, y) => [px / TILE, (y - 0.06) / TILE] });
    group.add(b.mesh(solid), glass.mesh(pane, { cast: false, receive: false }), parts, band);
    const p = { n: [0, -H], s: [0, H], e: [H, 0], w: [-H, 0] }[side];
    group.position.set(p[0], 0, p[1]);
    group.rotation.y = OUTWARD[side];
    const normal = new T.Vector3(p[0], 0, p[1]).normalize();
    return { side, group, parts, band, normal, height: 1 };
  });
}
