import { hero, perception } from './elevator.js?v=ea4ba176';
import { replay } from './arm.js?v=ea4ba176';
import { exponentials, wall, sag } from './course.js?v=ea4ba176';
import { system } from './system.js?v=ea4ba176';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const when = (el, f, margin = '0px') => { const o = new IntersectionObserver(e => { if (e[0].isIntersecting) { o.disconnect(); f(); } }, { rootMargin: margin }); o.observe(el); };
const ease = u => 1 - Math.pow(1 - u, 4);
// one shared tween; jumps to the end when the reader prefers less motion
const tween = (ms, f, done) => { if (still) { f(1); done?.(); return; } const t0 = performance.now(); const s = t => { const u = Math.max(0, Math.min(1, (t - t0) / ms)); f(ease(u)); u < 1 ? requestAnimationFrame(s) : done?.(); }; requestAnimationFrame(s); };

$$('[data-m]').forEach(e => katex.render(e.dataset.m, e, { throwOnError: false }));
$$('[data-tex]').forEach(e => katex.render(e.dataset.tex, e, { displayMode: true, throwOnError: false }));

// 3D figures load just before they are needed
hero($('#hero3d'), $('#press video'));
[['#percep', perception], ['#run', replay], ['#poe', exponentials], ['#wall', wall], ['#sag', sag]].forEach(([s, f]) => when($(s), () => f($(s), still), '900px'));

// videos play only while visible
const vio = new IntersectionObserver(es => es.forEach(e => e.isIntersecting && !still ? e.target.play().catch(() => {}) : e.target.pause()), { threshold: 0.25 });
const watch = v => { v.preload = 'none'; vio.observe(v); if (still) v.controls = true; };
$$('video[data-auto]').forEach(watch);

// teaser: the video clock drives the stage bar, the tracked overlay and (in elevator.js) the 3D robot
fetch('assets/data/press_track.json').then(r => r.json()).then(K => {
  const box = $('#press'), v = $('video', box), note = $('.note3', box), o = $('svg', box), bar = $('#phases'), P = [
    [0, 1.8, 'See', 'finds the button', 'g'], [1.8, 3.9, 'Reach', 'generated motion, corrected by our IK', 'b'],
    [3.9, 9, 'Measure', 'stops short and looks at its own fingertip', 'r'], [9, 12.9, 'Press', 'pushes along the wall normal', 'b'], [12.9, 14.4, 'Retract', 'backs away', 'k']];
  const bs = P.map(([a, b, n]) => { const e = document.createElement('button'); e.textContent = n; e.style.flex = `${Math.max(b - a, 1.6)} 1 0`; e.innerHTML += '<i></i>'; e.onclick = () => { v.currentTime = a + 0.02; v.play(); }; bar.append(e); return e; });
  o.innerHTML = '<line class="sight"/><polyline class="trail"/><line class="gap"/><circle class="btn2"/><circle class="rip"/><circle class="tip"/>';
  const [sight, trail, gap, btn, rip, tip] = o.children, set = (e, a) => { for (const k in a) e.setAttribute(k, a[k]); }, cl = x => Math.max(0, Math.min(1, x)), out = x => 1 - (1 - cl(x)) ** 4;
  // show the same crop of the 720 x 1280 frame as the video's object-fit: cover
  const crop = () => { const w = box.clientWidth, h = box.clientHeight, s = Math.max(w / 720, h / 1280), a = w / s, b = h / s; o.setAttribute('viewBox', `${(720 - a) / 2} ${(1280 - b) * 0.42} ${a} ${b}`); };
  new ResizeObserver(crop).observe(box); crop();
  let k = -1;
  const upd = () => {
    const t = v.currentTime, i = Math.max(0, P.findIndex(p => t < p[1])), f = Math.min(K.tip.length - 1, Math.round(t * K.fps)), [bx, by] = K.button[f], [tx, ty] = K.tip[f];
    if (i !== k) { k = i; note.textContent = P[i][3]; box.dataset.c = P[i][4]; bs.forEach((b, j) => b.classList.toggle('on', j === i)); }
    bs.forEach((b, j) => b.lastChild.style.transform = `scaleX(${j < i ? 1 : j > i ? 0 : (t - P[i][0]) / (P[i][1] - P[i][0])})`);
    const s = out((t - 0.3) / 0.7); // the ring closes in on the button
    set(btn, { cx: bx, cy: by, r: 190 - 162 * s, opacity: cl((t - 0.2) / 0.2) }); btn.classList.toggle('hit', t > 9.6 && t < 12.9);
    const d = out((t - 0.7) / 0.5), hx = 213, hy = 368; set(sight, { x1: hx, y1: hy, x2: hx + (bx - hx) * d, y2: hy + (by - hy) * d, opacity: t < 0.7 ? 0 : 1 - cl((t - 1.7) / 0.4) });
    const a = 46, pts = []; for (let j = a; j <= Math.min(f, 135); j += 2) pts.push(`${K.tip[j][0] + bx - K.button[j][0]},${K.tip[j][1] + by - K.button[j][1]}`);
    set(trail, { points: pts.join(' '), opacity: 1 - cl((t - 5) / 0.8) });
    const on = t > 1.5; set(tip, { cx: tx, cy: ty, r: on ? 8 : 0 });
    const m = t > 4 && t < 9.4; set(gap, { x1: tx, y1: ty, x2: bx, y2: by, opacity: m ? 1 : 0 });
    const w = t < 9.4 ? ((t * 0.9) % 1) : cl((t - 9.6) / 0.9), show = m || (t > 9.6 && t < 10.5); set(rip, { cx: m ? tx : bx, cy: m ? ty : by, r: (m ? 8 : 28) + (m ? 34 : 110) * w, opacity: show ? 1 - w : 0 });
    requestAnimationFrame(upd);
  };
  upd(); if (still) { v.pause(); v.controls = true; }
});

