// Teaser and perception figure: one real head-camera frame (capture el21), its detections, and the press planned from it.
import { THREE, G1, View, loadModel, line, ball, axes, frameAt, COL } from './g1.js?v=14581d4a';

let data;
const load = () => data ??= Promise.all([
  loadModel(), fetch('assets/data/scene.json').then(r => r.json()), fetch('assets/data/cloud.bin').then(r => r.arrayBuffer()),
  fetch('assets/data/motions.json').then(r => r.json()),
]);

function cloud(S, buf, size = 1.6) {
  const n = S.n_points, mm = new Int16Array(buf, 0, n * 3), rgb = new Uint8Array(buf, n * 6, n * 3);
  const p = new Float32Array(n * 3), c = new Float32Array(n * 3);
  for (let i = 0; i < n * 3; i++) { p[i] = mm[i] / 1000; c[i] = Math.pow(Math.min(1, rgb[i] / 255 * 1.12), 2.2); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return { pts: new THREE.Points(g, new THREE.PointsMaterial({ size, sizeAttenuation: false, vertexColors: true })), p, n };
}

function frustum(S, depth = 0.3) {
  const T = S.T_world_cam, K = S.K, o = [T[0][3], T[1][3], T[2][3]];
  const at = (u, v) => { const c = [(u - K[0][2]) / K[0][0] * depth, (v - K[1][2]) / K[1][1] * depth, depth];
    return [0, 1, 2].map(i => T[i][0] * c[0] + T[i][1] * c[1] + T[i][2] * c[2] + T[i][3]); };
  const c = [at(0, 0), at(640, 0), at(640, 480), at(0, 480)], g = new THREE.Group();
  c.forEach((p, i) => { g.add(line([o, p], COL.grey)); g.add(line([p, c[(i + 1) % 4]], COL.grey)); });
  return g;
}
const origin = S => [S.T_world_cam[0][3], S.T_world_cam[1][3], S.T_world_cam[2][3]];

export async function hero(el, video) {
  const [model, S, buf, M] = await load();
  const v = new View(el, { eye: [-0.75, -1.75, 1.62], look: [0.14, -0.02, 0.9], fov: 28, night: true });
  const bot = new G1(model, { finger: M.tool, dark: 0x596068 });
  v.scene.add(bot);
  const dots = S.circles && cloud(S, buf, 2).pts; v.scene.add(dots);
  const fr = frustum(S); v.scene.add(fr);
  const b = S.button.p_world, ray = line([origin(S), b], 0x2fe08d, { width: 0.003 }), hit = ball(0.015, COL.red);
  hit.position.set(...b); v.scene.add(ray, hit);
  const E = M.elevator, path = [], pre = new G1(model, { finger: M.tool });
  for (let f = 14; f <= E.contact; f++) path.push(pre.setQ(E.q1[f]).setRoot(E.pos[f], E.quat[f]).tipWorld().clone());
  const tube = line(path, 0x2f6bff, { width: 0.0055 }), nIdx = tube.geometry.index.count; v.scene.add(tube);
  v.label('head camera', origin(S), '', -86, -22);
  const l2 = v.label('button', b, 'red', 14, -14), l3 = v.label('planned path', path[8], 'blue', 14, 6), l4 = v.label('error', b, 'red', -40, 14);
  // same stages as the video beside it: see, reach, stop 6 cm short and measure, press, back off
  const tips = E.q1.map((q, f) => bot.setQ(q).setRoot(E.pos[f], E.quat[f]).tipWorld().clone()), B = new THREE.Vector3(...b);
  let fs = E.contact; while (fs > 14 && tips[fs].distanceTo(B) < 0.06) fs--;
  const gap = line([[0, 0, 0], [0, 0, 1]], COL.red); v.scene.add(gap);
  const put = f => bot.setQ(frameAt(E.q1, f)).setRoot(frameAt(E.pos, f), frameAt(E.quat, f));
  const cl = x => Math.max(0, Math.min(1, x)), sm = x => { x = cl(x); return x * x * (3 - 2 * x); };
  v.ctl.autoRotate = true; v.ctl.autoRotateSpeed = 0.35;
  v.tick = () => {
    const t = video.currentTime;
    ray.visible = hit.visible = l2.show = t > 0.7; ray.material.transparent = true; ray.material.opacity = cl((t - 0.7) / 0.4);
    hit.scale.setScalar(1 + 1.6 * (1 - sm((t - 0.7) / 0.5)));
    tube.visible = l3.show = t > 1.1; tube.geometry.setDrawRange(0, Math.floor(nIdx * sm((t - 1.1) / 0.9) / 3) * 3);
    put(t < 1.8 ? 12 : t < 9 ? 12 + (fs - 12) * sm((t - 1.8) / 2.1) : t < 12.9 ? fs + (E.contact - fs) * sm((t - 9) / 0.9) : E.contact + 26 * sm((t - 12.9) / 1.4));
    gap.visible = l4.show = t > 4 && t < 9.6; l3.show &&= t < 4;
    if (gap.visible) { const q = bot.tipWorld(); gap.geometry.setFromPoints([q, B]); l4.pos.copy(q).lerp(B, 0.5); }
    if (v.ctl.autoRotate && Math.abs(v.ctl.getAzimuthalAngle() - hero.a0) > 0.42) v.ctl.autoRotateSpeed *= -1;
  };
  hero.a0 = v.ctl.getAzimuthalAngle();
  v.r.domElement.addEventListener('pointerdown', () => { v.ctl.autoRotate = false; });
}

export async function perception(root, still) {
  const [model, S, buf, M] = await load();
  const $ = s => root.querySelector(s), svg = $('svg'), B = S.button;
  const ns = 'http://www.w3.org/2000/svg';
  const mk = (n, a, t) => { const e = document.createElementNS(ns, n); for (const k in a) e.setAttribute(k, a[k]); if (t) e.textContent = t; svg.append(e); return e; };

  // 3D side
  const v = new View($('.three'), { eye: [-0.85, -1.25, 1.75], look: [0.2, -0.04, 1.0], fov: 32 });
  const bot = new G1(model, { finger: M.tool }).setQ(S.robot.q).setRoot(S.robot.pos, S.robot.quat);
  const C = cloud(S, buf, 1.8); v.scene.add(bot, C.pts, frustum(S));
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.95), new THREE.MeshBasicMaterial({ color: COL.green, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }));
  const tri = new THREE.Group(); v.scene.add(plane, tri);
  const geo = new THREE.Group(); v.scene.add(geo);
  const T = S.T_world_cam, root_T = (() => { const m = new THREE.Matrix4().makeRotationFromQuaternion(bot.nodes[0].quaternion).setPosition(bot.nodes[0].position).elements; return [0, 1, 2].map(r => [m[r], m[r + 4], m[r + 8], m[r + 12]]); })();
  const ray = line([origin(S), B.p_world], COL.green, { width: 0.0025 }), hit = ball(0.012, COL.red); hit.position.set(...B.p_world);
  const n = B.normal_w, nrm = line([B.p_world, B.p_world.map((x, i) => x + 0.16 * n[i])], COL.red, { width: 0.003 });
  geo.add(ray, hit, nrm, axes(T, 0.1), axes(root_T, 0.14));
  const labs = [v.label('camera frame', origin(S), '', -96, -14), v.label('pelvis frame', S.robot.pos, '', -90, 0), v.label('p', B.p_world, 'red', 10, -12), v.label('wall normal', B.p_world.map((x, i) => x + 0.16 * n[i]), 'red', -60, 8)];

  // least squares on the real cloud: the points whose pixel falls in the ring around the button, added a few at a time
  const ring = []; { const [a, b] = B.ring_px, K = S.K;
    for (let i = 0; i < C.n; i++) { const q = [0, 1, 2].map(k => C.p[3 * i + k] - T[k][3]), c = [0, 1, 2].map(k => T[0][k] * q[0] + T[1][k] * q[1] + T[2][k] * q[2]);
      const s = Math.hypot(K[0][0] * c[0] / c[2] + K[0][2] - B.px[0], K[1][1] * c[1] / c[2] + K[1][2] - B.px[1]); if (c[2] > 0 && s >= a && s <= b) ring.push(new THREE.Vector3(C.p[3 * i], C.p[3 * i + 1], C.p[3 * i + 2])); } }
  ring.sort(() => Math.random() - 0.5);
  const dots = new THREE.Points(new THREE.BufferGeometry().setFromPoints(ring), new THREE.PointsMaterial({ color: COL.green, size: 4, sizeAttenuation: false })); tri.add(dots);
  let R = null;
  const reset = () => { R = { k: 0, wait: 0 }; dots.geometry.setDrawRange(0, 0); };
  const fit = () => {
    const N = Math.min(ring.length, Math.round(4 * 2 ** R.k++)), P = ring.slice(0, N), c = P.reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(N);
    let xx = 1e-10, xy = 0, xz = 0, yy = 1e-10, yz = 0, zz = 1e-10;
    for (const p of P) { const x = p.x - c.x, y = p.y - c.y, z = p.z - c.z; xx += x * x; xy += x * y; xz += x * z; yy += y * y; yz += y * z; zz += z * z; }
    // the normal is the direction the points spread the least: the smallest singular vector, by inverse iteration
    const A = new THREE.Matrix3().set(xx, xy, xz, xy, yy, yz, xz, yz, zz).invert(), m = new THREE.Vector3(...n);
    for (let i = 0; i < 12; i++) m.applyMatrix3(A).normalize();
    const mid = new THREE.Vector3(0.45, 0, 0.75); mid.addScaledVector(m, m.dot(c) - m.dot(mid)); plane.position.copy(mid); plane.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), m);
    dots.geometry.setDrawRange(0, N); R.done = N === ring.length;
    $('.note').innerHTML = `Least squares on ${N} of ${ring.length} points${R.done ? '. <button class="again">Run again</button>' : ''}`;
  };
  root.addEventListener('click', e => { if (e.target.matches('.again')) reset(); });

  const alive = S.circles.filter(c => !c.why).length;
  const [u, vv, rr] = B.px, fx = (a, k = 3) => a.map(x => (x < 0 ? '' : '\\phantom{-}') + x.toFixed(k)).join('\\\\');
  const steps = [
    { name: 'Look', cap: 'We start with one color image and one depth image from the robot\'s head. The camera points 48° down, so the button barely makes it into view.', tex: 'I(u,v)\\in\\{0..255\\}^3,\\quad d(u,v)\\ \\text{in metres}' },
    { name: 'Find the panel', cap: 'The panel has a red-brown frame, so we keep only the pixels with that hue, saturation and value. We draw a hull around them and ignore everything outside it.', tex: '\\begin{aligned}&h\\in[0,10]\\cup[170,180]\\\\&s>120,\\quad v>60\\end{aligned}' },
    { name: 'Find the button', cap: `A button is a circle, so how big should it look? With the pinhole model, something D wide at distance d is fD/d pixels across, and its radius is half of that. We search for circles 1.5 to 7 cm wide and get ${S.circles.length}. We throw out the ones off the panel, cut by the image edge or with a weak rim (grey). The ${alive} left are all on the same button (green).`, tex: 'r_{px}\\in\\Big[\\tfrac{f\\,D_{\\min}}{2\\,d_{\\max}},\\ \\tfrac{f\\,D_{\\max}}{2\\,d_{\\min}}\\Big]' },
    { name: 'Fit the wall', cap: `The button is shiny metal, so its depth is unreliable. The wall around it is fine, so we fit a plane to that instead. We take only the ring of points around the button, and least squares gives the plane that is closest to all of them. The points are ${B.plane_rms_mm} mm off it on average (RMS).`, tex: '\\min_{\\|n\\|=1,\\,c}\\ \\sum_{i\\in\\text{ring}}\\big(n^{\\top}p_i-c\\big)^2' },
    { name: 'Get a 3D point', cap: 'Each pixel is a ray from the camera. We follow the button\'s ray until it hits the wall, which gives a 3D point. Then we multiply the transforms from camera to torso to pelvis, using the measured joint angles. The wall\'s normal tells us which way to push.', tex: `\\begin{aligned}&p_c=d\\,K^{-1}\\begin{bmatrix}u\\\\v\\\\1\\end{bmatrix}=\\begin{bmatrix}${fx(B.p_cam)}\\end{bmatrix}\\\\[8pt] &p_b=g_{bt}(\\theta)\\,g_{tc}\\,p_c\\end{aligned}` },
  ];
  const col = $('.stepcol');
  const blocks = steps.map((s, i) => {
    const d = document.createElement('div'); d.className = 'step'; d.dataset.i = i;
    d.innerHTML = `<button><span>${i + 1}</span>${s.name}</button><div class="body"><div><p>${s.cap}</p><div class="eq"></div></div></div>`; col.append(d);
    katex.render(s.tex, d.querySelector('.eq'), { displayMode: true, throwOnError: false });
    return d;
  });
  let cur = -1;
  // steps advance by themselves while on screen, until the reader picks one
  let auto = !still, seen = false, left = 0;
  const DUR = [6, 6.5, 9, 13, 10];
  new IntersectionObserver(e => { seen = e.at(-1).isIntersecting; }, { threshold: 0.35 }).observe(root);
  blocks.forEach((d, i) => { d.querySelector('button').onclick = () => { auto = false; col.classList.remove('auto'); go(i); }; });
  root.addEventListener('pointerdown', () => { auto = false; col.classList.remove('auto'); });
  if (auto) { col.classList.add('auto'); setInterval(() => { if (auto && seen && !document.hidden && (left -= 0.25) < 0) go((cur + 1) % steps.length); }, 250); }
  function go(i) {
    cur = i; left = DUR[i]; reset();
    blocks.forEach((b, k) => { b.classList.toggle('on', k === i); b.style.setProperty('--d', DUR[k] + 's'); b.querySelector('button').setAttribute('aria-expanded', k === i); });
    $('.mask').style.opacity = i === 1 ? 0.75 : 0;
    $('.note').innerHTML = ''; plane.visible = tri.visible = i === 3; plane.visible &&= true;
    geo.visible = i === 4; labs.forEach(l => l.show = i === 4);
    svg.replaceChildren();
    if (i === 1 || i === 2) mk('polygon', { points: S.hull.map(p => p.join(',')).join(' '), class: i === 1 ? 'hull' : 'hull faint' });
    if (i === 2) {
      [...S.circles].sort((a, b) => !a.why - !b.why).forEach(c => { const e = mk('circle', { cx: c.c[0], cy: c.c[1], r: c.c[2], class: c.why ? 'no' : 'yes' }); const t = document.createElementNS(ns, 'title'); t.textContent = c.why || 'passes every check'; e.append(t); });
      mk('text', { x: 32, y: 88, class: 'ann' }, 'sign: outside the panel');
      mk('text', { x: 452, y: 150, class: 'ann green' }, 'button');
    }
    if (i === 3) { const [a, b] = B.ring_px; mk('circle', { cx: u, cy: vv, r: (a + b) / 2, class: 'ring', 'stroke-width': b - a }); mk('text', { x: u - 236, y: vv + 92, class: 'ann green' }, 'pixels used for the plane'); }
    if (i === 4) {
      mk('circle', { cx: u, cy: vv, r: rr, class: 'yes thick' }); mk('path', { d: `M${u - 9} ${vv}h18M${u} ${vv - 9}v18`, class: 'cross' });
      mk('text', { x: u - 214, y: vv + 8, class: 'ann red' }, `(u, v) = (${u}, ${vv})`);
      $('.note').innerHTML = `Button at <b>${B.p_world.map(x => x.toFixed(3)).join(', ')} m</b> (ahead, left, up from the feet), ${(B.diameter_m * 100).toFixed(1)} cm wide`;
    }
  }
  v.tick = dt => { if (cur === 3 && !R.done) { R.wait -= dt; if (R.wait < 0) { fit(); R.wait = 0.5; } } };
  go(0);
}
