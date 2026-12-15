// The course figures: product of exponentials, where the arm can press, and an arm that sags under PD control.
import { THREE, G1, View, loadModel, line, ball, COL } from './g1.js?v=b8ef1a76';

const get = f => fetch(`assets/data/${f}.json`).then(r => r.json());
const ease = s => (s = Math.max(0, Math.min(1, s)), s * s * s * (10 - 15 * s + 6 * s * s));
const ring = (r, c) => { const m = new THREE.Mesh(new THREE.RingGeometry(r, r + 0.005, 48), new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide })); m.rotation.y = Math.PI / 2; return m; };
const NAMES = ['shoulder pitch', 'shoulder roll', 'shoulder yaw', 'elbow', 'wrist roll', 'wrist pitch', 'wrist yaw'];

export async function exponentials(root, still) {
  const [model, M] = await Promise.all([loadModel(), get('motions')]), $ = s => root.querySelector(s), E = M.elevator;
  const v = new View($('.three'), { eye: [0.75, -1.75, 1.3], look: [0.2, -0.12, 0.98], fov: 27 });
  const bot = new G1(model, { finger: M.tool }), goal = E.q1[E.contact], zero = goal.map((x, j) => j >= 22 ? 0 : x);
  bot.setRoot(E.pos[0], [1, 0, 0, 0]).setQ(zero); v.scene.add(bot);
  const btn = ball(0.015, COL.red), halo = ring(0.03, COL.red); btn.position.fromArray(E.target); halo.position.copy(btn.position); v.scene.add(btn, halo);
  v.label('button', E.target, 'red', 14, -10);
  bot.updateMatrixWorld(true);
  // twist of each joint at the zero position: direction w and a point q on the axis; e^{xi theta} = T(q) R(w, theta) T(-q)
  const tw = [...Array(7)].map((_, k) => { const J = bot.joints[22 + k]; return { w: J.axis.clone().applyQuaternion(J.node.getWorldQuaternion(new THREE.Quaternion())), q: J.node.getWorldPosition(new THREE.Vector3()) }; });
  const p0 = bot.tipWorld(new THREE.Vector3());
  const poe = q => { const p = p0.clone(); for (let k = 6; k >= 0; k--) p.sub(tw[k].q).applyAxisAngle(tw[k].w, q[22 + k]).add(tw[k].q); return p; };
  const rods = [...Array(7)].map((_, k) => { const J = bot.joints[22 + k], m = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.3, 10), new THREE.MeshBasicMaterial({ color: COL.grey, transparent: true, opacity: 0.35, depthTest: false })); m.renderOrder = 3; m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), J.axis); J.node.add(m); return m; });
  const eq = $('.poe'), T = ['g_{st}(\\theta)=', ...NAMES.map((_, k) => `e^{\\hat\\xi_${k + 1}\\theta_${k + 1}}`), 'g_{st}(0)'];
  eq.innerHTML = T.map(() => '<span></span>').join(''); const sp = [...eq.children]; sp.forEach((e, i) => katex.render(T[i], e));
  const trail = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: COL.blue })); trail.frustumCulled = false; v.scene.add(trail);
  const tag = v.label('', [0, 0, 0], 'blue', 14, -22), note = $('.what');
  let t = 0, pts = [], last = -2; const D = 1.15, q = zero.slice();
  const set = s => {
    for (let k = 0; k < 7; k++) q[22 + k] = goal[22 + k] * ease((s - 0.9 - (6 - k) * D) / (D - 0.2));
    bot.setQ(q); const p = bot.tipWorld(); pts.push(p.clone()); trail.geometry.setFromPoints(pts);
    const i = s < 0.9 ? -1 : 6 - Math.floor((s - 0.9) / D), on = i >= 0 && i < 7 && s >= 0.9;
    if (i !== last) {
      last = i; rods.forEach((m, k) => { const a = on && k === i; m.material.color.set(a ? COL.blue : COL.grey); m.material.opacity = a ? 1 : 0.35; m.scale.set(a ? 1.6 : 1, a ? 1.4 : 1, a ? 1.6 : 1); });
      sp.forEach((e, k) => { e.className = k === 0 ? 'on' : k === 8 ? (s < 0.9 ? 'on cur' : 'on') : on && k - 1 === i ? 'on cur' : (s >= 0.9 && k - 1 > i) ? 'on' : ''; });
      tag.show = on; if (on) { tag.text = `${NAMES[i]}, ${(goal[22 + i] * 57.2958).toFixed(0)}°`; tag.pos = new THREE.Vector3(); }
      const d = poe(goal).distanceTo(p) * 1000;
      note.textContent = s < 0.9 ? 'Every arm joint is at zero. We know where the fingertip is here.' : on ? i ? `Joint ${i + 1} turns. The joints closer to the shoulder have not moved yet, so this axis is still where it started.` : 'Joint 1, the shoulder, turns last and carries the whole arm with it.' : `The fingertip is on the button. As a check, we also went link by link through the robot model, and the two answers differ by ${d < 0.01 ? 'less than 0.01' : d.toFixed(2)} mm.`;
    }
    if (on) rods[i].getWorldPosition(tag.pos);
  };
  if (still) { pts = []; set(0.9 + 7 * D + 0.1); } else v.tick = dt => { t += dt; if (t > 0.9 + 7 * D + 4) { t = 0; pts = []; } set(t); };
}