// miss distances, to scale
{
  const s = $('#scale'), k = 0.98, cy = 118, D = [[105, 'other trackers [1]', '80 to 130 mm', 'g'], [81, 'generated motion', '81 mm', 'g'], [0.01, 'our IK, on paper', '1 mm', 'b'], [75.3, 'robot follows it', '75 mm', 'g'], [26.8, 'with our servo', '27 mm', 'b']], X = [103, 305, 480, 655, 850];
  s.innerHTML = D.map(([r, n, t, c], i) => `<circle class="miss ${c}" cx="${X[i]}" cy="${cy}" r="0" data-r="${r * k}"/><circle class="bt" cx="${X[i]}" cy="${cy}" r="${15 * k}"/><text class="t" text-anchor="middle" x="${X[i]}" y="252">${n}</text><text class="num" text-anchor="middle" x="${X[i]}" y="284">${t}</text>`).join('')
    + `<text x="${X[2]}" y="88" text-anchor="middle" class="red">button, 30 mm</text>`;
  when(s, () => $$('.miss', s).forEach((c, i) => setTimeout(() => tween(900, u => c.setAttribute('r', c.dataset.r * u)), i * 260)), '-120px');
}

// the same quantity follows the reader down the page: the miss at this point of the story, to scale with the button
{
  const a = $('#miss'), c = $('.m', a), b = $('b', a), w = $('span', a), H = $$('[data-miss]'), bands = $$('.ink'); let cur = null, r = 0;
  const upd = () => {
    const y = innerHeight * 0.5, h = H.filter(e => e.getBoundingClientRect().top < y).pop(), box = a.getBoundingClientRect(), my = box.top + box.height / 2;
    a.classList.toggle('show', !!h); $('nav').classList.toggle('show', $('#top').getBoundingClientRect().bottom < 110); a.classList.toggle('inv', bands.some(e => { const q = e.getBoundingClientRect(); return q.top < my && q.bottom > my; }));
    if (h && h !== cur) { const v = +h.dataset.miss, r0 = r; cur = h; w.textContent = h.dataset.what; tween(700, u => { r = r0 + (v - r0) * u; c.setAttribute('r', r * 0.733); b.textContent = `${Math.round(r)} mm`; }); }
  };
  addEventListener('scroll', upd, { passive: true }); upd();
}

