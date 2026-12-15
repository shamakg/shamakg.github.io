// The G1 as a kinematic tree: meshes, joint setting, and the right arm's forward kinematics and Jacobian.
import * as THREE from 'three';
import { OrbitControls } from '../assets/vendor/OrbitControls.js';

export const COL = { robot: 0xb9bec4, dark: 0x2b2e33, blue: 0x0a3cff, green: 0x00b050, red: 0xff1f3d, grey: 0x8a9097 };

let modelPromise;
export function loadModel() {
  modelPromise ??= Promise.all([
    fetch('assets/data/robot.json').then(r => r.json()),
    fetch('assets/data/robot.bin').then(r => r.arrayBuffer()),
  ]).then(([spec, bin]) => {
    const parts = spec.parts.map(p => {
      const g = new THREE.BufferGeometry();
      let o = p.offset;
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(bin, o, p.nv * 3), 3)); o += p.nv * 12;
      g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(bin, o, p.nv * 3), 3)); o += p.nv * 12;
      g.setIndex(new THREE.BufferAttribute(new Uint32Array(bin, o, p.nf * 3), 1));
      return { body: p.body, dark: p.rgb[0] < 0.4, g };
    });
    return { bodies: spec.bodies, parts };
  });
  return modelPromise;
}

// The model comes with a rubber hand; ours is an Inspire hand. For the pressing arm we keep the wrist, drop the rubber
// hand (everything past x = CUT in the wrist frame) and draw a closed hand with the index finger out, ending at `tip`.
const CUT = 0.05;
const cutCache = new Map();
function wristOnly(g) {
  if (!cutCache.has(g)) {
    const p = g.attributes.position, ix = g.index.array, keep = [];
    for (let i = 0; i < ix.length; i += 3) if (Math.min(p.getX(ix[i]), p.getX(ix[i + 1]), p.getX(ix[i + 2])) < CUT) keep.push(ix[i], ix[i + 1], ix[i + 2]);
    const c = new THREE.BufferGeometry(); c.setAttribute('position', p); c.setAttribute('normal', g.attributes.normal); c.setIndex(keep); cutCache.set(g, c);
  }
  return cutCache.get(g);
}
function slab(x0, x1, z0, z1, y0, y1, rad) { // rounded box: outline in x-z, thickness along y
  const b = 0.005, s = new THREE.Shape(), X0 = x0 + b, X1 = x1 - b, Z0 = z0 + b, Z1 = z1 - b;
  s.moveTo(X0 + rad, Z0); s.lineTo(X1 - rad, Z0); s.quadraticCurveTo(X1, Z0, X1, Z0 + rad); s.lineTo(X1, Z1 - rad); s.quadraticCurveTo(X1, Z1, X1 - rad, Z1);
  s.lineTo(X0 + rad, Z1); s.quadraticCurveTo(X0, Z1, X0, Z1 - rad); s.lineTo(X0, Z0 + rad); s.quadraticCurveTo(X0, Z0, X0 + rad, Z0);
  const g = new THREE.ExtrudeGeometry(s, { depth: y1 - y0 - 2 * b, bevelSize: b, bevelThickness: b, bevelSegments: 4, curveSegments: 8 });
  return g.rotateX(Math.PI / 2).translate(0, y1 - b, 0);
}
function pointingHand(tip, light, dark) {
  const h = new THREE.Group(), add = (g, m) => h.add(new THREE.Mesh(g, m));
  const seg = (a, b, rad, m) => { // a rounded bar whose ends touch a and b
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length(), g = new THREE.Mesh(new THREE.CapsuleGeometry(rad, Math.max(L - 2 * rad, 1e-3), 6, 16), m);
    g.position.copy(A).lerp(B, 0.5); g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); h.add(g);
  };
  add(slab(0.044, 0.162, -0.043, 0.048, -0.024, 0.013, 0.012), dark);
  add(slab(0.062, 0.154, -0.037, 0.042, -0.031, -0.018, 0.012), light);
  const k = [0.145, 0.0, tip[2]], at = s => k.map((x, i) => x + (tip[i] - x) * s);
  seg(k, at(0.52), 0.0095, dark); seg(at(0.4), tip, 0.0082, light);
  for (const z of [0.0125, -0.0105, -0.0325]) { seg([0.148, -0.008, z], [0.190, 0.006, z], 0.0095, dark); seg([0.184, -0.002, z], [0.178, 0.038, z], 0.0088, light); seg([0.184, 0.034, z], [0.146, 0.030, z], 0.0082, dark); }
  seg([0.082, 0.004, 0.040], [0.112, 0.034, 0.034], 0.0105, dark); seg([0.106, 0.031, 0.036], [0.156, 0.046, 0.016], 0.009, light);
  return h;
}