export async function wall(root, still) {
  const [model, M, W] = await Promise.all([loadModel(), get('motions'), get('workspace')]), $ = s => root.querySelector(s);
  const v = new View($('.three'), { eye: [-1.05, -1.5, 1.75], look: [0.25, -0.2, 1.0], fov: 32 });
  const bot = new G1(model, { finger: M.tool }), q = W.q0.slice(); bot.setRoot(W.root, [1, 0, 0, 0]).setQ(q); v.scene.add(bot);
  const N = W.cells.length, ok = W.cells.map((c, i) => c[2] ? i : -1).filter(i => i >= 0), ws = ok.map(i => W.cells[i][2]), lo = Math.min(...ws), hi = Math.max(...ws);
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(W.cell * 0.92, W.cell * 0.92), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), N);
  const m4 = new THREE.Matrix4(), rot = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2), one = new THREE.Vector3(1, 1, 1), off = new THREE.Color(0xe3e6e9), bad = new THREE.Color(0xc9ced3), A = new THREE.Color(0xcfdcff), B = new THREE.Color(COL.blue);
  W.cells.forEach((c, i) => { m4.compose(new THREE.Vector3(W.x + 0.012, c[0], c[1]), rot, one); mesh.setMatrixAt(i, m4); mesh.setColorAt(i, off); });
  v.scene.add(mesh);
  const paint = i => { const w = W.cells[i][2]; mesh.setColorAt(i, w ? A.clone().lerp(B, (w - lo) / (hi - lo)) : bad); mesh.instanceColor.needsUpdate = true; };
  const b = ring(0.028, COL.red); b.position.fromArray(W.button); b.position.x -= 0.004; const bd = ball(0.013, COL.red); bd.position.copy(b.position); v.scene.add(b, bd); v.label('elevator button', b.position.toArray(), 'red', 16, -12);
  const near = ok.reduce((a, i) => { const d = Math.hypot(W.cells[i][0] - W.button[1], W.cells[i][1] - W.button[2]); return d < a[0] ? [d, i] : a; }, [9, 0])[1];
  const note = $('.what'), say = i => { const w = W.cells[i][2]; note.innerHTML = w ? `Here w = <b>${w.toFixed(3)}</b>. The best square we found has ${hi.toFixed(3)} and the worst has ${lo.toFixed(3)}.` : 'We found no way to press here.'; };
  $('.key').innerHTML = `<i style="background:#c9ced3"></i> out of reach <i class="ramp"></i> reachable, darker means further from a singularity`;
  let k = 0, seen = 0, hover = -1; const to = (g, r) => { let far = 0; for (let j = 22; j < 29; j++) { const d = g[j - 22] - q[j]; far = Math.max(far, Math.abs(d)); q[j] += Math.sign(d) * Math.min(Math.abs(d), r); } bot.setQ(q); return far; };
  const all = () => { for (; seen < N; seen++) paint(seen); };
  const rc = new THREE.Raycaster(), pt = new THREE.Vector2(), cv = v.r.domElement;
  cv.addEventListener('pointermove', e => { const r = cv.getBoundingClientRect(); pt.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2); rc.setFromCamera(pt, v.cam); const h = rc.intersectObject(mesh)[0]; hover = h ? h.instanceId : -1; if (hover >= 0) { all(); k = ok.length; say(hover); } });
  cv.addEventListener('pointerleave', () => { hover = -1; });
  if (still) { all(); say(near); k = ok.length; }
  v.tick = dt => {
    if (hover >= 0 && W.cells[hover][3]) { to(W.cells[hover][3], 6 * dt); return; }
    if (k < ok.length) {                                       // sweep the wall, painting as the finger passes
      for (let n = 0; n < Math.max(1, Math.round(dt * 70)) && k < ok.length; n++) { const c = ok[k]; if (to(W.cells[c][3], 0.22) > 0.3) break; for (; seen <= c; seen++) paint(seen); k++; }
      note.textContent = 'Trying to press every 4 cm of the wall.'; if (k === ok.length) { all(); }
    } else if (to(W.q0.slice(22), 2 * dt) < 0.01 && !/^Here w/.test(note.textContent)) say(near);
  };
}

