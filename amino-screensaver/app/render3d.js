/* Ball-and-stick molecules in plain WebGL2: instanced spheres and cylinders,
   studio lighting, real perspective. One canvas draws every molecule on screen. */
const CPK = { H: [.93, .94, .96], C: [.30, .31, .34], N: [.16, .38, 1], O: [1, .17, .15], S: [1, .78, .10] };
const BALL = { H: .25, C: .37, N: .37, O: .37, S: .46 };
const CAM = 5.2;

const Renderer = (() => {
  const canvas = document.getElementById('gl');
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true });
  if (!gl) { document.body.classList.add('no-gl'); return null; }

  const VS = `#version 300 es
  layout(location=0) in vec3 p;            // unit sphere, or unit cylinder along z
  layout(location=1) in vec4 a;            // start xyz, radius
  layout(location=2) in vec4 b;            // end xyz, 1 = side chain
  layout(location=3) in vec3 c;
  uniform mat3 R; uniform vec4 V;          // V: scale, x focal, y focal, is-cylinder
  out vec3 n, w, col; out float side;
  void main(){
    vec3 q, m;
    if (V.w > .5) {
      vec3 d = b.xyz - a.xyz, z = normalize(d);
      vec3 x = normalize(cross(z, abs(z.y) < .9 ? vec3(0,1,0) : vec3(1,0,0))), y = cross(z, x);
      m = x*p.x + y*p.y; q = a.xyz + m*a.w + d*p.z;
    } else { m = p; q = a.xyz + p*a.w; }
    w = R*q*V.x; n = R*m; col = c; side = b.w;
    float zc = ${CAM.toFixed(1)} - w.z;
    gl_Position = vec4(w.x*V.y, w.y*V.z, 2.0*zc - 6.0, zc);   // near 2, far beyond the molecule
  }`;
  const FS = `#version 300 es
  precision highp float;
  in vec3 n, w, col; in float side; out vec4 o;
  uniform vec3 tint; uniform vec2 F;       // F: side-chain focus, opacity
  float soft(vec3 r, vec3 d, float a, float b){ return smoothstep(a, b, dot(r, normalize(d))); }
  void main(){
    vec3 N = normalize(n), E = normalize(vec3(0,0,${CAM.toFixed(1)}) - w), r = reflect(-E, N);
    vec3 base = pow(col, vec3(2.2)), t = pow(tint, vec3(2.2));
    float hue = max(col.r, max(col.g, col.b)) - min(col.r, min(col.g, col.b));   // N, O, S keep their colour
    base = mix(base, side > .5 ? mix(base, t, .4*(1. - smoothstep(.15, .5, hue))) : base*.22, F.x);
    float key = max(dot(N, normalize(vec3(-.5,.8,.75)))*.8 + .2, 0.);
    float fill = max(dot(N, normalize(vec3(.9,-.1,.5))), 0.);
    vec3 c = base*(key*1.15 + fill*.28 + .10 + .10*N.y);
    float fr = pow(1. - max(dot(N, E), 0.), 4.);
    float spec = soft(r, vec3(-.5,.85,.6), .90, .965)*.55       // the softbox
               + soft(r, vec3(.95,.15,.25), .86, .97)*.16;      // the strip light
    float keep = side > .5 ? 1. : 1. - .65*F.x;
    c += (spec + fr*.32)*keep*vec3(.93,.96,1.);
    if (side > .5) c += t*fr*.5*F.x;
    c *= mix(.62, 1.08, smoothstep(-1., 1., w.z));               // depth cue
    c = c/(1. + .18*c);
    o = vec4(pow(c, vec3(1./2.2)), 1.)*F.y;
  }`;
  const sh = (type, src) => {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
    return s;
  };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(prog));
  gl.useProgram(prog);
  const U = Object.fromEntries(['R', 'V', 'tint', 'F'].map(k => [k, gl.getUniformLocation(prog, k)]));

  function mesh(nu, nv, f) {
    const v = [];
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++)
      for (const [x, y] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]) v.push(...f((i+x)/nu, (j+y)/nv));
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
    return { buf, count: v.length / 3 };
  }
  const T = 2 * Math.PI;
  const sphere = mesh(36, 20, (u, v) => {
    const s = Math.sin(v * Math.PI); return [s*Math.cos(u*T), Math.cos(v*Math.PI), s*Math.sin(u*T)]; });
  const tube = mesh(20, 1, (u, v) => [Math.cos(u*T), Math.sin(u*T), v]);

  function vao(m, data) {
    const v = gl.createVertexArray(); gl.bindVertexArray(v);
    gl.bindBuffer(gl.ARRAY_BUFFER, m.buf);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    [[1, 4, 0], [2, 4, 16], [3, 3, 32]].forEach(([loc, size, off]) => {
      gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 44, off);
      gl.vertexAttribDivisor(loc, 1);
    });
    return { v, verts: m.count, n: data.length / 11 };
  }

  const models = {};
  for (const [code, m] of Object.entries(MOLECULES)) {
    const balls = [], sticks = [], P = m.xyz, el = [...m.el];
    el.forEach((e, i) => balls.push(...P[i], BALL[e], 0, 0, 0, m.side[i], ...CPK[e]));
    for (const [i, j, order] of m.bonds) {
      const d = P[j].map((x, k) => x - P[i][k]);
      let off = [[0, 0, 0]];
      if (order === 2) {                   // lay the two sticks in the plane of the neighbours
        const nb = m.bonds.filter(b => b[0] === i || b[1] === i || b[0] === j || b[1] === j)
          .map(b => [b[0], b[1]]).find(b => !(b.includes(i) && b.includes(j)));
        const e = P[nb[1]].map((x, k) => x - P[nb[0]][k]);
        const dd = d.reduce((s, x) => s + x*x, 0), k = e.reduce((s, x, q) => s + x*d[q], 0) / dd;
        let u = e.map((x, q) => x - k*d[q]); const l = Math.hypot(...u); u = u.map(x => x / l * .13);
        off = [u, u.map(x => -x)];
      }
      for (const o of off) {
        const a = P[i].map((x, k) => x + o[k]), b = P[j].map((x, k) => x + o[k]);
        const mid = a.map((x, k) => (x + b[k]) / 2), r = order === 2 ? .078 : .115;
        sticks.push(...a, r, ...mid, m.side[i], ...CPK[el[i]], ...mid, r, ...b, m.side[j], ...CPK[el[j]]);
      }
    }
    const reach = Math.max(...P.map((p, i) => Math.hypot(...p) + BALL[el[i]]));
    // Blend true size with fit-to-frame: glycine looks small next to arginine, but stays readable.
    models[code] = { balls: vao(sphere, balls), sticks: vao(tube, sticks), scale: 1 / (.6*reach + .4*4.9) };
  }

  let W = 0, H = 0, dpr = 1;
  function begin() {
    // Cap the pixel count so a 4K panel on integrated graphics stays smooth.
    dpr = Math.min(devicePixelRatio || 1, 2, 2880 / innerWidth);
    const w = Math.round(innerWidth * dpr), h = Math.round(innerHeight * dpr);
    if (w !== canvas.width || h !== canvas.height) { canvas.width = w; canvas.height = h; }
    W = w; H = h;
    gl.disable(gl.SCISSOR_TEST); gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.SCISSOR_TEST);
  }
  const rot = (ry, rx) => {
    const c = Math.cos(ry), s = Math.sin(ry), d = Math.cos(rx), t = Math.sin(rx);
    return [c, s*t, -s*d, 0, d, t, s, -c*t, c*d];                // column-major Rx * Ry
  };
  /* box: CSS pixels {x, y, w, h}. Returns a function: molecule xyz -> CSS pixels. */
  function draw(code, box, { ry = 0, rx = 0, focus = 0, alpha = 1, zoom = 1, tint = [1, 1, 1] } = {}) {
    const m = models[code], R = rot(ry, rx), s = m.scale;
    const half = Math.min(box.w, box.h * .9) / 2, f = CAM * .95 * zoom;
    const fx = f * half / (box.w / 2), fy = f * half / (box.h / 2);
    if (alpha > .003) {
      const vp = [box.x*dpr, H - (box.y + box.h)*dpr, box.w*dpr, box.h*dpr].map(Math.round);
      gl.viewport(...vp);
      gl.uniformMatrix3fv(U.R, false, R); gl.uniform3fv(U.tint, tint); gl.uniform2f(U.F, focus, alpha);
      gl.scissor(...vp); gl.clear(gl.DEPTH_BUFFER_BIT);
      for (const [k, part] of [[0, m.balls], [1, m.sticks]]) {
        gl.uniform4f(U.V, s, fx, fy, k); gl.bindVertexArray(part.v);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, part.verts, part.n);
      }
    }
    return p => {
      const q = [0, 1, 2].map(r => (R[r]*p[0] + R[3+r]*p[1] + R[6+r]*p[2]) * s), z = CAM - q[2];
      return [box.x + box.w/2 * (1 + q[0]*fx/z), box.y + box.h/2 * (1 - q[1]*fy/z)];
    };
  }
  /* Frosted glass: draw the molecule small and off screen, blur it across, then blur it down
     while painting it behind each panel. backdrop-filter would do this in one line, but not
     every browser engine renders it. */
  const GW = 248, blurProg = gl.createProgram();
  gl.attachShader(blurProg, sh(gl.VERTEX_SHADER, `#version 300 es
  uniform vec4 Q; out vec2 uv;             // Q: part of the texture to show
  void main(){ vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1); uv = Q.xy + p*Q.zw; gl_Position = vec4(p*2. - 1., 0, 1); }`));
  gl.attachShader(blurProg, sh(gl.FRAGMENT_SHADER, `#version 300 es
  precision highp float;
  in vec2 uv; out vec4 o; uniform sampler2D T; uniform vec2 D; uniform vec4 B; uniform float r, gain;
  void main(){
    vec4 s = vec4(0); float k = 0.;
    for (int i = -12; i <= 12; i++) { float g = exp(-float(i*i)/50.); s += texture(T, uv + D*float(i))*g; k += g; }
    float m = 1.;                          // rounded corners, to match the panel
    if (r > 0.) { vec2 q = abs(gl_FragCoord.xy - B.xy - B.zw*.5) - B.zw*.5 + r;
      m = clamp(.5 - (length(max(q, 0.)) - r), 0., 1.); }
    o = s/k*gain*m;
  }`));
  gl.linkProgram(blurProg);
  const UB = Object.fromEntries(['Q', 'T', 'D', 'B', 'r', 'gain'].map(k => [k, gl.getUniformLocation(blurProg, k)]));
  const empty = gl.createVertexArray();
  const target = () => {
    const tex = gl.createTexture(), fb = gl.createFramebuffer(), z = gl.createRenderbuffer();
    gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, GW, 260);
    for (const [k, v] of [['MIN_FILTER', 'LINEAR'], ['MAG_FILTER', 'LINEAR'], ['WRAP_S', 'CLAMP_TO_EDGE'], ['WRAP_T', 'CLAMP_TO_EDGE']])
      gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_' + k], gl[v]);
    gl.bindRenderbuffer(gl.RENDERBUFFER, z); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, GW, 260);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, z);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { tex, fb };
  };
  const A = target(), B = target();
  /* area: where the big copy sits; panels: rounded boxes to show it in. All CSS pixels. */
  function blurred(code, area, panels, radius, gain, opts) {
    const keepH = H, keepD = dpr;
    gl.bindFramebuffer(gl.FRAMEBUFFER, A.fb); H = 260; dpr = 1;
    gl.disable(gl.SCISSOR_TEST); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.SCISSOR_TEST);
    draw(code, { x: 0, y: 0, w: GW, h: 260 }, opts);
    H = keepH; dpr = keepD;
    gl.useProgram(blurProg); gl.bindVertexArray(empty); gl.disable(gl.DEPTH_TEST); gl.uniform1i(UB.T, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, B.fb); gl.bindTexture(gl.TEXTURE_2D, A.tex);
    gl.uniform4f(UB.Q, 0, 0, 1, 1); gl.uniform2f(UB.D, 1 / GW, 0); gl.uniform1f(UB.r, 0); gl.uniform1f(UB.gain, 1);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindTexture(gl.TEXTURE_2D, B.tex);
    gl.uniform2f(UB.D, 0, 1 / 260); gl.uniform1f(UB.r, radius * dpr); gl.uniform1f(UB.gain, gain);
    for (const p of panels) {
      const vp = [p.x*dpr, H - (p.y + p.h)*dpr, p.w*dpr, p.h*dpr].map(Math.round);
      gl.viewport(...vp); gl.scissor(...vp); gl.uniform4f(UB.B, ...vp);
      gl.uniform4f(UB.Q, (p.x - area.x)/area.w, 1 - (p.y + p.h - area.y)/area.h, p.w/area.w, p.h/area.h);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    gl.enable(gl.DEPTH_TEST); gl.useProgram(prog);
  }
  return { begin, draw, blurred };
})();
