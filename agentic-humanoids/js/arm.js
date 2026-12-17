// The recorded robot run next to its plan.
import { THREE, G1, View, loadModel, line, ball, frameAt, COL } from './g1.js?v=03a594e4';

const motions = () => fetch('assets/data/motions.json').then(r => r.json());

export async function replay(root) {
  const [model, M] = await Promise.all([loadModel(), motions()]), D = M.run, $ = s => root.querySelector(s);
  const v = new View($('.three'), { eye: [0.35, -1.75, 1.35], look: [0.18, -0.02, 0.9], fov: 32 });
  const plan = new G1(model, { color: COL.blue, opacity: 0.3, finger: M.tool }), real = new G1(model, { finger: M.tool });
  v.scene.add(plan, real);
  const [bx, by, bz] = D.box_extents, box = new THREE.Mesh(new THREE.BoxGeometry(bx, by, bz), new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.9 }));
  box.position.fromArray(D.box_center); box.rotation.z = D.box_yaw; v.scene.add(box);
  const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.08, 0.08), new THREE.MeshBasicMaterial({ color: 0xffffff })), pp = D.press_point; tag.position.set(pp[0] - 0.002, pp[1], pp[2]); tag.rotation.set(0, -Math.PI / 2, 0);
  const dot = ball(0.008, COL.red); dot.position.fromArray(pp); v.scene.add(tag, dot);
  const tab = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.3, 0.03), new THREE.MeshStandardMaterial({ color: 0xdfe2e5, roughness: 0.9 })); tab.position.set(D.table_edge_x + 0.35, -0.1, D.table_z - 0.015); v.scene.add(tab);
  const N = D.qm.length, i0 = 20, i1 = 200;
  v.scene.add(line(D.tip_r.slice(i0, i1), COL.blue, { width: 0.003 }), line(D.tip_m.slice(i0, i1), COL.dark, { width: 0.003 }));
  const lp = v.label('plan', D.tip_r[0], 'blue', 12, -26), lm = v.label('robot', D.tip_m[0], '', 12, 8);
  const svg = $('.err'), W = 800, H = 150, X = f => 44 + f / (N - 1) * (W - 56), Y = e => H - 24 - e / 130 * (H - 40);
  svg.innerHTML = [0, 50, 100].map(e => `<line x1="44" x2="${W - 12}" y1="${Y(e)}" y2="${Y(e)}" class="gl"/><text x="38" y="${Y(e) + 4}" text-anchor="end">${e}</text>`).join('')
    + `<text x="44" y="12">fingertip, plan vs robot (mm)</text><text x="${W - 12}" y="${H - 6}" text-anchor="end">${((N - 1) / D.fps).toFixed(0)} s</text><text x="44" y="${H - 6}">0 s</text>`
    + `<polyline class="cv" points="${D.tip_err_mm.map((e, i) => `${X(i).toFixed(1)},${Y(e).toFixed(1)}`).join(' ')}"/><line x1="${X(D.press)}" x2="${X(D.press)}" y1="20" y2="${H - 24}" class="pm"/><text class="red" x="${X(D.press) + 6}" y="30">press: ${D.tip_err_mm[D.press].toFixed(0)} mm off</text><line class="ph" y1="18" y2="${H - 24}"/><circle class="pd" r="4"/>`;
  const ph = svg.querySelector('.ph'), pd = svg.querySelector('.pd');
  let f = 0, play = true, hold = 0;
  const seek = e => { const r = svg.getBoundingClientRect(); f = Math.max(0, Math.min(N - 1.01, ((e.clientX - r.left) / r.width * W - 44) / (W - 56) * (N - 1))); play = false; $('.play').textContent = 'Play'; };
  let dn = false; svg.onpointerdown = e => { dn = true; svg.setPointerCapture(e.pointerId); seek(e); }; svg.onpointermove = e => dn && seek(e); svg.onpointerup = () => dn = false;
  $('.play').onclick = e => { play = !play; e.target.textContent = play ? 'Pause' : 'Play'; };
  v.tick = dt => {
    if (play) { if (f < D.press && f + dt * D.fps >= D.press) { f = D.press; hold = 1.2; } else if (hold > 0) hold -= dt; else f = (f + dt * D.fps) % (N - 1); }
    plan.setQ(frameAt(D.qr, f)).setRoot(frameAt(D.pr, f), frameAt(D.qr_root, f)); real.setQ(frameAt(D.qm, f)).setRoot(frameAt(D.pm, f), frameAt(D.qm_root, f));
    lp.pos.copy(plan.tipWorld()); lm.pos.copy(real.tipWorld());
    const x = X(f), e = D.tip_err_mm[Math.round(f)]; ph.setAttribute('x1', x); ph.setAttribute('x2', x); pd.setAttribute('cx', x); pd.setAttribute('cy', Y(e));
  };
}
