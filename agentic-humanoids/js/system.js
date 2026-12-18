// The system as a film: one packet runs through the pipeline, then around the camera loop, then presses.
const X = [0, 253, 506, 759], W = 200, H = 112, Y = [34, 262];
const N0 = {
  agent: [0, 0, 'Agent', 'picks skills and target', 1], see: [1, 0, 'Perception', 'HSV, Hough, SVD, SE(3)', 1], dream: [2, 0, 'DreamControl', 'prompt and point to motion', 0], ik: [3, 0, 'Trajectory IK', 'Jacobian, damped least squares', 1],
  sonic: [3, 1, 'SONIC', 'balance and joints, 50 Hz', 0], g1: [2, 1, 'Unitree G1', '29 motors, encoders, camera', 0], servo: [1, 1, 'Visual servo', 'fingertip feedback, gain 0.6', 1], ground: [0, 1, 'Re-grounding', 'measured pelvis, g⁻¹p', 1],
};
const mid = Y[0] + H / 2, low = Y[1] + H / 2;
const E = {
  a: [`M${X[0] + W} ${mid}H${X[1]}`, 'skills'], b: [`M${X[1] + W} ${mid}H${X[2]}`, 'p, n'], c: [`M${X[2] + W} ${mid}H${X[3]}`, 'motion'],
  d: [`M${X[3] + 140} ${Y[0] + H + 46}V${Y[1]}`, 'q(t)'], e: [`M${X[3]} ${low}H${X[2] + W}`, 'torque'], f: [`M${X[2]} ${low}H${X[1] + W}`, 'image'],
  g: [`M${X[1] + 130} ${Y[1]}V228H${X[3] + 60}V${Y[0] + H + 46}`, 'error', 1], h: [`M${X[1]} ${low}H${X[0] + W}`, 'pose', 1], i: [`M${X[0] + 100} ${Y[1]}V210H${X[1] + 70}V${Y[0] + H + 46}`, 'g', 1],
};
const FILM0 = [['agent', 'a', 'One sentence and one camera image go in.'], ['see', 'b', 'Our perception skills, in the order the agent picked, turn the image into a 3D point and a wall normal.'], ['dream', 'c', 'A pretrained model proposes a human-like reach. It misses.'], ['ik', 'd', 'Our IK bends that reach onto the button.'],
  ['sonic', 'e', 'A pretrained controller keeps the robot standing and tracks the joints.'], ['g1', 'f', 'The hand still stops short, so the robot checks again.'], ['servo', 'g', 'Our servo measures where the fingertip is compared to the button.'], ['ik', 'd', 'The rest of the motion shifts by that error.'], ['sonic', 'e', 'Same controller, better target.'], ['g1', null, 'Pressed.']];

// after the first pass: the saved perception chain runs first, and the agent gets its 3D point (as in our slides)
const AFTER = {
  N: { ...N0, see: [0, 0, 'Perception', 'the saved chain, no language model', 1], agent: [1, 0, 'Agent', 'gets the sentence and 3D point', 1] },
  E: { a: 'p, n', b: 'skill, p, n' },
  FILM: [['see', 'a', 'A new image goes through the saved chain. No language model here.'], ['agent', 'b', 'Claude reads the sentence, gets the 3D point and picks the motion.'], ...FILM0.slice(2)],
};