const seen = (el, f) => new IntersectionObserver(e => f(e[0].isIntersecting), { rootMargin: '-60px' }).observe(el);
system($('#sys'), $('#syscap'), still, seen);

// repeatability
fetch('assets/data/stats.json').then(r => r.json()).then(S => {
  const s = $('#repeat'), Y = z => 150 - (z - 0.99) / 0.095 * 130, C = S.captures, X = i => 70 + i * 31;
  s.innerHTML = [1, 1.02, 1.04, 1.06, 1.08].map(z => `<line class="gl" x1="54" x2="790" y1="${Y(z)}" y2="${Y(z)}"/><text x="46" y="${Y(z) + 4}" text-anchor="end">${z.toFixed(2)}</text>`).join('')
    + `<text x="54" y="12">height above the floor (m)</text><line x1="54" x2="790" y1="${Y(S.height_mean_m)}" y2="${Y(S.height_mean_m)}" stroke="var(--green)" stroke-dasharray="5 4"/><text x="54" y="182">captures, in order</text><text class="red" x="${X(0) + 60}" y="${Y(1.0641) + 5}">poster, wrong circle</text>`
    + C.map((c, i) => `<circle cx="${X(i)}" cy="${Y(c.z)}" r="5.5" fill="${c.poster ? '#fff' : 'var(--green)'}" stroke="${c.poster ? 'var(--red)' : 'var(--green)'}" stroke-width="2"><title>${c.run}: ${c.z.toFixed(3)} m</title></circle>`).join('');
});

// success rates
{
  const s = $('#bars'), R = [['Walk up and press, no corrections', 0], ['Measure where we stopped, then plan the reach again', 26], ['Also check the hand and correct it before pressing', 48]], w = 640;
  s.innerHTML = R.map(([n, k], i) => { const y = i * 84; return `<text class="lab" x="0" y="${y + 20}">${n}</text><rect class="track" x="0" y="${y + 32}" width="${w}" height="30"/><rect class="bar ${i === 2 ? 'hi' : ''}" x="0" y="${y + 32}" height="30" width="0" data-w="${k / 70 * w}"/><text class="num" x="${w + 18}" y="${y + 56}">${k} / 70</text>`; }).join('');
  when(s, () => $$('.bar', s).forEach((b, i) => setTimeout(() => tween(800, u => b.setAttribute('width', b.dataset.w * u)), i * 90)), '-100px');
}

// agent: on the first pass Claude orders our skills, afterwards the same chain runs alone
{
  const f = $('#agentfig'), L = ['HSV threshold', 'Convex hull', 'Circle fit', 'Least squares', 'Deprojection', 'RANSAC', 'AprilTag', 'Grounding DINO', 'SAM', 'LiDAR'], N = ['red frame', 'panel', 'button', 'wall around the button', '3D point'], IM = [1, 2, 3, 5, 6];
  const lib = $('.lib', f), strip = $('.strip', f), foot = $('.foot2', f), after = $('#sysafter'); let drawn = false;
  lib.innerHTML = L.map((n, i) => `<span class="sk">${n}${i < 5 ? `<sup>${i + 1}</sup>` : ''}</span>`).join(' ');
  strip.innerHTML = N.map((n, i) => `<div><img src="assets/img/s${IM[i]}.jpg" alt="Output of step ${i + 1}: ${n}" loading="lazy"><span>${i + 1} ${n}</span></div>`).join('');
  const [b1, b2] = $$('button', f), sk = $$('.sk', f), im = $$('.strip > div', f); let tm = [];
  const at = (t, g) => tm.push(setTimeout(g, still ? 0 : t));
  const mode = first => {
    tm.forEach(clearTimeout); tm = []; b1.setAttribute('aria-pressed', first); b2.setAttribute('aria-pressed', !first); f.classList.toggle('frozen', !first); after.hidden = first;
    if (first) {
      [...sk, ...im].forEach(e => e.classList.remove('on', 'hot')); foot.textContent = 'Claude looks at one camera image and picks from our library.';
      for (let i = 0; i < 5; i++) { at(700 + i * 520, () => sk[i].classList.add('on')); at(950 + i * 520, () => im[i].classList.add('on')); }
      at(3800, () => { foot.textContent = 'The chain is saved.'; });
    } else {
      im.forEach(e => e.classList.add('on')); foot.textContent = 'The five steps above are now fixed, and they run before the agent.'; if (!drawn) { drawn = true; system($('svg', after), $('p', after), still, seen, true); }
      const lap = () => { for (let i = 0; i < 5; i++) at(i * 130, () => im.forEach((e, j) => e.classList.toggle('hot', i === j))); at(1300, () => im.forEach(e => e.classList.remove('hot'))); at(2000, lap); };
      if (!still) lap();
    }
  };
  b1.onclick = () => mode(true); b2.onclick = () => mode(false); when(f, () => mode(true), '-160px');
}

