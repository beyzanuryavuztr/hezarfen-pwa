// The 3D office. The Flutter app calls mountOffice(onEvent) and then
// talks in JSON strings: see lib/widgets/office_3d_web.dart. Nothing here
// touches the network or the stored token.
import * as T from './vendor/three.js';
import { Bird } from './bird.js';
import { buildCampus, C, tone } from './model.js';
import { People } from './people.js';
import { makePlan } from './plan.js';

const CSS = `
@font-face{font-family:OfisFigtree;src:url(assets/assets/fonts/Figtree.ttf);font-weight:300 900}
.ofis{position:absolute;inset:0;overflow:hidden;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;font-family:OfisFigtree,system-ui,sans-serif;color:#12264a}
.ofis canvas{position:absolute;inset:0;display:block;outline:none}
.ofis .tags{position:absolute;inset:0;pointer-events:none;overflow:hidden}
.ofis .tag{position:absolute;left:0;top:0;white-space:nowrap;will-change:transform;font-size:11px;line-height:1;font-weight:600;transition:opacity .2s}
.ofis .room{display:flex;align-items:center;gap:5px;padding:5px 8px 5px 6px;border-radius:99px;background:rgba(255,255,255,.9);color:#1b2945;box-shadow:0 1px 5px rgba(27,41,69,.16)}
.ofis .room::before{content:"";width:7px;height:7px;border-radius:50%;background:var(--tone)}
.ofis .room.busy{background:#1b2945;color:#fff}
.ofis .room.busy::before{background:#e7b75f}
.ofis .who{padding:5px 8px;border-radius:99px;background:rgba(27,41,69,.84);color:#fff;font-weight:550}
.ofis .who.busy{background:#e7b75f;color:#1b2945;font-weight:700}
.ofis button{pointer-events:auto;font-family:inherit;border:0;cursor:pointer;color:inherit}
.ofis button:focus-visible{outline:3px solid #e5a93b;outline-offset:2px}
.ofis .post{padding:9px 12px;border-radius:99px;box-shadow:0 2px 10px rgba(27,41,69,.25);background:#ab432f;color:#fff;font-weight:700}
.ofis .home{position:absolute;right:12px;bottom:12px;height:44px;padding:0 16px;border-radius:99px;background:#1b2945;color:#fff;font-size:14px;font-weight:650;transition:opacity .25s}
.ofis .hint{position:absolute;left:12px;bottom:12px;max-width:62%;padding:10px 12px;border-radius:12px;background:rgba(255,255,255,.93);font-size:13px;line-height:1.35;transition:opacity .5s;pointer-events:none}
.ofis .off{opacity:0;pointer-events:none!important}`;

/** Light by the hour: sky top, sky bottom, sun, its power, fill, its power, lamps. */
const LIGHT = {
  dawn: ['#c3d3e2', '#f6e6d3', '#ffdcb4', 2.7, '#e4eaf4', 1.95, 0.35],
  day: ['#c9d8e4', '#f4f3ef', '#fff1da', 2.9, '#eef2f7', 2.1, 0],
  dusk: ['#4a5d8f', '#e3b596', '#ffc293', 1.9, '#c0c8e2', 1.75, 0.8],
  night: ['#0e1a35', '#2b3f6b', '#a9bdf0', 0.9, '#8ea2d4', 1.2, 1],
};
const lightAt = (h) => {
  if (h >= 6 && h < 9) return 'dawn';
  if (h >= 9 && h < 17) return 'day';
  return h >= 17 && h < 20 ? 'dusk' : 'night';
};
const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);
const LENS = 32;

/** What a monitor shows: a side bar, a title and lines of text. The instance colour tints it. */
function screenTexture() {
  const c = Object.assign(document.createElement('canvas'), { width: 128, height: 72 });
  const g = c.getContext('2d');
  g.fillStyle = '#8f9aab'; g.fillRect(0, 0, 128, 72);
  g.fillStyle = '#6f7b90'; g.fillRect(0, 0, 26, 72);
  g.fillStyle = '#fff'; g.fillRect(36, 10, 48, 7);
  g.fillStyle = '#dfe6f0';
  [78, 62, 70, 40, 56].forEach((w, i) => g.fillRect(36, 25 + i * 9, w, 3.5));
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  return t;
}