export function system(s, cap, still, seen, after) {
  const N = after ? AFTER.N : N0, FILM = after ? AFTER.FILM : FILM0, id = after ? 'd-' : 'c-', name = k => after && AFTER.E[k] || E[k][1];
  const E2 = after ? { ...E, i: [`M${X[0] + 60} ${Y[1]}V${Y[0] + H + 46}`, 'g', 1] } : E;
  s.innerHTML = `<defs>${Object.keys(N).map(k => `<clipPath id="${id}${k}"><rect x="${X[N[k][0]]}" y="${Y[N[k][1]]}" width="${W}" height="${H}"/></clipPath>`).join('')}</defs>
    <text class="t" x="0" y="18" font-weight="600">Sensing</text><text class="t" x="${X[after ? 1 : 2]}" y="18" font-weight="600">Planning</text><text class="t" x="${X[2]}" y="${Y[1] + H + 74}" font-weight="600">Actuation and hardware</text><text class="t" x="0" y="${Y[1] + H + 74}" font-weight="600">Feedback</text>`
    + Object.entries(E2).map(([k, [d, , fb]]) => `<path class="wire ${fb ? 'fb' : ''}" data-e="${k}" d="${d}"/>`).join('')
    + Object.entries(N).map(([k, [c, r, t, sub, ours]]) => `<g class="node ${ours ? 'own' : 'pre'}" data-n="${k}"><image href="assets/img/n_${k}.jpg" x="${X[c]}" y="${Y[r]}" width="${W}" height="${H}" preserveAspectRatio="xMidYMid slice" clip-path="url(#${id}${k})"/><rect x="${X[c]}" y="${Y[r]}" width="${W}" height="${H}"/><text class="t" x="${X[c]}" y="${Y[r] + H + 20}">${t}</text><text x="${X[c]}" y="${Y[r] + H + 38}">${sub}</text></g>`).join('')
    + `<circle class="ping" r="0" cx="${X[2] + 100}" cy="${low}"/><g class="pk"><circle r="7"/><text y="-13" text-anchor="middle"></text></g>`;
  const $ = q => s.querySelector(q), pk = $('.pk'), lab = pk.querySelector('text'), ping = $('.ping');
  const node = k => $(`[data-n=${k}]`), wire = k => $(`[data-e=${k}]`);
  // Click (or Enter on) a stage to freeze the film there; click it again to play on.
  s.querySelectorAll('.node').forEach(g => { g.setAttribute('tabindex', '0'); g.setAttribute('role', 'button'); g.setAttribute('aria-label', `${g.dataset.n}: freeze here`); });
  const pick = f => { s.addEventListener('click', e => { const g = e.target.closest('.node'); if (g) f(g.dataset.n); }); s.addEventListener('keydown', e => { const g = e.target.closest('.node'); if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); f(g.dataset.n); } }); };
  if (still) {
    pk.remove(); cap.textContent = 'One pass through the pipeline, then around the feedback loop.';
    pick(k => { const f = FILM.find(x => x[0] === k); s.querySelectorAll('.now').forEach(x => x.classList.remove('now')); node(k).classList.add('now', 'lit'); cap.textContent = f[2]; });
    return;
  }
  s.classList.add('film');
  const DWELL = 1150, MOVE = 700, T = FILM.map(f => f[1] ? DWELL + MOVE : 2600), total = T.reduce((a, b) => a + b, 0);
  const io = v => v < .5 ? 4 * v * v * v : 1 - (-2 * v + 2) ** 3 / 2;
  // stages the film never stops at still get a caption when frozen
  const EXTRA = { ground: 'SONIC does not hold the root where the motion says, so we re-plan the reach from the pelvis pose the robot actually measured (g⁻¹p).' };
  const HINT = ' (paused: click it again to play)';
  let vis = false, last = 0, t = 0, cur = -1, paused = false, fk = null;
  const run = now => {
    if (!vis || paused) return;
    t = (t + Math.min(60, now - last)) % total; last = now; draw();
    requestAnimationFrame(run);
  };
  const draw = () => {
    let i = 0, u = t; while (u > T[i]) u -= T[i++];
    const [n, e, words] = FILM[i];
    if (i !== cur) {
      if (i === 0) s.querySelectorAll('.lit').forEach(x => x.classList.remove('lit'));
      cur = i; s.querySelectorAll('.now').forEach(x => x.classList.remove('now')); node(n).classList.add('now', 'lit'); cap.textContent = words + (paused ? HINT : '');
    }
    const m = (u - DWELL) / MOVE;
    pk.style.opacity = e && m > 0 ? 1 : 0;
    if (e && m > 0) { const w = wire(e), p = w.getPointAtLength(w.getTotalLength() * io(m)); w.classList.add('lit'); pk.setAttribute('transform', `translate(${p.x} ${p.y})`); lab.textContent = name(e); }
    const r = e ? 0 : Math.min(1, u / 900); ping.setAttribute('r', 30 + 70 * r); ping.style.opacity = e ? 0 : 1 - r;
  };
  pick(k => {
    if (paused && fk === k) { paused = false; fk = null; cur = -1; s.classList.remove('frozen'); cap.textContent = cap.textContent.replace(HINT, ''); last = performance.now(); if (vis) requestAnimationFrame(run); return; }
    paused = true; fk = k; cur = -1; s.classList.add('frozen');
    const i = FILM.findIndex(f => f[0] === k);
    s.querySelectorAll('.lit, .now').forEach(x => x.classList.remove('lit', 'now'));
    if (i < 0) { node(k).classList.add('now', 'lit'); pk.style.opacity = 0; ping.style.opacity = 0; cap.textContent = (EXTRA[k] || '') + HINT; return; }
    FILM.slice(0, i).forEach(([n, e]) => { node(n).classList.add('lit'); if (e) wire(e).classList.add('lit'); });
    t = T.slice(0, i).reduce((a, b) => a + b, 0) + (FILM[i][1] ? DWELL * .5 : 450);
    draw();
  });
  seen(s, v => { vis = v; if (v) { last = performance.now(); requestAnimationFrame(run); } });
}