// every command: what Claude is given and what it answered (from the run logs)
{
  const f = $('#llm'), tabs = $('.steps', f), gin = $('.give', f), out = $('.out', f);
  const K = {
    press_button_stand: 'Stand in place and press a nearby wall button (about 0.35 to 0.45 m in front) with the right hand.',
    press_button: 'Walk up to a wall button (about 1.4 to 1.8 m ahead) and press it with the right hand.',
    walk_to: 'Walk (forward/back/sideways, same heading) until the object is in reach of the next skill. Put it before a skill whose object is out of reach (scene graph reachable=false).',
    play_motion: 'Play one of the shipped whole-body example clips (dance, macarena, squat, lunge, kick, one-leg jump, walk in a circle) from a standing start; no object, chosen by clip name.',
  };
  const R = ['You never output coordinates; numeric targets are measured by perception.', 'If more than one scene object matches the instruction and nothing in it separates them, call ask_clarification; never guess.', 'If the instruction names something that no catalogue skill or scene object can satisfy, call report_infeasible.', 'List every assumption you make in the assumptions field.'];
  const sim = ['press_button', 'press_button_stand', 'play_motion'], btn = ['button_1', 'button, 1.57 m ahead'];
  const C = [
    { t: 'press the elevator button', w: 'real robot', k: ['press_button_stand'], x: ' This skill includes <a href="#servo">visual servoing</a>.', o: ['elevator_button', 'button, 0.63 m away'], a: [['press_button_stand', 'elevator_button']], s: 'The elevator button is the only object, and press_button_stand presses a nearby object with the right hand, so one step is enough.', l: 'Its reason, in short', n: 'It answered in 3.8 seconds.' },
    { t: 'touch the red-orange object on the table', w: 'real robot', k: ['press_button_stand', 'walk_to'], o: ['box_1', 'red box, 0.56 m away, not reachable'], r: 'If walk_to is enabled and the object’s reachable is false, put a walk_to step on that object before the skill.', a: [['walk_to', 'box_1'], ['press_button_stand', 'box_1']], q: 'box_1 is the only red box and is out of reach, so the robot walks to it and then touches it with its right hand.', n: 'We only said “touch.” It added the walk because the box was out of reach.' },
    { t: 'press the button and then dance', w: 'simulation', k: sim, o: btn, a: [['press_button', 'button_1'], ['play_motion', 'dance_in_da_party_001']], q: '‘Dance’ with no style specified means the default freestyle party dance clip, unmirrored.', l: 'One of its assumptions', n: 'Two skills, in the order we asked for. Both worked.' },
    { t: 'do the moonwalk', w: 'simulation', k: sim, o: btn, a: [], n: 'We have no skill for this, so it turned it down and the robot did not move.' },
  ];
  tabs.innerHTML = C.map(c => `<button>${c.t}</button>`).join('');
  const bs = $$('button', tabs);
  const show = i => {
    const c = C[i], used = c.a.map(x => x[0]);
    bs.forEach((b, j) => b.setAttribute('aria-pressed', i === j));
    gin.innerHTML = `<h5>What we give it</h5><dl><dt>Command</dt><dd><span class="typed">“${c.t}”</span></dd><dt>Skills</dt><dd>${c.k.map(k => `<p class="${used.includes(k) ? 'use' : ''}"><code>${k}</code> ${K[k]}${c.x || ''}</p>`).join('')}</dd><dt>Scene</dt><dd><p><code>${c.o[0]}</code> ${c.o[1]}</p></dd><dt>Rules</dt><dd>${[...(c.r ? [c.r] : []), ...R].map(x => `<p>${x}</p>`).join('')}</dd></dl>`;
    out.innerHTML = `<h5>What it answers <span>${c.w}</span></h5>${c.a.length ? `<ol>${c.a.map(([s, o]) => `<li><code>${s}</code><span>on</span><code>${o}</code></li>`).join('')}</ol>` : '<p class="no">No plan</p>'}${c.q || c.s ? `<p class="lb">${c.l || 'Its reason'}</p><blockquote>${c.q ? `“${c.q}”` : c.s}</blockquote>` : ''}<p class="after">${c.n}</p>`;
    if (!still) $$('li, blockquote, .after, .no', out).forEach((e, n) => e.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 320, delay: 160 * n, fill: 'backwards', easing: 'ease-out' }));
  };
  bs.forEach((b, i) => { b.onclick = () => show(i); }); show(0);
}

