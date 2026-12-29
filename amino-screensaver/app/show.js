/* The running order and choreography.
   ?start=F     begin at an amino acid ("chart" for the full view)
   ?speed=2     run faster          ?loop=1  stay on the first slide
   Preview keys: right/left = next/previous, space = pause, O = full view */
const q = new URLSearchParams(location.search), $ = (s, e = document) => e.querySelector(s);
const stage = $('#stage'), labels = $('#labels'), canvas = $('#gl');
const SPEED = +q.get('speed') || 1;
const ONE = 46;                            // seconds per amino acid
const FACE = 7, NAMED = 15;                // turn face-on by FACE, name the parts for NAMED seconds
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = x => { x = clamp(x); return x < .5 ? 8*x**4 : 1 - (-2*x + 2)**4 / 2; };
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const family = c => FAMILIES.find(f => f.codes.includes(c));
const signed = x => (x < 0 ? '−' : x > 0 ? '+' : '') + Math.abs(x).toFixed(1);
const HYD = Object.entries(FACTS).sort((a, b) => a[1].hyd - b[1].hyd);

// ---- slides ---------------------------------------------------------------
const slides = [];
for (const f of FAMILIES) {
  for (const c of f.codes) slides.push({ kind: 'one', code: c });
  slides.push({ kind: 'chart', focus: f });
}
slides.push({ kind: 'chart', focus: null });
const lengthOf = s => s.kind === 'one' ? ONE : s.focus ? 20 : 8 + FAMILIES.length * 8 + 6;

function setLight(a, b) {
  $('#light').style.cssText = `--a:${a};--b:${b}`;
}

function buildOne({ code }) {
  const d = FACTS[code], m = MOLECULES[code], f = family(code);
  const at = x => (x + 4.5) / 9 * 100;
  const charge = m.q.reduce((s, x) => s + x, 0);
  const chargeText = code === 'H' ? '0 / +' : charge > 0 ? '+1' : charge < 0 ? '−1' : '0';
  const chargeNote = code === 'H' ? 'About 4% are +' : charge ? 'From side chain' : 'Ends cancel';
  stage.innerHTML = `
  <section class="one" style="--c:${f.color}">
    <header>
      <p class="eyebrow">${f.title} · ${f.sub}</p>
      <h1>${d.name}</h1>
      <p class="tag"><b>${d.abbr}</b><b>${code}</b>${d.tag}</p>
    </header>
    <div class="glass g1">
      ${skeletal(code, f.color)}
      <p class="key"><i></i>Side chain: ${d.group.toLowerCase()}${code === 'G' ? ' (not drawn)' : ''}<i class="bb"></i>Backbone, same in all${code === 'P' ? ' but proline' : ''}</p>
      <p class="does">${d.does}</p>
    </div>
    <div class="glass g2">
      <div class="scale">
        <span>Loves water</span>
        <div class="track">${HYD.map(([k, x]) => `<i style="left:${at(x.hyd)}%"></i>`).join('')}
          <u style="--to:${at(d.hyd)}%"><b>${signed(d.hyd)}</b></u></div>
        <span>Avoids water</span>
      </div>
      <div class="facts">
        <div><p>Molar mass</p><strong>${(+m.mass).toFixed(1)}</strong><p>${m.formula.replace(/\d+/g, '<sub>$&</sub>')}</p></div>
        <div><p>Charge, pH 7.4</p><strong>${chargeText}</strong><p>${chargeNote}</p></div>
        <div><p>Isoelectric pt</p><strong>${d.pI.toFixed(2)}</strong><p>${d.pKa ? 'Side pKa ' + d.pKa.toFixed(2) : 'Side: no charge'}</p></div>
        <div><p>In proteins</p><strong>${d.freq.toFixed(1)}%</strong><p>${d.need}</p></div>
      </div>
      <p class="med">${d.med}</p>
      <p class="codons">${CODONS[code].length === 1 ? 'Codon' : 'Codons'}${CODONS[code].map(x => `<b>${x}</b>`).join('')}</p>
    </div>
  </section>`;
  setLight(f.color, f.color);
  labels.innerHTML = ['Amino group', 'Carboxyl group', 'Side chain'].map((t, i) =>
    `<div class="lab${i === 2 ? ' sc' : ''}" style="--c:${f.color}"><s></s><span>${t}</span></div>`).join('');
}