/** Throws when the device has no WebGL; the app then shows the list view. */
export function mountOffice(onEvent) {
  const host = document.createElement('div');
  Object.assign(host.style, { position: 'fixed', display: 'none' });
  document.body.append(host);
  return new Office(host, (message) => onEvent(JSON.stringify(message)));
}

class Office {
  constructor(host, emit) {
    this.emit = emit;
    this.host = host;
    this.renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = T.NeutralToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = T.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    const canvas = this.renderer.domElement;
    canvas.setAttribute('aria-hidden', 'true'); // the list view is the accessible one
    if (!document.getElementById('ofis-css')) {
      document.head.append(Object.assign(document.createElement('style'), { id: 'ofis-css', textContent: CSS }));
    }
    const div = (className, textContent = '') => Object.assign(document.createElement('div'), { className, textContent });
    this.root = div('ofis');
    this.tags = div('tags');
    this.hint = div('hint', 'Sürükleyip döndür, iki parmakla yakınlaş. Odaya dokun.');
    this.home = this.button('home off', 'Tüm ofis', () => this.goHome());
    this.root.append(canvas, this.tags, this.hint, this.home);
    host.append(this.root);

    this.scene = new T.Scene();
    this.camera = new T.PerspectiveCamera(LENS, 1, 1, 400);
    this.sun = new T.DirectionalLight('#fff', 2);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.05;
    this.sun.shadow.radius = 3.5;
    this.sun.shadow.intensity = 0.62;
    this.fill = new T.HemisphereLight('#fff', '#b9a98c', 1.5);
    this.glow = new T.PointLight('#ffcf80', 0, 11, 1.4);
    this.scene.add(this.sun, this.sun.target, this.fill, this.glow);

    this.controls = new T.OrbitControls(this.camera, canvas);
    Object.assign(this.controls, { enableDamping: true, dampingFactor: 0.09, minPolarAngle: 0.25, maxPolarAngle: 1.22, rotateSpeed: 0.6, screenSpacePanning: false });
    this.controls.addEventListener('start', () => { this.dragging = true; this.touched(); });
    this.controls.addEventListener('end', () => { this.dragging = false; });

    this.working = new Set();
    this.lamps = 0;
    this.follow = true;
    this.time = 0;
    this.frame = this.frame.bind(this);
    this.listenTaps(canvas);
    new ResizeObserver(() => this.resize()).observe(this.root);
    document.addEventListener('visibilitychange', () => this.wake());
  }

  button(className, textContent, onClick) {
    const b = Object.assign(document.createElement('button'), { className, textContent, type: 'button' });
    b.addEventListener('click', onClick);
    return b;
  }

  /** {type:'staff', departments}, {type:'state', ...}, {type:'active', on}, {type:'place', x, y, w, h, front} or {type:'dispose'} */
  send(text) {
    const m = JSON.parse(text);
    if (m.type === 'staff') this.build(m.departments);
    else if (m.type === 'state') this.update(m);
    else if (m.type === 'active') {
      this.active = m.on;
      this.host.style.display = m.on ? 'block' : 'none';
      this.wake();
    } else if (m.type === 'place') {
      // In front it takes the touches, behind the app a sheet can cover it.
      Object.assign(this.host.style, { left: `${m.x}px`, top: `${m.y}px`, width: `${m.w}px`, height: `${m.h}px`, zIndex: m.front ? 1 : -1 });
    } else if (m.type === 'dispose') {
      this.active = false;
      this.renderer.dispose();
      this.renderer.forceContextLoss(); // phones allow only a few live contexts
      this.host.remove();
    }
  }