// ankle torque = m g d
{
  const r = $('#lean'), s = $('svg', r), i = $('input', r), m = 35.1, draw = () => {
    const d = i.value / 100, T = m * 9.81 * d, gx = 120, gy = 262, hx = gx + d * 900, hy = 108, hot = T > 32;
    s.innerHTML = `<line x1="10" x2="350" y1="${gy}" y2="${gy}" stroke="#70767d"/><path d="M${gx - 22} ${gy}h74l-10 -12h-44z" fill="#8a9097"/><path d="M${gx} ${gy - 12}L${hx} ${hy}" stroke="#8a9097" stroke-width="16" stroke-linecap="round"/><circle cx="${hx}" cy="${hy}" r="21" fill="#b9bec4"/><circle cx="${gx}" cy="${gy - 12}" r="7" fill="${hot ? 'var(--red)' : 'var(--blue)'}"/>
    <path d="M${hx} ${hy}V${gy - 4}" stroke="var(--ink)" stroke-dasharray="4 4"/><text x="${hx + 8}" y="${hy + 62}">mg</text><path d="M${gx} ${gy + 12}H${hx}" stroke="var(--ink)"/><text x="${(gx + hx) / 2}" y="${gy + 29}" text-anchor="middle">d = ${(d * 100).toFixed(1)} cm</text>
    <text class="t ${hot ? 'red' : ''}" x="10" y="20">ankle torque τ = m g d = ${T.toFixed(0)} Nm</text><text x="10" y="42">${hot ? 'we measured 39 to 45 Nm and 85 to 89 °C' : T > 18 && T < 27 ? 'normal stance: 22 Nm' : ''}</text>`; };
  i.oninput = draw; draw();
  // move once from the normal stance to the corrected one when the figure first appears
  when(s, () => setTimeout(() => tween(1600, u => { i.value = 6.5 + 4 * u; draw(); }), 500), '-160px');
}

// simulation carousel
{
  const r = $('#sims'), c = $('.car', r), V = [['sim_walkup_press', 'walk up and press'], ['sim_standing_press', 'standing press'], ['sim_chair_push', 'push a chair'], ['sim_touch_stand', 'touch a box, standing (2× speed)', 1], ['sim_touch_walk', 'walk, then touch a box (2× speed)', 1]];
  c.innerHTML = V.map(([f, n, d]) => `<div class="${d ? 'dark' : ''}"><video src="assets/video/${f}.mp4" poster="assets/video/${f}.jpg" muted loop playsinline></video><span>${n}</span></div>`).join(''); $$('video', c).forEach(watch);
  const go = d => c.scrollBy({ left: d * c.children[0].offsetWidth, behavior: still ? 'auto' : 'smooth' });
  $('.prev', r).onclick = () => go(-1); $('.next', r).onclick = () => go(1);
}