function buildChart({ focus }) {
  let i = 0;
  stage.innerHTML = `
  <section class="chart">
    <header>${[['', 'Twenty amino acids.', 'Every protein in your body is built from these.'],
      ...FAMILIES.map(f => [f.id, f.title + '.', f.line, f.color])].map(([id, t, l, c]) =>
      `<div class="head" data-id="${id}" style="--c:${c || '#f5f5f7'}"><h2>${t}</h2><p>${l}</p></div>`).join('')}</header>
    <div class="grid">${FAMILIES.map(f => `
      <div class="fam" data-id="${f.id}" style="--c:${f.color};--n:${f.codes.length}">
        <p class="ftitle">${f.title}</p>
        <div class="row">${[...f.codes].map(c => {
          const d = FACTS[c], s = { D: '−', E: '−', K: '+', R: '+', H: '+' }[c];
          return `<div class="tile" data-code="${c}" style="--i:${i++}">
            ${s ? `<em class="${c === 'H' ? 'part' : ''}">${s}</em>` : ''}
            <div class="mol"></div><b>${c}</b><strong>${d.abbr}</strong><span>${d.name}</span></div>`;
        }).join('')}</div>
      </div>`).join('')}
      <svg class="divide" viewBox="0 0 1800 860" preserveAspectRatio="none"><path pathLength="1" d="M0 429 H625"/><path pathLength="1" d="M985 429 H1611 V4"/></svg>
      <p class="zone"><span>↑</span> Hydrophobic <i></i> Hydrophilic <span>↓</span></p>
    </div>
    <p class="foot">Histidine is only partly charged at body pH: its side chain pKa is about 6.</p>
  </section>`;
  labels.innerHTML = '';
  setLight('#ff5f57', '#3f78ff');
}

// ---- playback -------------------------------------------------------------
let at = 0, t = 0, last = 0, paused = false, boxes = null, spin = 0, dims = {};
function go(i) {
  at = (i + slides.length) % slides.length; t = 0; dims = {}; boxes = null;
  const s = slides[at];
  s.kind === 'one' ? buildOne(s) : buildChart(s);
  // One amino acid: the model sits behind the glass. Full view: models sit on their tiles.
  document.body.classList.toggle('over', s.kind === 'chart');
}
{
  const s = q.get('start');
  const i = s === 'chart' ? slides.length - 1 : slides.findIndex(x => s && x.code === s.toUpperCase());
  // With no start given, open on a random family so short breaks do not always show glycine.
  const firsts = slides.flatMap((x, k) => x.kind === 'one' && family(x.code).codes[0] === x.code ? [k] : []);
  go(i >= 0 ? i : firsts[Math.floor(Math.random() * firsts.length)]);
}

let k = 1;
function fit() {                           // design space is 1920 x 1080, scaled to any screen
  k = Math.min(innerWidth / 1920, innerHeight / 1080); boxes = null;
  document.documentElement.style.setProperty('--k', k);
}
addEventListener('resize', fit); fit(); document.fonts.ready.then(() => boxes = null);
const toScreen = b => ({ x: innerWidth/2 + (b.x - 960)*k, y: innerHeight/2 + (b.y - 540)*k, w: b.w*k, h: b.h*k });

function frameOne(s, dt) {
  const el = $('.one'), f = family(s.code), m = MOLECULES[s.code];
  el.classList.toggle('in', t > .2);
  el.classList.toggle('g1in', t > 2.2); el.classList.toggle('g2in', t > 5);
  el.classList.toggle('out', t > ONE - 1.2);
  // Turn, settle face-on while the parts are named, then keep turning slowly.
  const u = t - FACE, v = u - NAMED;
  let ry;
  if (u < 0) ry = -2.2 * (1 - Math.sin(t / FACE * Math.PI/2));
  else if (v < 0) ry = .34 * Math.sin(u / NAMED * 2*Math.PI) * Math.sin(u / NAMED * Math.PI);
  else ry = .3 * (v - 2.5 * (1 - Math.exp(-v / 2.5)));
  const focus = ease((u + .5) / 2.5) * (1 - ease((v + 1) / 2.5));
  const alpha = clamp(t / 1.4) * clamp((ONE - t) / 1.1), tint = rgb(f.color);
  // A large copy drifts behind the panels, out of focus, so the glass has something to show.
  const panels = [...el.querySelectorAll('.glass')].map(g => toScreen({ x: g.offsetLeft, y: g.offsetTop, w: g.offsetWidth, h: g.offsetHeight }));
  Renderer?.blurred(s.code, toScreen({ x: 780, y: -110, w: 1240, h: 1300 }), panels, 40 * k, .5 * alpha * ease((t - 4) / 5),
    { ry: t * .13 + 1, rx: .5, focus: .6, zoom: 1.15, tint });
  const box = toScreen({ x: 60, y: 240, w: 860, h: 810 });
  const project = Renderer?.draw(s.code, box, { ry, rx: .16, focus, alpha, zoom: .92 + .08 * ease(t / 4 + .25), tint });
  if (project) placeLabels(m, project, box, clamp((u - 1) / 1.2) * clamp((-v) / 1));
}