const Q = (w, x, y, z) => new THREE.Quaternion(x, y, z, w);

export class G1 extends THREE.Group {
  // opts: color (tints every part), opacity, finger (fingertip position in the right wrist frame)
  constructor(model, { color = null, opacity = 1, finger = null, dark: dk = COL.dark } = {}) {
    super();
    const mat = dark => new THREE.MeshStandardMaterial({
      color: color ?? (dark ? dk : COL.robot), roughness: 0.62, metalness: 0.08,
      transparent: opacity < 1, opacity, depthWrite: opacity >= 1,
    });
    const mats = [mat(false), mat(true)];
    this.nodes = [];
    this.joints = [];
    model.bodies.forEach((b, i) => {
      const n = new THREE.Group();
      n.position.fromArray(b.pos);
      n.userData.rest = Q(...b.quat);
      n.quaternion.copy(n.userData.rest);
      (b.parent < 0 ? this : this.nodes[b.parent]).add(n);
      this.nodes.push(n);
      if (b.axis) this.joints[b.q] = { node: n, axis: new THREE.Vector3(...b.axis), lo: b.range[0], hi: b.range[1], name: b.joint };
    });
    const pointing = finger && finger[0] > 0.2, last = model.bodies.length - 1;
    for (const p of model.parts) this.nodes[p.body].add(new THREE.Mesh(pointing && p.body === last ? wristOnly(p.g) : p.g, mats[p.dark ? 1 : 0]));
    this.wrist = this.nodes[this.nodes.length - 1];
    this.tip = new THREE.Object3D();
    this.wrist.add(this.tip);
    if (finger) this.tip.position.fromArray(finger);
    if (pointing) this.wrist.add(pointingHand(finger, mats[0], mats[1]));
    this.q = new Float64Array(29);
  }
  setQ(q) {
    const t = new THREE.Quaternion();
    for (let j = 0; j < 29; j++) {
      const J = this.joints[j];
      this.q[j] = q[j];
      J.node.quaternion.copy(J.node.userData.rest).multiply(t.setFromAxisAngle(J.axis, q[j]));
    }
    return this;
  }
  setRoot(p, q) { this.nodes[0].position.fromArray(p); this.nodes[0].quaternion.set(q[1], q[2], q[3], q[0]); return this; }
  tipWorld(out = new THREE.Vector3()) { this.updateMatrixWorld(true); return this.tip.getWorldPosition(out); }
  // 3x7 position Jacobian of the fingertip for the right arm (joints 22..28): column j = a_j x (p - o_j)
  jacobian(p = this.tipWorld()) {
    const J = [[], [], []], o = new THREE.Vector3(), a = new THREE.Vector3(), w = new THREE.Quaternion();
    for (let j = 22; j < 29; j++) {
      const n = this.joints[j].node;
      n.getWorldPosition(o); n.getWorldQuaternion(w);
      a.copy(this.joints[j].axis).applyQuaternion(w).cross(o.negate().add(p));
      J[0].push(a.x); J[1].push(a.y); J[2].push(a.z);
    }
    return J;
  }
}

const lerp = (a, b, s) => a.map((x, i) => x + (b[i] - x) * s);
export function frameAt(seq, f) {
  const i = Math.max(0, Math.min(seq.length - 2, Math.floor(f)));
  return lerp(seq[i], seq[i + 1], Math.max(0, Math.min(1, f - i)));
}