  build(departments) {
    if (this.campus) return; // the staff list is loaded once per session
    this.plan = makePlan(departments);
    this.campus = buildCampus(this.plan);
    this.scene.add(this.campus.group);
    const desks = this.plan.rooms.flatMap((room) => room.desks.map((d) => ({ ...d, room })));
    this.desks = new Map(desks.map((d) => [d.agent.id, d]));
    this.people = new People(this.scene, desks, this.campus.seats, this.plan.ring);
    this.bird = new Bird();
    this.scene.add(this.bird.root);
    this.addSigns(desks);
    this.addTags();

    const s = this.campus.radius;
    Object.assign(this.sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 10, far: 150 });
    this.sun.shadow.camera.updateProjectionMatrix();
    this.controls.minDistance = 9;
    // The page may not have laid the view out yet: start from the right angle anyway.
    this.far = this.plan.width * 4;
    this.apply(this.homeView());
    this.atHome = true;
    this.resize();
    if (this.pending) this.update(this.pending);
    this.emit({ type: 'ready' });
  }

  /** Screens that light up, a ring around whoever works, lamp light after dark. */
  addSigns(desks) {
    const m = new T.Matrix4();
    const p = new T.Vector3();
    this.screens = new T.InstancedMesh(new T.PlaneGeometry(0.74, 0.42), new T.MeshBasicMaterial({ map: screenTexture() }), desks.length);
    desks.forEach((d, i) => {
      m.makeRotationY(d.rot).setPosition(d.desk.x, 0, d.desk.z);
      p.set(0, 1.15, -0.212).applyMatrix4(m);
      this.screens.setMatrixAt(i, m.setPosition(p.x, p.y, p.z));
    });
    this.marks = new T.InstancedMesh(new T.RingGeometry(0.95, 1.12, 40).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: C.saffron }), desks.length);
    this.marks.frustumCulled = false;

    const blur = document.createElement('canvas');
    blur.width = blur.height = 64;
    const g = blur.getContext('2d');
    const fade = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    fade.addColorStop(0, 'rgba(255,214,140,1)');
    fade.addColorStop(1, 'rgba(255,214,140,0)');
    g.fillStyle = fade;
    g.fillRect(0, 0, 64, 64);
    const light = new T.MeshBasicMaterial({ map: new T.CanvasTexture(blur), transparent: true, blending: T.AdditiveBlending, depthWrite: false });
    this.pools = new T.InstancedMesh(new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), light, this.campus.spots.length);
    this.campus.spots.forEach((s, i) => this.pools.setMatrixAt(i, m.makeScale(s.r, 1, s.r).setPosition(s.x, 0.17, s.z)));
    this.pools.renderOrder = 2;
    this.scene.add(this.screens, this.marks, this.pools);
  }

  addTags() {
    this.roomTags = this.plan.rooms.filter((r) => r.desks.length).map((room) => {
      const el = this.button('tag room off', room.name, () => this.focusRoom(room));
      el.style.setProperty('--tone', tone(room.id));
      this.tags.append(el);
      return { el, room, at: new T.Vector3(room.center.x, 2.6, room.center.z) };
    });
    this.whoTags = this.people.list.map((person) => {
      const el = Object.assign(document.createElement('div'), { className: 'tag who off', textContent: person.desk.agent.name });
      this.tags.append(el);
      return { el, person };
    });
    this.post = this.button('tag post off', '', () => this.emit({ type: 'decisions' }));
    this.tags.append(this.post);
  }

  update(m) {
    if (!this.campus) {
      this.pending = m;
      return;
    }
    this.still = m.still;
    this.people.seatBreaks(m.breaks);
    const before = [...this.working].join();
    this.working = new Set(m.working);
    this.people.setWorking(this.working, m.still);
    this.setLight(m.hour);
    if (this.decisions !== m.decisions) {
      this.decisions = m.decisions;
      this.post.textContent = `${m.decisions} karar seni bekliyor`;
      this.post.w = undefined;
    }
    const busy = new Set([...this.working].map((id) => this.desks.get(id)?.room));
    for (const t of this.roomTags) t.el.classList.toggle('busy', busy.has(t.room));
    if (m.replay && !this.replay) this.follow = true; // a new replay takes the camera again
    if (this.replay && !m.replay && this.follow) this.goHome();
    this.replay = m.replay;
    if ([...this.working].join() !== before) {
      const desk = m.working.map((id) => this.desks.get(id)).find(Boolean);
      this.bird.flyTo(desk ? new T.Vector3(desk.desk.x, 3.1, desk.desk.z) : this.bird.home, m.still);
      if (desk) {
        this.glow.position.set(desk.seat.x, 3, desk.seat.z);
        if (m.replay && this.follow) this.lookAt(new T.Vector3(desk.seat.x, 0.6, desk.seat.z), 21);
      }
    }
    this.renderer.shadowMap.needsUpdate = true;
    this.wake();
  }

  setLight(hour) {
    const key = lightAt(hour);
    if (key === this.lightKey) return;
    this.lightKey = key;
    const [top, bottom, sun, power, fill, fillPower, lamps] = LIGHT[key];
    this.root.style.background = `linear-gradient(${top}, ${bottom})`;
    this.sun.color.set(sun);
    this.sun.intensity = power;
    this.fill.color.set(fill);
    this.fill.intensity = fillPower;
    this.lamps = lamps;
    const low = key === 'dawn' || key === 'dusk';
    this.sun.position.set(low ? -46 : -26, low ? 34 : 58, key === 'dusk' ? -18 : 26);
    const c = new T.Color();
    this.campus.spots.forEach((s, i) => this.pools.setColorAt(i, c.setScalar(lamps * (s.room ? 0.42 : 0.5))));
    this.pools.instanceColor.needsUpdate = true;
    this.pools.visible = lamps > 0;
  }

  // ---- camera -------------------------------------------------------------
  resize() {
    const w = this.root.clientWidth;
    const h = this.root.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (this.plan) {
      // The building fills the width of the screen.
      this.far = (this.plan.width * 0.69) / (Math.tan((LENS * Math.PI) / 360) * Math.min(1, w / h));
      this.controls.maxDistance = this.far * 1.25;
      if (this.atHome) this.apply(this.homeView());
    }
    this.wake();
  }

  homeView() {
    return { target: new T.Vector3(0, 0, 0.5), distance: this.far, theta: 0.46, phi: this.camera.aspect < 1 ? 0.76 : 0.88 };
  }

  goHome() {
    this.flyTo(this.homeView());
    this.setAway(false);
    this.follow = true;
  }

  setAway(away) {
    this.atHome = !away;
    this.home.classList.toggle('off', !away);
  }

  view() {
    const s = new T.Spherical().setFromVector3(this.camera.position.clone().sub(this.controls.target));
    return { target: this.controls.target.clone(), distance: s.radius, theta: s.theta, phi: s.phi };
  }

  apply(v) {
    this.controls.target.copy(v.target);
    this.camera.position.setFromSpherical(new T.Spherical(v.distance, v.phi, v.theta)).add(v.target);
    this.controls.update();
  }

  flyTo(goal, seconds = 1.5) {
    if (this.still) {
      this.apply(goal);
    } else {
      const from = this.view();
      goal.theta = from.theta + Math.atan2(Math.sin(goal.theta - from.theta), Math.cos(goal.theta - from.theta));
      this.flight = { from, goal, k: 0, seconds };
    }
    this.wake();
  }

  lookAt(target, distance) {
    this.flyTo({ target, distance, theta: this.view().theta, phi: 0.78 });
    this.setAway(true);
  }

  focusRoom(room) {
    this.follow = false;
    this.hint.classList.add('off');
    const size = Math.max(room.rect.x1 - room.rect.x0, room.rect.z1 - room.rect.z0);
    const distance = (size * 0.56) / (Math.tan((LENS * Math.PI) / 360) * Math.min(1, this.camera.aspect));
    this.lookAt(new T.Vector3(room.center.x, 0.6, room.center.z), Math.min(this.far * 0.48, distance));
  }

  touched() {
    this.flight = null;
    this.follow = false;
    this.setAway(true);
    this.hint.classList.add('off');
    this.wake();
  }

  listenTaps(el) {
    let down = null;
    el.addEventListener('pointerdown', (e) => {
      down = down ? { lost: true } : { x: e.clientX, y: e.clientY, t: performance.now() };
    });
    el.addEventListener('pointercancel', () => { down = null; });
    el.addEventListener('pointerup', (e) => {
      const d = down;
      down = null;
      if (!d || d.lost || !this.plan || performance.now() - d.t > 500 || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 9) return;
      this.tap(e.clientX, e.clientY);
    });
  }

  get near() {
    return this.camera.position.distanceTo(this.controls.target) < this.far * 0.55;
  }

  /** From far away a tap picks a room, from close up a person (or an empty desk). */
  tap(clientX, clientY) {
    const box = this.renderer.domElement.getBoundingClientRect();
    const x = clientX - box.left;
    const y = clientY - box.top;
    if (this.near) {
      let best = null;
      const v = new T.Vector3();
      for (const [id, d] of this.desks) {
        const p = this.people.byId.get(id) ?? d.desk;
        const s = this.project(v.set(p.x, 0.95, p.z));
        const off = Math.hypot(s.x - x, s.y - y);
        if (off < (best?.off ?? 36)) best = { id, off };
      }
      if (best) {
        this.emit({ type: 'agent', id: best.id });
        return;
      }
    }
    const ray = new T.Raycaster();
    ray.setFromCamera(new T.Vector2((x / box.width) * 2 - 1, 1 - (y / box.height) * 2), this.camera);
    const hit = ray.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), 0), new T.Vector3());
    const room = hit && this.plan.rooms.find(({ rect: r }) => hit.x > r.x0 && hit.x < r.x1 && hit.z > r.z0 && hit.z < r.z1);
    if (room) this.focusRoom(room);
  }

  project(v) {
    v.project(this.camera);
    return { x: (v.x * 0.5 + 0.5) * this.root.clientWidth, y: (0.5 - v.y * 0.5) * this.root.clientHeight, z: v.z };
  }

  // ---- frame --------------------------------------------------------------
  get awake() {
    return this.active && this.campus && !document.hidden && this.root.isConnected;
  }

  wake() {
    if (this.raf || !this.awake) return;
    this.clock = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  frame(now) {
    this.raf = 0;
    if (!this.awake) return;
    this.raf = requestAnimationFrame(this.frame);
    const moving = this.dragging || this.gliding || this.flight || this.bird.flight || this.people.walking;
    // A quiet scene runs at 20 frames a second: enough for breathing, kind to the battery.
    if (now - this.clock < (moving ? 12 : 48)) return;
    const dt = Math.min(0.1, (now - this.clock) / 1000);
    this.clock = now;
    if (!this.still) this.time += dt;
    if (this.flight) this.fly(dt);
    this.controls.target.clampLength(0, this.plan.width * 0.62);
    this.controls.target.y = Math.max(0, Math.min(1, this.controls.target.y));
    this.gliding = this.controls.update();
    if (this.people.walking) this.renderer.shadowMap.needsUpdate = true;
    this.people.step(dt, this.time);
    this.bird.step(dt, this.time);
    this.sinkWalls(dt);
    this.paintDesks();
    this.campus.water.position.y = 0.26 + Math.sin(this.time * 1.4) * 0.012;
    const lit = this.working.size ? 7 + this.lamps * 5 : 0;
    this.glow.intensity += (lit - this.glow.intensity) * Math.min(1, dt * 3);
    this.renderer.render(this.scene, this.camera);
    this.layTags();
  }

  fly(dt) {
    const f = this.flight;
    f.k = Math.min(1, f.k + dt / f.seconds);
    const k = ease(f.k);
    const mix = (key) => f.from[key] + (f.goal[key] - f.from[key]) * k;
    this.apply({ target: f.from.target.clone().lerp(f.goal.target, k), distance: mix('distance'), theta: mix('theta'), phi: mix('phi') });
    if (f.k === 1) this.flight = null;
  }

  /** Walls between you and the rooms sink, like opening a doll's house. */
  sinkWalls(dt) {
    const dir = this.camera.position.clone().sub(this.controls.target).setY(0).normalize();
    for (const w of this.campus.walls) {
      const want = w.normal.dot(dir) > 0.12 ? 0.3 : 1;
      if (Math.abs(want - w.height) < 0.002) continue;
      w.height = this.still ? want : w.height + (want - w.height) * Math.min(1, dt * 7);
      w.group.scale.y = w.height;
      w.band.scale.y = 1 / w.height;
      w.parts.visible = w.height > 0.85;
      this.renderer.shadowMap.needsUpdate = true;
    }
  }

  paintDesks() {
    const c = new T.Color();
    const m = new T.Matrix4();
    let i = 0;
    for (const [id, d] of this.desks) {
      const p = this.people.byId.get(id);
      const on = p?.working;
      const flicker = on && p.mode === 'desk' ? 0.85 + 0.15 * Math.sin(this.time * 5 + i) : 0.6;
      this.screens.setColorAt(i, on ? c.set('#9fe6ff').multiplyScalar(flicker) : c.set(p ? '#4a5f88' : '#2b3854'));
      const s = on ? 1 + Math.sin(this.time * 3) * 0.06 : 0;
      this.marks.setMatrixAt(i++, m.makeScale(s, 1, s).setPosition(d.seat.x, 0.16, d.seat.z));
    }
    this.screens.instanceColor.needsUpdate = true;
    this.marks.instanceMatrix.needsUpdate = true;
  }

  /** Names over the scene. The first to claim a place keeps it, the rest hide. */
  layTags() {
    const w = this.root.clientWidth;
    const used = [];
    const v = new T.Vector3();
    const put = (el, x, y, z, show, margin = 3, nudges = [0]) => {
      let ok = show;
      if (ok) {
        const s = this.project(v.set(x, y, z));
        el.w ??= el.offsetWidth;
        el.h ??= el.offsetHeight;
        // A name near the edge slides in as long as its owner is on screen.
        if (s.x > 0 && s.x < w) s.x = Math.max(el.w / 2 + 4, Math.min(w - el.w / 2 - 4, s.x));
        const box = (dy) => [s.x - el.w / 2 - margin, s.y + dy - el.h / 2 - margin, s.x + el.w / 2 + margin, s.y + dy + el.h / 2 + margin];
        const free = (r) => !used.some((u) => r[0] < u[2] && r[2] > u[0] && r[1] < u[3] && r[3] > u[1]);
        const dy = s.z < 1 ? nudges.find((n) => free(box(n))) : undefined;
        ok = dy !== undefined;
        if (ok) {
          used.push(box(dy));
          el.style.transform = `translate(${(s.x - el.w / 2).toFixed(1)}px,${(s.y + dy - el.h / 2).toFixed(1)}px)`;
        }
      }
      if (el.shown !== ok) {
        el.shown = ok;
        el.classList.toggle('off', !ok);
      }
    };
    const near = this.near;
    for (const t of this.whoTags) {
      if (t.busy !== t.person.working) {
        t.busy = t.person.working;
        t.el.classList.toggle('busy', t.busy);
        t.el.w = undefined;
      }
    }
    const { x, z } = this.campus.post;
    for (const t of this.whoTags) if (t.busy) put(t.el, t.person.x, 2.05, t.person.z, true);
    put(this.post, x, 0.2, z, this.decisions > 0 && !this.replay);
    for (const t of this.roomTags) put(t.el, t.at.x, t.at.y, t.at.z, !near, 1, [0, -14, 14, -27, 27]);
    for (const t of this.whoTags) if (!t.busy) put(t.el, t.person.x, 1.95, t.person.z, near);
  }
}