function placeLabels(m, project, box, show) {
  const L = [...labels.children]; labels.style.opacity = show;
  if (!show) return;
  const sc = m.side.flatMap((x, i) => x && (m.el[i] !== 'H' || m.heavy === 5) ? [i] : []);
  const mean = sc.reduce((s, i) => s.map((x, d) => x + m.xyz[i][d] / sc.length), [0, 0, 0]);
  const near = sc.reduce((a, b) => Math.hypot(...m.xyz[a].map((x, d) => x - mean[d])) <
                                   Math.hypot(...m.xyz[b].map((x, d) => x - mean[d])) ? a : b);
  // Sides are fixed from the face-on pose so labels never jump across mid-shot.
  const nLeft = m.xyz[m.n][0] < m.xyz[m.c][0];
  const cx = box.x + box.w/2, edge = box.w * .3;
  const spots = [[m.n, nLeft ? -1 : 1], [m.c, nLeft ? 1 : -1], [near, m.xyz[near][0] < 0 ? -1 : 1]]
    .map(([i, side]) => ({ p: project(m.xyz[i]), side }));
  spots.forEach(s => { s.x = cx + s.side*edge; s.y = s.p[1]; });
  const pal = spots.slice(0, 2).find(s => s.side === spots[2].side), gap = 64*k;
  if (Math.abs(pal.y - spots[2].y) < gap) spots[2].y = pal.y - gap;
  spots.forEach((s, i) => {
    const e = L[i], dx = s.p[0] - s.x, dy = s.p[1] - s.y;
    e.style.transform = `translate(${s.x}px,${s.y}px)`; e.classList.toggle('left', s.side < 0);
    const line = e.firstChild;
    line.style.width = Math.hypot(dx, dy) + 'px'; line.style.transform = `rotate(${Math.atan2(dy, dx)}rad)`;
  });
}

function frameChart(s, dt) {
  const el = $('.chart'), len = lengthOf(s);
  let id = '';
  if (s.focus) id = t > 6 && t < 16 ? s.focus.id : '';
  else if (t > 8 && t < len - 6) id = FAMILIES[clamp(Math.floor((t - 8) / 8), 0, 4)].id;
  el.classList.toggle('in', t > .1); el.classList.toggle('lined', t > 3); el.classList.toggle('out', t > len - 1.2);
  if (el.dataset.id !== id) {
    el.dataset.id = id;
    el.classList.toggle('focus', !!id);
    el.querySelectorAll('[data-id]').forEach(e => e.classList.toggle('on', e.dataset.id === id));
  }
  if (!boxes) {                            // measured from layout, so the entrance animation is ignored
    boxes = [...el.querySelectorAll('.tile')].map((e, i) => {
      const mol = $('.mol', e); let x = 0, y = 0;
      for (let n = mol; n && n !== stage; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; }
      return { code: e.dataset.code, i, box: toScreen({ x, y, w: mol.offsetWidth, h: mol.offsetHeight }) };
    });
  }
  spin += dt * .32;
  for (const { code, i, box } of boxes) {
    const f = family(code), want = !id || f.id === id ? 1 : .16;
    dims[code] = (dims[code] ?? 1) + (want - (dims[code] ?? 1)) * (1 - Math.exp(-dt * 3));
    const a = ease((t - .4 - i * .09) / 1.8);
    Renderer?.draw(code, { ...box, y: box.y + (1 - a) * 40 * k },
      { ry: spin + i * .5, rx: .14, zoom: 1.08, alpha: a * dims[code] * clamp((len - t) / 1.1), tint: rgb(f.color) });
  }
}

function tick(now) {
  const dt = Math.min((now - last) / 1000, .1) * SPEED; last = now;
  if (!paused) {
    t += dt;
    if (t >= lengthOf(slides[at])) go(q.get('loop') ? at : at + 1);
    Renderer?.begin();
    slides[at].kind === 'one' ? frameOne(slides[at], dt) : frameChart(slides[at], dt);
  }
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);

addEventListener('keydown', e => {
  if (e.key === 'ArrowRight') go(at + 1);
  if (e.key === 'ArrowLeft') go(at - 1);
  if (e.key === 'o' || e.key === 'O') go(slides.length - 1);
  if (e.key === ' ') paused = !paused;
});
