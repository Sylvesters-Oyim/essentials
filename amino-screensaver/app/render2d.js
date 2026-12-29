/* Skeletal formula as SVG, at pH 7.4. Side chain in the family colour; bonds draw themselves on. */
function skeletal(code, color, W = 800, H = 310) {
  const m = MOLECULES[code], n = m.heavy, span = k => Math.max(...m.flat.map(p => p[k])) - Math.min(...m.flat.map(p => p[k]));
  // Tall molecules are turned on their side (a rotation, so the stereochemistry is unchanged).
  const P = m.flat.map(([x, y]) => span(1) > span(0) ? [y, x] : [x, -y]);
  const bonds = m.bonds.filter(b => b[0] < n && b[1] < n);
  const nb = i => bonds.filter(b => b[0] === i || b[1] === i).map(b => b[0] === i ? b[1] : b[0]);
  const hc = i => m.bonds.filter(b => (b[0] === i && b[1] >= n) || (b[1] === i && b[0] >= n)).length;
  const xs = P.map(p => p[0]), ys = P.map(p => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const S = Math.min((W - 190) / (x1 - x0 || 1), (H - 84) / (y1 - y0 || 1), 92);
  const Q = P.map(([x, y]) => [W/2 + (x - (x0+x1)/2)*S, H/2 + (y - (y0+y1)/2)*S]);
  const fs = Math.min(38, S * .46), lw = Math.max(3.4, S * .05);
  const hetero = i => m.el[i] !== 'C', ink = i => m.side[i] ? color : '#f5f5f7';
  const rings = ringAtoms(bonds, n);
  let svg = '', k = 0;
  const line = (a, b, c, w = lw) => {
    const L = Math.hypot(a[0]-b[0], a[1]-b[1]);
    svg += `<line class="draw" x1="${a[0].toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${b[0].toFixed(1)}" y2="${b[1].toFixed(1)}" stroke="${c}" stroke-width="${w.toFixed(1)}" style="--l:${L.toFixed(0)};--i:${k}"/>`;
  };
  for (const [i, j, order] of bonds) {
    k++;
    let a = Q[i], b = Q[j];
    const L = Math.hypot(b[0]-a[0], b[1]-a[1]), u = [(b[0]-a[0])/L, (b[1]-a[1])/L], v = [-u[1], u[0]];
    if (hetero(i)) a = [a[0] + u[0]*fs*.66, a[1] + u[1]*fs*.66];
    if (hetero(j)) b = [b[0] - u[0]*fs*.66, b[1] - u[1]*fs*.66];
    const col = m.side[i] || m.side[j] ? color : '#f5f5f7';
    const st = m.stereo.find(s => s[3] === null && ((s[0] === i && s[1] === j) || (s[0] === j && s[1] === i)));
    if (st) {
      const [s, e] = st[0] === i ? [a, b] : [b, a], w = S * .1;
      if (st[2] === 'wedge')
        svg += `<path class="pop" style="--i:${k}" fill="${col}" d="M${s} L${e[0]+v[0]*w} ${e[1]+v[1]*w} L${e[0]-v[0]*w} ${e[1]-v[1]*w}Z"/>`;
      else for (let q = 1; q <= 6; q++) {
        const f = q / 6, c = [s[0]+(e[0]-s[0])*f, s[1]+(e[1]-s[1])*f];
        svg += `<line class="pop" style="--i:${k + f}" stroke="${col}" stroke-width="${lw*.8}" x1="${c[0]+v[0]*w*f}" y1="${c[1]+v[1]*w*f}" x2="${c[0]-v[0]*w*f}" y2="${c[1]-v[1]*w*f}"/>`;
      }
    } else if (order === 2) {
      const ring = rings.find(r => r.includes(i) && r.includes(j));
      if (ring) {                          // second line sits inside the ring
        const c = ring.reduce((s, q) => [s[0]+Q[q][0]/ring.length, s[1]+Q[q][1]/ring.length], [0, 0]);
        const sg = (c[0]-a[0])*v[0] + (c[1]-a[1])*v[1] > 0 ? 1 : -1, d = S*.17*sg;
        const ta = hetero(i) ? 0 : S*.13, tb = hetero(j) ? 0 : S*.13;
        line(a, b, col);
        line([a[0]+v[0]*d+u[0]*ta, a[1]+v[1]*d+u[1]*ta], [b[0]+v[0]*d-u[0]*tb, b[1]+v[1]*d-u[1]*tb], col);
      } else for (const d of [S*.075, -S*.075])
        line([a[0]+v[0]*d, a[1]+v[1]*d], [b[0]+v[0]*d, b[1]+v[1]*d], col);
    } else line(a, b, col);
  }
  for (let i = 0; i < n; i++) if (hetero(i)) {
    const h = hc(i), q = m.q[i], ns = nb(i);
    const lean = ns.reduce((s, j) => s + Q[j][0] - Q[i][0], 0);
    const inside = ns.length > 1 && Math.abs(lean) < S * .5;
    const w = fs * .72, sup = q ? `<tspan class="sup" dy="${-fs*.42}">${q > 0 ? '+' : '−'}</tspan>` : '';
    const sub = h > 1 ? `<tspan class="sub" dy="${fs*.22}">${h}</tspan>` : '';
    const back = h > 1 ? `<tspan dy="${-fs*.22}">\u200b</tspan>` : '';
    const st = `fill="${ink(i)}" font-size="${fs}" class="pop" style="--i:${k + 1}"`;
    const y = Q[i][1] + fs * .36;
    const left = sup && `<text x="${Q[i][0] - w*(h ? 1.75 + (h > 1) * .42 : .55)}" y="${y}" text-anchor="end" ${st}>${sup}</text>`;
    if (h && inside) {                     // N-H in a ring or chain: H goes above or below
      const dy = ns.reduce((s, j) => s + Q[j][1] - Q[i][1], 0) > 0 ? -1 : 1;
      const plus = q ? `<tspan class="sup" dy="${-fs*.64}">+</tspan>` : '';
      svg += `<text x="${Q[i][0]}" y="${y}" text-anchor="middle" ${st}>${m.el[i]}</text>`
           + `<text x="${Q[i][0] - w/2}" y="${y + dy*fs*.92}" ${st}>H${sub}${plus}</text>`;
    } else if (h && lean > 1) {            // bond on the right: mirrored, +H3N
      svg += `<text x="${Q[i][0] - w/2}" y="${y}" text-anchor="end" ${st}>H${sub}</text>`
           + `<text x="${Q[i][0]}" y="${y}" text-anchor="middle" ${st}>${m.el[i]}</text>` + left;
    } else if (q && lean > 1) {
      svg += `<text x="${Q[i][0]}" y="${y}" text-anchor="middle" ${st}>${m.el[i]}</text>` + left;
    } else
      svg += `<text x="${Q[i][0] - w/2}" y="${y}" ${st}>${m.el[i]}${h ? 'H' + sub + back : ''}${sup}</text>`;
  }
  return `<svg viewBox="0 0 ${W} ${H}" class="skel" stroke-linecap="round">${svg}</svg>`;
}

function ringAtoms(bonds, n) {             // smallest ring through each bond
  const adj = Array.from({ length: n }, () => []), out = [];
  bonds.forEach(([a, b]) => { adj[a].push(b); adj[b].push(a); });
  for (const [a, b] of bonds) {
    const prev = { [a]: null }, queue = [a];
    while (queue.length && !(b in prev)) {
      const x = queue.shift();
      for (const y of adj[x]) if (!(y in prev) && !(x === a && y === b)) { prev[y] = x; queue.push(y); }
    }
    if (b in prev) { const r = []; for (let x = b; x !== null; x = prev[x]) r.push(x); out.push(r); }
  }
  return out;
}