// the full demo: one video, with the steps beside it
{
  const r = $('#demo'), v = $('video', r), say = $('.say', r), tl = $('.tl', r);
  // [start (s), end, text, who: 1 = the robot alone, 0 = with our help]
  const S = [[0, 1.6, 'Reaches for the button', 1], [1.6, 7, 'Pauses, checks its fingertip and presses', 1], [7, 21.5, 'Backs its hand off the wall', 1], [21.5, 30.5, 'Turns and walks the way we told it to', 1], [30.5, 48, 'Keeps walking, with us beside it', 0], [48, 80, 'Walks into the elevator, with us beside it', 0]];
  tl.innerHTML = S.map(([a, b, t, me], i) => t ? `<button data-i="${i}" class="${me ? 'me' : ''}"><i></i>${t}</button>` : `<h4>${a}</h4>`).join('') + '<p class="foot"><b></b>robot on its own <b class="h"></b>with our help</p>';
  const bs = $$('button', tl); let k = -1;
  // some servers (python -m http.server) cannot send part of a file, so the video cannot seek: load all of it first
  let full = null;
  const jump = async t => {
    if (!full && !(v.seekable.length && v.seekable.end(0) > t)) {
      full = fetch(v.getAttribute('src')).then(q => q.blob()).then(q => new Promise(ok => { v.addEventListener('loadedmetadata', ok, { once: true }); v.src = URL.createObjectURL(q); v.load(); }));
    }
    await full; v.currentTime = t; v.play();
  };
  bs.forEach(b => { b.onclick = () => jump(S[b.dataset.i][0] + 0.05); });
  const upd = () => {
    const t = v.currentTime;
    bs.forEach(b => { const [a, e] = S[b.dataset.i], on = t >= a && t < e; b.firstChild.style.transform = `scaleX(${Math.max(0, Math.min(1, (t - a) / (e - a)))})`; if (on && k !== b.dataset.i) { k = b.dataset.i; say.textContent = S[k][2]; bs.forEach(x => x.classList.toggle('on', x === b)); } });
    if (!v.paused) requestAnimationFrame(upd);
  };
  v.addEventListener('play', upd); v.addEventListener('seeked', upd); v.onclick = () => v.paused ? v.play() : v.pause(); upd();
}

// section index: the last heading above the upper third of the window
{
  const as = $$('nav a'), H = as.map(a => $(a.hash));
  const upd = () => { const h = H.filter(e => e.getBoundingClientRect().top < innerHeight * 0.35).pop(); as.forEach(a => a.classList.toggle('on', !!h && a.hash === '#' + h.id)); };
  addEventListener('scroll', upd, { passive: true }); upd();
}

// the typed sentence, and one dot per simulated press
when($('#relay'), () => { if (still) return; const s = $('#relay .typed span'), T = s.textContent, t0 = performance.now(); const k = setInterval(() => { const n = Math.min(T.length, Math.floor((performance.now() - t0) / 65)); s.innerHTML = `<u>${T.slice(0, n)}</u><i>${T.slice(n)}</i>`; if (n >= T.length) clearInterval(k); }, 40); }, '-120px');
$$('#tally svg').forEach(s => {
  const n = +s.dataset.n; s.setAttribute('viewBox', '0 0 448 160');
  s.innerHTML = Array.from({ length: 70 }, (_, i) => `<circle cx="${16 + (i % 14) * 32}" cy="${16 + Math.floor(i / 14) * 32}" r="11"/>`).join('');
  when(s, () => [...s.children].slice(0, n).forEach((c, i) => setTimeout(() => c.classList.add('ok'), still ? 0 : 300 + i * 28)), '-80px');
});