export async function sag(root, still) {
  const [model, M, S] = await Promise.all([loadModel(), get('motions'), get('sag')]), $ = s => root.querySelector(s);
  const v = new View($('.three'), { eye: [0.5, -1.7, 1.15], look: [0.22, -0.1, 0.95], fov: 27 });
  const plan = new G1(model, { color: COL.blue, opacity: 0.22, finger: M.tool }), bot = new G1(model, { finger: M.tool });
  for (const b of [plan, bot]) { b.setRoot(S.root, [1, 0, 0, 0]).setQ(S.q0); v.scene.add(b); }
  const keep = new Set(); plan.joints[22].node.traverse(o => keep.add(o)); plan.traverse(o => { if (o.isMesh && !keep.has(o)) o.visible = false; });   // ghost: the arm only
  const P = plan.tipWorld(new THREE.Vector3()).clone(), b = ball(0.015, COL.red), h = ring(0.028, COL.red); b.position.copy(P); h.position.copy(P); v.scene.add(b, h);
  const gap = line([P, P], COL.red); gap.frustumCulled = false; v.scene.add(gap); const lab = v.label('', P.toArray(), 'red', 16, 6);
  const kg = $('.kg'), sv = $('.sv'), svg = $('.err'), W = 800, H = 190, T = S.runs[0].pd.err.length, dur = T / S.fps;
  kg.innerHTML = S.runs.map((r, i) => `<button class="btn" aria-pressed="${i === 2}">+${r.kg} kg</button>`).join('');
  let i = 2, on = false, f = still ? T - 1 : 0, hold = 0; const q = S.q0.slice(), p = new THREE.Vector3();
  const X = n => 52 + n / (T - 1) * (W - 66), Y = e => 20 + (40 - Math.max(-290, Math.min(40, e))) / 330 * (H - 46);
  const draw = () => {
    const r = S.runs[i], pl = (R, c, o) => `<polyline class="cv" style="stroke:${c};opacity:${o}" points="${R.err.map((e, n) => [n, e[0]]).slice(1 + R.err.findLastIndex((e, n) => n < 1.8 * S.fps && e[0] < -290)).map(([n, e]) => `${X(n).toFixed(1)},${Y(e).toFixed(1)}`).join(' ')}"/>`;
    svg.innerHTML = [0, -100, -200].map(e => `<line x1="52" x2="${W - 14}" y1="${Y(e)}" y2="${Y(e)}" class="gl"/><text x="46" y="${Y(e) + 4}" text-anchor="end">${e}</text>`).join('') + `<text x="52" y="12">fingertip height error (mm)</text><text x="${W - 14}" y="${H - 4}" text-anchor="end">${dur.toFixed(0)} s</text>`
      + `<line x1="${X(1.8 * S.fps)}" x2="${W - 14}" y1="${Y(r.pd.class_mm)}" y2="${Y(r.pd.class_mm)}" class="gl" style="stroke:#14161a;stroke-dasharray:5 4"/><text x="${W - 14}" y="${Y(r.pd.class_mm) - 6}" text-anchor="end">predicted by the formula: ${r.pd.class_mm.toFixed(0)} mm</text>`
      + pl(r.pd, '#f0142f', on ? 0.25 : 1) + (on ? pl(r.servo, '#0a3cff', 1) + r.servo.checks.map((c, n) => `<line x1="${X(c * S.fps)}" x2="${X(c * S.fps)}" y1="20" y2="${H - 26}" class="pm" style="stroke:#0a3cff"/><text x="${X(c * S.fps) + 4}" y="${H - 8}" style="fill:#0a3cff">check ${n + 1}</text>`).join('') : '')
      + `<circle class="pd" r="5"/>`;
    [...kg.children].forEach((e, n) => e.setAttribute('aria-pressed', n === i)); sv.setAttribute('aria-pressed', on); sv.textContent = on ? 'Camera servo on' : 'Camera servo off';
  };
  [...kg.children].forEach((e, n) => e.onclick = () => { i = n; f = still ? T - 1 : 0; draw(); show(); }); sv.onclick = () => { on = !on; f = still ? T - 1 : 2.4 * S.fps; draw(); show(); };
  const show = () => {
    const R = on ? S.runs[i].servo : S.runs[i].pd, n = Math.min(T - 1, Math.floor(f)), a = R.q[n]; for (let j = 0; j < 7; j++) q[22 + j] = a[j]; bot.setQ(q); bot.tipWorld(p);
    const c = svg.querySelector('.pd'); c.setAttribute('cx', X(n)); c.setAttribute('cy', Y(R.err[n][0]));
    const late = n / S.fps > 1.8; gap.visible = lab.show = late; gap.geometry.setFromPoints([p, P]); lab.pos.copy(p); lab.text = `${R.err[n][1].toFixed(0)} mm off`;
  };
  draw(); show(); let auto = !still; sv.addEventListener('click', () => { auto = false; });
  v.tick = dt => { if (still) return; if (f < T - 1) { f += dt * S.fps; show(); } else if ((hold += dt) > 2) { hold = 0; f = 0; if (auto) { on = !on; draw(); } show(); } };

}