// A canvas in `el` that renders only while it is on screen. World: x ahead, y left, z up.
export class View {
  constructor(el, { eye, look, fov = 34, floor = true, orbit = true, night = false }) {
    this.el = el;
    this.r = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.r.setPixelRatio(Math.min(devicePixelRatio, 1.6));
    el.prepend(this.r.domElement);
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(fov, 1, 0.02, 40);
    this.cam.up.set(0, 0, 1);
    this.cam.position.fromArray(eye);
    this.ctl = new OrbitControls(this.cam, this.r.domElement);
    this.ctl.target.fromArray(look);
    this.ctl.enableZoom = false; this.ctl.enablePan = false; this.ctl.enabled = orbit;
    this.ctl.maxPolarAngle = Math.PI * 0.56;
    this.ctl.update();
    this.r.domElement.style.touchAction = 'pan-y';
    const s = this.scene;
    s.add(new THREE.HemisphereLight(0xffffff, 0xc9c9c4, 2.1));
    const k = new THREE.DirectionalLight(0xffffff, 1.9); k.position.set(1.5, -2.5, 4); s.add(k);
    const k2 = new THREE.DirectionalLight(0xffffff, 0.7); k2.position.set(-2, 2, 2); s.add(k2);
    if (floor) {
      const g = new THREE.GridHelper(6, 30, night ? 0x34383d : 0xd5d7d9, night ? 0x1d2023 : 0xe6e7e8); g.rotation.x = Math.PI / 2; s.add(g);
    }
    this.labels = [];
    this.visible = false;
    new ResizeObserver(() => this.resize()).observe(el);
    new IntersectionObserver(e => { this.visible = e[0].isIntersecting; if (this.visible) this.loop(); }, { rootMargin: '80px' }).observe(el);
    this.resize();
  }
  resize() {
    const w = this.el.clientWidth, h = this.el.clientHeight;
    if (!w || !h) return;
    this.r.setSize(w, h); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.dirty = true;
  }
  label(text, pos, cls = '', dx = 10, dy = -8) {
    const e = document.createElement('span'); e.className = 'lab3 ' + cls; e.innerHTML = text; this.el.append(e);
    const l = { e, pos: new THREE.Vector3(...pos), dx, dy, show: true, set text(t) { if (e.innerHTML !== t) e.innerHTML = t; } };
    this.labels.push(l);
    return l;
  }
  loop() {
    if (this.running) return;
    this.running = true;
    let last = performance.now();
    const step = now => {
      if (!this.visible) { this.running = false; return; }
      const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now;
      this.tick?.(dt);
      this.ctl.update();
      this.r.render(this.scene, this.cam);
      const v = new THREE.Vector3(), w = this.el.clientWidth, h = this.el.clientHeight;
      for (const l of this.labels) {
        v.copy(l.pos).project(this.cam);
        l.e.style.display = l.show && v.z < 1 ? '' : 'none';
        l.e.style.transform = `translate(${(v.x + 1) / 2 * w + l.dx}px, ${(1 - v.y) / 2 * h + l.dy}px)`;
      }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
}

export function line(points, color, { dashed = false, width = 0 } = {}) {
  const pts = points.map(p => p.isVector3 ? p : new THREE.Vector3(...p));
  if (width) {
    const c = new THREE.CatmullRomCurve3(pts);
    return new THREE.Mesh(new THREE.TubeGeometry(c, Math.max(8, pts.length * 2), width, 8), new THREE.MeshBasicMaterial({ color }));
  }
  const g = new THREE.BufferGeometry().setFromPoints(pts);
  const l = new THREE.Line(g, dashed ? new THREE.LineDashedMaterial({ color, dashSize: 0.03, gapSize: 0.02 }) : new THREE.LineBasicMaterial({ color }));
  if (dashed) l.computeLineDistances();
  return l;
}
export const ball = (r, color, opacity = 1) => new THREE.Mesh(new THREE.SphereGeometry(r, 24, 18),
  new THREE.MeshStandardMaterial({ color, roughness: 0.5, transparent: opacity < 1, opacity }));

export function axes(T, len = 0.12) { // T: 4x4 rows
  const o = new THREE.Vector3(T[0][3], T[1][3], T[2][3]), g = new THREE.Group();
  [0xff1f3d, 0x00b050, 0x0a3cff].forEach((c, k) => g.add(line([o, o.clone().add(new THREE.Vector3(T[0][k], T[1][k], T[2][k]).multiplyScalar(len))], c, { width: 0.004 })));
  return g;
}
export { THREE };
