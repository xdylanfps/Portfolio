// xDylanFPS: a small WebGL 2 engine, written for this page. No libraries.
//   XD.Builder   builds hard-surface meshes from parts (rounded boxes, lathes, tubes, extrusions)
//   XD.Viewer    draws one model on a canvas: metal shading with the scratched-steel image textures,
//                a shadow map, a floor ring, glow sprites, and clay / wireframe passes
//   XD.Quad      runs one fragment shader over a canvas (the entrance door and the effects use it)
(function () {
  'use strict';
  const XD = (window.XD = window.XD || {});

  // ---------- maths (column-major 4x4) ----------
  const M = (XD.M = {
    ident() { return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); },
    mul(a, b) {
      const o = new Float32Array(16);
      for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
      return o;
    },
    trans(x, y, z) { const o = M.ident(); o[12] = x; o[13] = y; o[14] = z; return o; },
    scale(x, y, z) { const o = M.ident(); o[0] = x; o[5] = y; o[10] = z; return o; },
    rotX(a) { const c = Math.cos(a), s = Math.sin(a), o = M.ident(); o[5] = c; o[6] = s; o[9] = -s; o[10] = c; return o; },
    rotY(a) { const c = Math.cos(a), s = Math.sin(a), o = M.ident(); o[0] = c; o[2] = -s; o[8] = s; o[10] = c; return o; },
    rotZ(a) { const c = Math.cos(a), s = Math.sin(a), o = M.ident(); o[0] = c; o[1] = s; o[4] = -s; o[5] = c; return o; },
    persp(fovy, aspect, near, far) { const f = 1 / Math.tan(fovy / 2), o = new Float32Array(16); o[0] = f / aspect; o[5] = f; o[10] = (far + near) / (near - far); o[11] = -1; o[14] = (2 * far * near) / (near - far); return o; },
    ortho(l, r, b, t, n, f) { const o = M.ident(); o[0] = 2 / (r - l); o[5] = 2 / (t - b); o[10] = -2 / (f - n); o[12] = -(r + l) / (r - l); o[13] = -(t + b) / (t - b); o[14] = -(f + n) / (f - n); return o; },
    lookAt(e, t, up) {
      const z = norm([e[0] - t[0], e[1] - t[1], e[2] - t[2]]), x = norm(cross(up, z)), y = cross(z, x);
      return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, e), -dot(y, e), -dot(z, e), 1]);
    },
    point(m, p) { return [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]]; },
    dir(m, d) { return [m[0] * d[0] + m[4] * d[1] + m[8] * d[2], m[1] * d[0] + m[5] * d[1] + m[9] * d[2], m[2] * d[0] + m[6] * d[1] + m[10] * d[2]]; },
  });
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function norm(a) { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
  const RAD = Math.PI / 180;
  XD.vec = { dot, cross, norm };

  // ---------- mesh builder ----------
  // Vertex: position 3, normal 3, edge-display coordinate 3, material, group, edge wear = 12 floats.
  const STRIDE = 12;
  class Builder {
    constructor() {
      this.out = []; this.stack = [M.ident()]; this.mat = 0; this.grp = 0; this.tris = 0; this.parts = 0;
      this.min = [1e9, 1e9, 1e9]; this.max = [-1e9, -1e9, -1e9]; this.glows = [];
    }
    get m() { return this.stack[this.stack.length - 1]; }
    push() { this.stack.push(new Float32Array(this.m)); return this; }
    pop() { this.stack.pop(); return this; }
    _apply(x) { this.stack[this.stack.length - 1] = M.mul(this.m, x); return this; }
    T(x, y, z) { return this._apply(M.trans(x, y, z)); }
    RX(d) { return this._apply(M.rotX(d * RAD)); }
    RY(d) { return this._apply(M.rotY(d * RAD)); }
    RZ(d) { return this._apply(M.rotZ(d * RAD)); }
    S(x, y, z) { return this._apply(M.scale(x, y === undefined ? x : y, z === undefined ? x : z)); }
    // runs fn with a moved (and optionally turned) frame, then puts the frame back
    at(x, y, z, fn, rx, ry, rz) { this.push().T(x, y, z); if (rx) this.RX(rx); if (ry) this.RY(ry); if (rz) this.RZ(rz); fn(this); return this.pop(); }
    use(mat, grp) { this.mat = mat; if (grp !== undefined) this.grp = grp; return this; }
    glow(x, y, z, size, color, pulse) { const k = Math.hypot(...M.dir(this.m, [1, 0, 0])); this.glows.push({ p: M.point(this.m, [x, y, z]), size: size * k, color, grp: this.grp, pulse: pulse || 0 }); return this; }

    // one triangle from points in the current frame; turned to face the way its normals point
    _tri(P, N, B, E) {
      const m = this.m, p = P.map((q) => M.point(m, q)), n = N.map((q) => norm(M.dir(m, q)));
      const g = cross([p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]], [p[2][0] - p[0][0], p[2][1] - p[0][1], p[2][2] - p[0][2]]);
      if (g[0] * g[0] + g[1] * g[1] + g[2] * g[2] < 1e-18) return;
      const flip = dot(g, [n[0][0] + n[1][0] + n[2][0], n[0][1] + n[1][1] + n[2][1], n[0][2] + n[1][2] + n[2][2]]) < 0;
      const order = flip ? [0, 2, 1] : [0, 1, 2];
      for (const i of order) {
        const q = p[i];
        this.out.push(q[0], q[1], q[2], n[i][0], n[i][1], n[i][2], B[i][0], B[i][1], B[i][2], this.mat, this.grp, E ? E[i] : 0);
        if (this.grp === 0) for (let k = 0; k < 3; k++) { if (q[k] < this.min[k]) this.min[k] = q[k]; if (q[k] > this.max[k]) this.max[k] = q[k]; }
      }
      this.tris++;
    }
    tri(a, b, c, na, nb, nc, e) { this._tri([a, b, c], [na, nb, nc], [[1, 0, 0], [0, 1, 0], [0, 0, 1]], e); return this; }
    // a quad a-b-c-d (in ring order): two triangles whose shared diagonal is left out of the wireframe
    quad(a, b, c, d, na, nb, nc, nd, e) {
      this._tri([a, b, c], [na, nb, nc], [[1, 1, 0], [0, 1, 0], [0, 1, 1]], e && [e[0], e[1], e[2]]);
      this._tri([a, c, d], [na, nc, nd], [[1, 1, 0], [0, 1, 1], [0, 1, 0]], e && [e[0], e[2], e[3]]);
      return this;
    }

    // box with rounded edges, centred; r = edge radius, seg = steps round each edge
    rbox(sx, sy, sz, r = 0.02, seg = 2) {
      const h = [sx / 2, sy / 2, sz / 2]; r = Math.min(r, h[0], h[1], h[2]); if (r < 1e-6) seg = 0;
      const line = (hh) => { const a = [], inner = hh - r; if (!seg) return [-hh, hh]; for (let k = seg; k >= 0; k--) a.push(-(inner + r * Math.tan((k / seg) * Math.PI / 4))); for (let k = 0; k <= seg; k++) a.push(inner + r * Math.tan((k / seg) * Math.PI / 4)); return a; };
      const C = [line(h[0]), line(h[1]), line(h[2])];
      const vert = (d, s, u, v, cu, cv) => {
        const p = [0, 0, 0]; p[d] = s * h[d]; p[u] = cu; p[v] = cv;
        const q = p.map((c, k) => Math.max(-(h[k] - r), Math.min(h[k] - r, c)));
        let n = [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
        if (r < 1e-6) { n = [0, 0, 0]; n[d] = s; return { p, n, e: 0 }; }
        n = norm(n);
        return { p: [q[0] + n[0] * r, q[1] + n[1] * r, q[2] + n[2] * r], n, e: Math.abs(cu) > h[u] - r + 1e-7 || Math.abs(cv) > h[v] - r + 1e-7 ? 1 : 0 };
      };
      for (let d = 0; d < 3; d++) for (const s of [-1, 1]) {
        const u = (d + 1) % 3, v = (d + 2) % 3, cu = C[u], cv = C[v];
        for (let i = 0; i < cu.length - 1; i++) for (let j = 0; j < cv.length - 1; j++) {
          const a = vert(d, s, u, v, cu[i], cv[j]), b = vert(d, s, u, v, cu[i + 1], cv[j]), c = vert(d, s, u, v, cu[i + 1], cv[j + 1]), e = vert(d, s, u, v, cu[i], cv[j + 1]);
          this.quad(a.p, b.p, c.p, e.p, a.n, b.n, c.n, e.n, [a.e, b.e, c.e, e.e]);
        }
      }
      this.parts++; return this;
    }
    // profile [[radius, y], ...] spun round the Y axis. Corners sharper than `smooth` degrees stay hard.
    lathe(profile, seg = 28, smooth = 32) {
      const n = profile.length, segN = [];
      for (let k = 0; k < n - 1; k++) { const dr = profile[k + 1][0] - profile[k][0], dy = profile[k + 1][1] - profile[k][1], l = Math.hypot(dr, dy) || 1; segN.push([dy / l, -dr / l]); }
      const cs = Math.cos(smooth * RAD);
      const nrm = (k, end) => {              // normal of segment k at its start (0) or end (1) point
        const other = end ? k + 1 : k - 1;
        if (other < 0 || other >= n - 1) return { n: segN[k], e: 0 };
        const d = segN[k][0] * segN[other][0] + segN[k][1] * segN[other][1];
        if (d < cs) return { n: segN[k], e: 1 };
        const a = [segN[k][0] + segN[other][0], segN[k][1] + segN[other][1]], l = Math.hypot(a[0], a[1]) || 1;
        return { n: [a[0] / l, a[1] / l], e: 0 };
      };
      for (let k = 0; k < n - 1; k++) {
        const [r0, y0] = profile[k], [r1, y1] = profile[k + 1], A = nrm(k, 0), B = nrm(k, 1);
        for (let j = 0; j < seg; j++) {
          const a0 = (j / seg) * Math.PI * 2, a1 = ((j + 1) / seg) * Math.PI * 2, c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
          this.quad([r0 * c0, y0, r0 * s0], [r0 * c1, y0, r0 * s1], [r1 * c1, y1, r1 * s1], [r1 * c0, y1, r1 * s0],
            [A.n[0] * c0, A.n[1], A.n[0] * s0], [A.n[0] * c1, A.n[1], A.n[0] * s1], [B.n[0] * c1, B.n[1], B.n[0] * s1], [B.n[0] * c0, B.n[1], B.n[0] * s0], [A.e, A.e, B.e, B.e]);
        }
      }
      this.parts++; return this;
    }
    cyl(r, h, seg = 28, bevel = 0.012) { const b = Math.min(bevel, r * 0.5, h * 0.5); return this.lathe([[0, -h / 2], [r - b, -h / 2], [r, -h / 2 + b], [r, h / 2 - b], [r - b, h / 2], [0, h / 2]], seg); }
    cone(r0, r1, h, seg = 28) { return this.lathe([[0, -h / 2], [r0, -h / 2], [r1, h / 2], [0, h / 2]], seg); }
    sphere(r, seg = 24, rings = 12) { const p = []; for (let i = 0; i <= rings; i++) { const a = -Math.PI / 2 + (i / rings) * Math.PI; p.push([Math.cos(a) * r, Math.sin(a) * r]); } return this.lathe(p, seg, 180); }
    torus(R, r, seg = 36, tseg = 10) {
      for (let i = 0; i < seg; i++) for (let j = 0; j < tseg; j++) {
        const v = (ii, jj) => { const a = (ii / seg) * Math.PI * 2, b = (jj / tseg) * Math.PI * 2, cx = Math.cos(a), sz = Math.sin(a), cr = Math.cos(b), sr = Math.sin(b); return { p: [(R + r * cr) * cx, r * sr, (R + r * cr) * sz], n: [cr * cx, sr, cr * sz] }; };
        const a = v(i, j), b = v(i + 1, j), c = v(i + 1, j + 1), d = v(i, j + 1);
        this.quad(a.p, b.p, c.p, d.p, a.n, b.n, c.n, d.n);
      }
      this.parts++; return this;
    }
    // round tube along a path; res > 0 smooths the path with a curve first
    tube(path, r, seg = 10, res = 0, closed = false) {
      let pts = path;
      if (res > 0) {
        pts = []; const P = path, L = P.length;
        const get = (i) => (closed ? P[((i % L) + L) % L] : P[Math.max(0, Math.min(L - 1, i))]);
        const last = closed ? L : L - 1;
        for (let i = 0; i < last; i++) for (let s = 0; s < res; s++) {
          const t = s / res, p0 = get(i - 1), p1 = get(i), p2 = get(i + 1), p3 = get(i + 2), q = [];
          for (let k = 0; k < 3; k++) q.push(0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t * t * t));
          pts.push(q);
        }
        if (!closed) pts.push(P[L - 1]);
      }
      const L = pts.length, rings = [];
      let nprev = null;
      for (let i = 0; i < L; i++) {
        const a = pts[closed ? (i - 1 + L) % L : Math.max(i - 1, 0)], b = pts[closed ? (i + 1) % L : Math.min(i + 1, L - 1)];
        const t = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
        let nn = nprev ? nprev : Math.abs(t[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
        const d = dot(nn, t); nn = norm([nn[0] - t[0] * d, nn[1] - t[1] * d, nn[2] - t[2] * d]); nprev = nn;
        const bb = cross(t, nn), ring = [];
        for (let j = 0; j < seg; j++) { const an = (j / seg) * Math.PI * 2, c = Math.cos(an), s = Math.sin(an), dn = [nn[0] * c + bb[0] * s, nn[1] * c + bb[1] * s, nn[2] * c + bb[2] * s]; ring.push({ p: [pts[i][0] + dn[0] * r, pts[i][1] + dn[1] * r, pts[i][2] + dn[2] * r], n: dn }); }
        rings.push({ ring, t, c: pts[i] });
      }
      const count = closed ? L : L - 1;
      for (let i = 0; i < count; i++) { const A = rings[i].ring, B = rings[(i + 1) % L].ring; for (let j = 0; j < seg; j++) { const j1 = (j + 1) % seg; this.quad(A[j].p, A[j1].p, B[j1].p, B[j].p, A[j].n, A[j1].n, B[j1].n, B[j].n); } }
      if (!closed) for (const [R, sgn] of [[rings[0], -1], [rings[L - 1], 1]]) { const nn = [R.t[0] * sgn, R.t[1] * sgn, R.t[2] * sgn]; for (let j = 0; j < seg; j++) this.tri(R.c, R.ring[j].p, R.ring[(j + 1) % seg].p, nn, nn, nn); }
      this.parts++; return this;
    }
    // flat outline [[x,y],...] pushed along Z (centred), with an optional chamfer round both faces
    extrude(poly, depth, bevel = 0, smooth = 32) {
      let P = poly.slice(); let area = 0;
      for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; area += a[0] * b[1] - b[0] * a[1]; }
      if (area < 0) P.reverse();
      const n = P.length, en = [];
      for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n], ex = b[0] - a[0], ey = b[1] - a[1], l = Math.hypot(ex, ey) || 1; en.push([ey / l, -ex / l]); }
      const cs = Math.cos(smooth * RAD), b = Math.min(bevel, depth / 2), z0 = -depth / 2, z1 = depth / 2;
      const vn = (i, side) => {             // side normal at vertex i for the edge starting (0) or ending (1) there
        const e = side ? (i - 1 + n) % n : i, o = side ? i : (i - 1 + n) % n, d = en[e][0] * en[o][0] + en[e][1] * en[o][1];
        if (d < cs) return { n: en[e], e: 1 };
        const s = [en[e][0] + en[o][0], en[e][1] + en[o][1]], l = Math.hypot(s[0], s[1]) || 1; return { n: [s[0] / l, s[1] / l], e: 0 };
      };
      const inset = P.map((p, i) => { const a = en[(i - 1 + n) % n], c = en[i], k = 1 + a[0] * c[0] + a[1] * c[1]; const kk = Math.max(k, 0.3); return [p[0] - ((a[0] + c[0]) / kk) * b, p[1] - ((a[1] + c[1]) / kk) * b]; });
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, A = vn(i, 0), B = vn(j, 1), a = P[i], c = P[j];
        this.quad([a[0], a[1], z0 + b], [c[0], c[1], z0 + b], [c[0], c[1], z1 - b], [a[0], a[1], z1 - b], [A.n[0], A.n[1], 0], [B.n[0], B.n[1], 0], [B.n[0], B.n[1], 0], [A.n[0], A.n[1], 0], [A.e || b > 0 ? 1 : 0, B.e || b > 0 ? 1 : 0, B.e || b > 0 ? 1 : 0, A.e || b > 0 ? 1 : 0]);
        if (b > 0) for (const [zs, zc, s] of [[z1 - b, z1, 1], [z0 + b, z0, -1]]) {
          const cn = norm([en[i][0], en[i][1], s]);
          this.quad([a[0], a[1], zs], [c[0], c[1], zs], [inset[j][0], inset[j][1], zc], [inset[i][0], inset[i][1], zc], cn, cn, cn, cn, [1, 1, 1, 1]);
        }
      }
      // caps: clip ears off the inset outline
      const idx = inset.map((_, i) => i), tris = [], Q = inset;
      const crossZ = (a, b2, c) => (b2[0] - a[0]) * (c[1] - a[1]) - (b2[1] - a[1]) * (c[0] - a[0]);
      const inside = (p, a, b2, c) => crossZ(a, b2, p) >= 0 && crossZ(b2, c, p) >= 0 && crossZ(c, a, p) >= 0;
      let guard = 0;
      while (idx.length > 3 && guard++ < 2000) {
        let cut = false;
        for (let i = 0; i < idx.length; i++) {
          const ia = idx[(i - 1 + idx.length) % idx.length], ib = idx[i], ic = idx[(i + 1) % idx.length];
          if (crossZ(Q[ia], Q[ib], Q[ic]) <= 1e-12) continue;
          let ok = true; for (const k of idx) if (k !== ia && k !== ib && k !== ic && inside(Q[k], Q[ia], Q[ib], Q[ic])) { ok = false; break; }
          if (!ok) continue;
          tris.push([ia, ib, ic]); idx.splice(i, 1); cut = true; break;
        }
        if (!cut) break;
      }
      if (idx.length === 3) tris.push([idx[0], idx[1], idx[2]]);
      for (const t of tris) for (const [z, s] of [[z1, 1], [z0, -1]]) { const nn = [0, 0, s]; this.tri([Q[t[0]][0], Q[t[0]][1], z], [Q[t[1]][0], Q[t[1]][1], z], [Q[t[2]][0], Q[t[2]][1], z], nn, nn, nn); }
      this.parts++; return this;
    }
    done() {
      const g = [];
      for (const s of this.glows) for (const c of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) g.push(s.p[0], s.p[1], s.p[2], c[0], c[1], s.size, s.color[0], s.color[1], s.color[2], s.grp, s.pulse);
      return { data: new Float32Array(this.out), count: this.out.length / STRIDE, tris: this.tris, parts: this.parts, min: this.min, max: this.max, glow: new Float32Array(g), glowCount: g.length / 11 };
    }
  }
  XD.Builder = Builder;
  // a bent strip as an outline: the path offset to both sides
  XD.stripOutline = function (path, thick) {
    const L = [], R = [], n = path.length;
    for (let i = 0; i < n; i++) {
      const a = path[Math.max(i - 1, 0)], b = path[Math.min(i + 1, n - 1)], ex = b[0] - a[0], ey = b[1] - a[1], l = Math.hypot(ex, ey) || 1, nx = -ey / l, ny = ex / l;
      L.push([path[i][0] + (nx * thick) / 2, path[i][1] + (ny * thick) / 2]); R.push([path[i][0] - (nx * thick) / 2, path[i][1] - (ny * thick) / 2]);
    }
    return L.concat(R.reverse());
  };

  // ---------- WebGL helpers ----------
  function compile(gl, type, src) {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { const log = gl.getShaderInfoLog(s); gl.deleteShader(s); throw new Error('shader: ' + log); }
    return s;
  }
  function program(gl, vs, fs) {
    const p = gl.createProgram(); gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vs)); gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('link: ' + gl.getProgramInfoLog(p));
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const info = gl.getActiveUniform(p, i), name = info.name.replace(/\[0\]$/, ''); u[name] = gl.getUniformLocation(p, info.name); }
    return { p, u };
  }
  XD.glProgram = program;
  // the steel textures arrive as data URIs (assets/js/tex-data.js), decoded once and shared
  let texPromise = null;
  XD.loadTextures = function () {
    if (texPromise) return texPromise;
    const load = (src) => new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('texture failed to decode')); im.src = src; });
    const T = window.XD_TEX || {};
    texPromise = Promise.all([load(T.plateN), load(T.plateARM)]).then(([n, arm]) => ({ plateN: n, plateARM: arm }));
    return texPromise;
  };
  function texture(gl, img) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    const ext = gl.getExtension('EXT_texture_filter_anisotropic'); if (ext) gl.texParameterf(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    return t;
  }
  XD.glTexture = texture;

  // ---------- shaders for the model viewer ----------
  const VS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in vec3 aBary; layout(location=3) in vec3 aInfo;
uniform mat4 uVP, uModel, uLightVP; uniform mat4 uGroup[6];
out vec3 vW, vN, vO, vON, vBary, vAx, vAy, vAz; flat out int vMat; out float vEdge; out vec4 vL;
void main(){
  int g = int(aInfo.y + .5);
  vec4 w = uModel * uGroup[g] * vec4(aPos, 1.);
  mat3 R = mat3(uModel) * mat3(uGroup[g]);
  vW = w.xyz; vN = R * aNrm; vO = aPos; vON = aNrm; vBary = aBary; vAx = R[0]; vAy = R[1]; vAz = R[2];
  vMat = int(aInfo.x + .5); vEdge = aInfo.z; vL = uLightVP * w; gl_Position = uVP * w;
}`;
  const SHADOW_FN = `
float shadow(vec4 L){
  vec3 p = L.xyz / L.w * .5 + .5; if (p.z > 1. || p.x < 0. || p.x > 1. || p.y < 0. || p.y > 1.) return 1.;
  vec2 tx = 1. / vec2(textureSize(uShadow, 0)); float s = 0.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) s += texture(uShadow, vec3(p.xy + vec2(x, y) * tx * 1.4, p.z - .0035));
  return s / 9.;
}`;
  const FS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vW, vN, vO, vON, vBary, vAx, vAy, vAz; flat in int vMat; in float vEdge; in vec4 vL;
uniform vec3 uCam, uAccent, uLightDir; uniform vec4 uMatA[12]; uniform vec4 uMatB[12]; uniform vec3 uMatE[12]; uniform float uMatW[12];
uniform sampler2D uTexN, uTexARM; uniform sampler2DShadow uShadow;
uniform float uTime, uMode, uTexScale, uFloorY, uStripe;
out vec4 o;
${SHADOW_FN}
// the studio the models sit in: a dim room, one big soft light overhead, a cool strip to the left, an orange kicker behind
vec3 env(vec3 d, float r){
  float soft = mix(.015, .5, r * r);
  vec3 c = mix(vec3(.012, .013, .017), vec3(.075, .085, .105), smoothstep(-.2, 1., d.y));
  c += vec3(1., .95, .88) * smoothstep(.86 - soft * .9, .97, dot(d, normalize(vec3(.35, .86, .36)))) * mix(3.4, .9, r);
  c += vec3(.5, .7, 1.) * (1. - smoothstep(0., .2 + soft, abs(d.y - .1))) * smoothstep(.3 - soft, .8, -d.x) * mix(1.8, .5, r);
  c += uAccent * smoothstep(.9 - soft, 1., dot(d, normalize(vec3(.5, .16, -.85)))) * mix(2.8, .8, r);
  c += vec3(.1, .055, .028) * smoothstep(.05, 1., -d.y);
  return c;
}
vec3 spec(vec3 N, vec3 V, vec3 L, float rough, vec3 F0){
  vec3 H = normalize(V + L); float a = rough * rough, a2 = a * a, nh = max(dot(N, H), 0.), d = nh * nh * (a2 - 1.) + 1.;
  float D = min(a2 / (3.14159 * d * d), 40.), nv = max(dot(N, V), 1e-3), nl = max(dot(N, L), 1e-3), k = (rough + 1.) * (rough + 1.) / 8.;
  float G = (nv / (nv * (1. - k) + k)) * (nl / (nl * (1. - k) + k));
  vec3 F = F0 + (1. - F0) * pow(1. - max(dot(H, V), 0.), 5.);
  return D * G * F / (4. * nv * nl);
}
vec3 aces(vec3 x){ return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
void main(){
  vec4 A = uMatA[vMat], B = uMatB[vMat];
  vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N;
  vec3 V = normalize(uCam - vW);
  // the steel textures, projected along the three axes of the part and blended
  vec3 bw = pow(abs(normalize(vON)), vec3(6.)); bw /= (bw.x + bw.y + bw.z);
  vec3 q = vO * uTexScale;
  vec3 arm = texture(uTexARM, q.zy).rgb * bw.x + texture(uTexARM, q.xz).rgb * bw.y + texture(uTexARM, q.xy).rgb * bw.z;
  vec3 nx = texture(uTexN, q.zy).xyz * 2. - 1., ny = texture(uTexN, q.xz).xyz * 2. - 1., nz = texture(uTexN, q.xy).xyz * 2. - 1.;
  vec3 dn = vec3(0., nx.y, nx.x) * bw.x + vec3(ny.x, 0., ny.y) * bw.y + vec3(nz.x, nz.y, 0.) * bw.z;
  float tex = B.z * (1. - step(.5, uMode));
  N = normalize(N + (dn.x * vAx + dn.y * vAy + dn.z * vAz) * tex * .85);
  vec3 base = A.rgb; float metal = A.a, rough = B.x; bool paint = B.w > .5 && B.w < 1.5, glass = B.w > 1.5;
  if (paint) base = mix(vec3(.03, .032, .036), base, step(.5, fract((vO.x + vO.y * .9 + vO.z) * uStripe)));
  float wear = smoothstep(.5, 1., vEdge * (.5 + arm.b * 1.5) + arm.b * .22) * tex * uMatW[vMat];
  base *= mix(1., .6 + arm.r * .75, tex);
  rough = clamp(rough + (arm.g - .45) * .55 * tex, .06, 1.);
  if (!glass) { base = mix(base, vec3(.74, .75, .78), wear * .85); metal = mix(metal, 1., wear * .85); rough = mix(rough, .28, wear * .6); }
  if (uMode > .5) { base = vec3(.58, .59, .62); metal = 0.; rough = .62; }
  vec3 F0 = mix(vec3(.04), base, metal), diff = base * (1. - metal);
  float sh = shadow(vL), nv = max(dot(N, V), 0.);
  vec3 col = vec3(0.), L; float nl;
  L = uLightDir; nl = max(dot(N, L), 0.); col += (diff + spec(N, V, L, rough, F0)) * nl * vec3(1., .95, .88) * 3.1 * sh;
  L = normalize(vec3(-.72, .25, .55)); nl = max(dot(N, L), 0.); col += (diff + spec(N, V, L, rough, F0)) * nl * vec3(.5, .68, 1.) * .75;
  L = normalize(vec3(.4, .3, -.85)); nl = max(dot(N, L), 0.); col += (diff + spec(N, V, L, rough, F0)) * nl * uAccent * 1.7;
  vec3 R = reflect(-V, N), F = F0 + (max(vec3(1. - rough), F0) - F0) * pow(1. - nv, 5.);
  float occ = mix(.4, 1., smoothstep(-.4, .5, N.y * .5 + (vW.y - uFloorY) * .9));
  col += diff * env(N, 1.) * 1.15 * occ + F * env(R, rough) * occ * (.5 + .5 * sh);
  if (uMode < .5) col += uMatE[vMat] * B.y * (1. + .3 * sin(uTime * 2.6 + float(vMat)));
  if (uMode > 1.5) { vec3 d = fwidth(vBary), e3 = smoothstep(vec3(0.), d * 1.35, vBary); float e = 1. - min(min(e3.x, e3.y), e3.z); col = mix(col * .32, uAccent * 1.6 + .12, e); }
  o = vec4(pow(aces(col), vec3(1. / 2.2)), 1.);
}`;
  const VS_DEPTH = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=3) in vec3 aInfo; uniform mat4 uLightVP, uModel; uniform mat4 uGroup[6];
void main(){ gl_Position = uLightVP * uModel * uGroup[int(aInfo.y + .5)] * vec4(aPos, 1.); }`;
  const FS_DEPTH = `#version 300 es
precision highp float; void main(){}`;
  const VS_FLOOR = `#version 300 es
layout(location=0) in vec2 aP; uniform mat4 uVP, uLightVP; uniform float uR, uFloorY; out vec3 vW; out vec4 vL;
void main(){ vec4 w = vec4(aP.x * uR * 2.4, uFloorY, aP.y * uR * 2.4, 1.); vW = w.xyz; vL = uLightVP * w; gl_Position = uVP * w; }`;
  const FS_FLOOR = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vW; in vec4 vL; uniform sampler2DShadow uShadow; uniform float uR, uFoot, uTime, uRing; uniform vec3 uAccent; out vec4 o;
${SHADOW_FN}
void main(){
  float ang = atan(vW.z, vW.x), r = length(vW.xz) / uFoot;      // r = 1 at the edge of the model's footprint
  float fade = 1. - smoothstep(1.0, 2.2, length(vW.xz) / uR);
  float a = (1. - shadow(vL)) * .66 * fade;
  a = max(a, (1. - smoothstep(0., 1.4, r)) * .34);
  float ring = (1. - smoothstep(0., .011, abs(r - 1.06))) + (1. - smoothstep(0., .006, abs(r - 1.2))) * .55;
  float ticks = step(abs(r - 1.13), .028) * step(.8, fract(ang * 48. / 6.28318 + uTime * .03));
  float sweep = (1. - smoothstep(0., .14, abs(r - 1.06))) * pow(max(0., cos(ang - uTime * .6)), 12.) * .5;
  vec3 g = uAccent * (ring * .85 + ticks * .55 + sweep) * (1. - smoothstep(1.25, 1.6, r)) * uRing;
  o = vec4(g, a);
}`;
  const VS_GLOW = `#version 300 es
layout(location=0) in vec3 aC; layout(location=1) in vec3 aQ; layout(location=2) in vec3 aCol; layout(location=3) in vec2 aG;
uniform mat4 uView, uProj, uModel; uniform mat4 uGroup[6]; uniform float uTime; out vec2 vQ; out vec3 vCol;
void main(){
  vec4 v = uView * uModel * uGroup[int(aG.x + .5)] * vec4(aC, 1.);
  v.xy += aQ.xy * aQ.z; v.z += aQ.z * .45;
  vQ = aQ.xy; vCol = aCol * (1. + aG.y * sin(uTime * 5. + aC.x * 9. + aC.z * 5.));
  gl_Position = uProj * v;
}`;
  const FS_GLOW = `#version 300 es
precision highp float; in vec2 vQ; in vec3 vCol; out vec4 o;
void main(){ float d = dot(vQ, vQ); float g = exp(-d * 6.) * .9 + exp(-d * 40.) * 1.4; g *= 1. - smoothstep(.7, 1., d); o = vec4(vCol * g, 0.); }`;

  // ---------- the viewer ----------
  class Viewer {
    constructor(canvas, opts = {}) {
      const gl = canvas.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true, powerPreference: 'high-performance' });
      if (!gl) throw new Error('WebGL 2 is not available');
      this.canvas = canvas; this.gl = gl; this.opts = opts;
      this.main = program(gl, VS, FS); this.depth = program(gl, VS_DEPTH, FS_DEPTH); this.floor = program(gl, VS_FLOOR, FS_FLOOR); this.glowP = program(gl, VS_GLOW, FS_GLOW);
      this.models = {}; this.model = null; this.mode = 0; this.yaw = opts.yaw || 0.6; this.pitch = opts.pitch === undefined ? 0.3 : opts.pitch; this.vyaw = 0; this.zoom = 1;
      this.auto = opts.auto === undefined ? 0.35 : opts.auto; this.hold = 0; this.dragging = false; this.ring = opts.ring === undefined ? 1 : opts.ring;
      this.accent = opts.accent || [1.0, 0.42, 0.1]; this.scale = 1; this.lastT = 0; this.offset = opts.offset || [0, 0]; this.tilt = [0, 0];
      // shadow map
      this.SM = 512; this.shadowTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, this.SM, this.SM, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
      this.shadowFB = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFB);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shadowTex, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      // floor quad
      this.floorVAO = gl.createVertexArray(); gl.bindVertexArray(this.floorVAO); const fb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, fb);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null);
      this.ready = XD.loadTextures().then((T) => { this.texN = texture(gl, T.plateN); this.texARM = texture(gl, T.plateARM); });
      if (opts.interactive !== false) this._bind();
      canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
    }
    _bind() {
      const c = this.canvas; let lx = 0, ly = 0;
      c.addEventListener('pointerdown', (e) => { this.dragging = true; lx = e.clientX; ly = e.clientY; c.setPointerCapture(e.pointerId); this.vyaw = 0; });
      c.addEventListener('pointermove', (e) => {
        if (!this.dragging) return;
        const dx = e.clientX - lx, dy = e.clientY - ly; lx = e.clientX; ly = e.clientY;
        this.yaw += dx * 0.009; this.vyaw = dx * 0.009; this.pitch = Math.max(-0.15, Math.min(1.15, this.pitch + dy * 0.006)); this.hold = 2.4;
      });
      const up = () => { this.dragging = false; };
      c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
      c.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') { this.yaw -= 0.2; this.hold = 2.4; } else if (e.key === 'ArrowRight') { this.yaw += 0.2; this.hold = 2.4; } });
    }
    // uploads a built model (from XD.getModel) to this canvas's GPU memory, once
    _gpu(id) {
      if (this.models[id]) return this.models[id];
      const gl = this.gl, def = XD.getModel(id), mesh = def.mesh;
      const vao = gl.createVertexArray(); gl.bindVertexArray(vao); const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, mesh.data, gl.STATIC_DRAW);
      const B = STRIDE * 4; [[0, 3, 0], [1, 3, 12], [2, 3, 24], [3, 3, 36]].forEach(([loc, n, off]) => { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, gl.FLOAT, false, B, off); });
      let gvao = null;
      if (mesh.glowCount) {
        gvao = gl.createVertexArray(); gl.bindVertexArray(gvao); const gb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, gb); gl.bufferData(gl.ARRAY_BUFFER, mesh.glow, gl.STATIC_DRAW);
        [[0, 3, 0], [1, 3, 12], [2, 3, 24], [3, 2, 36]].forEach(([loc, n, off]) => { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, gl.FLOAT, false, 44, off); });
      }
      gl.bindVertexArray(null);
      const A = new Float32Array(48), Bm = new Float32Array(48), E = new Float32Array(36), Wr = new Float32Array(12);
      def.mats.forEach((m, i) => { A.set([m.c[0], m.c[1], m.c[2], m.metal || 0], i * 4); Bm.set([m.rough === undefined ? 0.5 : m.rough, m.glow || 0, m.tex === undefined ? 1 : m.tex, m.kind || 0], i * 4); E.set(m.e || [0, 0, 0], i * 3); Wr[i] = m.wear === undefined ? (m.metal ? 1 : 0.35) : m.wear; });
      const c = [0, 1, 2].map((k) => (mesh.min[k] + mesh.max[k]) / 2), ext = [0, 1, 2].map((k) => (mesh.max[k] - mesh.min[k]) / 2), R = Math.hypot(ext[0], ext[1], ext[2]);
      return (this.models[id] = { def, mesh, vao, gvao, A, B: Bm, E, W: Wr, c, R, foot: Math.hypot(ext[0], ext[2]), half: ext[1], floorY: mesh.min[1] - c[1] });
    }
    setModel(id) { this.model = this._gpu(id); this.zoom = this.opts.zoom || 1; return this.model; }
    setMode(name) { this.mode = name === 'clay' ? 1 : name === 'wire' ? 2 : 0; }
    resize() {
      const c = this.canvas, dpr = Math.min(window.devicePixelRatio || 1, 1.5) * this.scale;
      const w = Math.max(2, Math.round(c.clientWidth * dpr)), h = Math.max(2, Math.round(c.clientHeight * dpr));
      if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    }
    render(t, fixed) {
      const gl = this.gl, mo = this.model; if (!mo || !this.texN || this.lost) return;
      const dt = Math.min(0.05, Math.max(0, t - this.lastT)); this.lastT = t;
      if (!fixed) {
        this.resize();
        if (!this.dragging) { this.hold = Math.max(0, this.hold - dt); this.yaw += this.vyaw; this.vyaw *= 0.93; if (this.hold <= 0) this.yaw += this.auto * dt; }
      }
      const W = this.canvas.width, H = this.canvas.height, aspect = W / H, def = mo.def, R = mo.R;
      // far enough back that the model fits at any turn: its height as seen from the usual pitch, and its footprint across
      const fov = 30 * RAD, th = Math.tan(fov / 2), vp = Math.abs(def.view ? def.view[1] : 0.3), tall = mo.half * Math.cos(vp) + mo.foot * Math.sin(vp);
      const fit = (Math.max(tall / th, mo.foot / (th * aspect)) * 1.12 + mo.foot * 0.5) * (def.fit || 1) * this.zoom;
      const pitch = this.pitch + this.tilt[1], eye = [0, Math.sin(pitch) * fit, Math.cos(pitch) * fit], look = [0, (def.lookY || 0) * R, 0];
      const view = M.lookAt(eye, look, [0, 1, 0]);
      let proj = M.persp(fov, aspect, fit * 0.1, fit * 4 + R * 4);
      proj = M.mul(M.trans(this.offset[0], this.offset[1], 0), proj);
      const VP = M.mul(proj, view);
      const model = M.mul(M.rotY(this.yaw + this.tilt[0]), M.trans(-mo.c[0], -mo.c[1], -mo.c[2]));
      const Ld = norm([0.42, 0.82, 0.4]), lightV = M.lookAt([Ld[0] * R * 4, Ld[1] * R * 4, Ld[2] * R * 4], [0, 0, 0], [0, 1, 0]), s = R * 1.5;
      const lightVP = M.mul(M.ortho(-s, s, -s, s, 0.1, R * 8), lightV);
      const groups = new Float32Array(96); const G = def.anim ? def.anim(t) : null;
      for (let i = 0; i < 6; i++) groups.set(G && G[i] ? G[i] : M.ident(), i * 16);

      // 1. depth from the light
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFB); gl.viewport(0, 0, this.SM, this.SM); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(this.depth.p); gl.uniformMatrix4fv(this.depth.u.uLightVP, false, lightVP); gl.uniformMatrix4fv(this.depth.u.uModel, false, model); gl.uniformMatrix4fv(this.depth.u.uGroup, false, groups);
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(2, 4); gl.bindVertexArray(mo.vao); gl.drawArrays(gl.TRIANGLES, 0, mo.mesh.count); gl.disable(gl.POLYGON_OFFSET_FILL);

      // 2. the picture
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.texN); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.texARM); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
      // floor: shadow and ring, blended onto whatever the page shows behind the canvas
      if (this.opts.floor !== false) {
        const f = this.floor; gl.useProgram(f.p); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
        gl.uniformMatrix4fv(f.u.uVP, false, VP); gl.uniformMatrix4fv(f.u.uLightVP, false, lightVP); gl.uniform1f(f.u.uR, R); gl.uniform1f(f.u.uFoot, mo.foot); gl.uniform1f(f.u.uFloorY, mo.floorY - 0.002 * R); gl.uniform1f(f.u.uTime, t); gl.uniform1f(f.u.uRing, this.ring);
        gl.uniform3fv(f.u.uAccent, this.accent); gl.uniform1i(f.u.uShadow, 2); gl.bindVertexArray(this.floorVAO); gl.drawArrays(gl.TRIANGLES, 0, 6); gl.depthMask(true); gl.disable(gl.BLEND);
      }
      const p = this.main, u = p.u; gl.useProgram(p.p); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
      gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniformMatrix4fv(u.uModel, false, model); gl.uniformMatrix4fv(u.uLightVP, false, lightVP); gl.uniformMatrix4fv(u.uGroup, false, groups);
      gl.uniform3fv(u.uCam, eye); gl.uniform3fv(u.uAccent, this.accent); gl.uniform3fv(u.uLightDir, Ld);
      gl.uniform4fv(u.uMatA, mo.A); gl.uniform4fv(u.uMatB, mo.B); gl.uniform3fv(u.uMatE, mo.E); gl.uniform1fv(u.uMatW, mo.W);
      gl.uniform1i(u.uTexN, 0); gl.uniform1i(u.uTexARM, 1); gl.uniform1i(u.uShadow, 2);
      gl.uniform1f(u.uTime, t); gl.uniform1f(u.uMode, this.mode); gl.uniform1f(u.uTexScale, def.texScale || 1.4); gl.uniform1f(u.uFloorY, mo.floorY); gl.uniform1f(u.uStripe, def.stripe || 9);
      gl.bindVertexArray(mo.vao); gl.drawArrays(gl.TRIANGLES, 0, mo.mesh.count); gl.disable(gl.CULL_FACE);
      // glow sprites over lit parts
      if (mo.gvao && this.mode === 0) {
        const g = this.glowP; gl.useProgram(g.p); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
        gl.uniformMatrix4fv(g.u.uView, false, view); gl.uniformMatrix4fv(g.u.uProj, false, proj); gl.uniformMatrix4fv(g.u.uModel, false, model); gl.uniformMatrix4fv(g.u.uGroup, false, groups); gl.uniform1f(g.u.uTime, t);
        gl.bindVertexArray(mo.gvao); gl.drawArrays(gl.TRIANGLES, 0, mo.mesh.glowCount); gl.depthMask(true); gl.disable(gl.BLEND);
      }
      gl.bindVertexArray(null);
    }
    // a still of one model, as a picture address
    snapshot(id, w, h, yaw, pitch) {
      const c = this.canvas, keep = { w: c.width, h: c.height, model: this.model, yaw: this.yaw, pitch: this.pitch, mode: this.mode, ring: this.ring, off: this.offset, tilt: this.tilt, zoom: this.zoom };
      c.width = w; c.height = h; this.setModel(id); this.yaw = yaw; this.pitch = pitch; this.mode = 0; this.ring = 0.5; this.offset = [0, 0]; this.tilt = [0, 0];
      this.render(1.7, true); const url = c.toDataURL('image/webp', 0.9);
      c.width = keep.w; c.height = keep.h; this.model = keep.model; this.yaw = keep.yaw; this.pitch = keep.pitch; this.mode = keep.mode; this.ring = keep.ring; this.offset = keep.off; this.tilt = keep.tilt; this.zoom = keep.zoom;
      return url;
    }
  }
  XD.Viewer = Viewer;

  // ---------- one fragment shader over a whole canvas ----------
  const VS_QUAD = `#version 300 es
layout(location=0) in vec2 aP; void main(){ gl_Position = vec4(aP, 0., 1.); }`;
  class Quad {
    constructor(canvas, opts = {}) {
      const gl = canvas.getContext('webgl2', { antialias: false, alpha: opts.alpha !== false, premultipliedAlpha: true, powerPreference: 'high-performance' });
      if (!gl) throw new Error('WebGL 2 is not available');
      this.canvas = canvas; this.gl = gl; this.progs = {}; this.scale = opts.scale || 1; this.maxDpr = opts.maxDpr || 1.25; this.tex = {};
      this.vao = gl.createVertexArray(); gl.bindVertexArray(this.vao); const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
    }
    add(name, frag) { this.progs[name] = program(this.gl, VS_QUAD, frag); return this; }
    texture(name, img) { this.tex[name] = texture(this.gl, img); return this; }
    resize() {
      const c = this.canvas, dpr = Math.min(window.devicePixelRatio || 1, this.maxDpr) * this.scale;
      const w = Math.max(2, Math.round(c.clientWidth * dpr)), h = Math.max(2, Math.round(c.clientHeight * dpr));
      if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    }
    // uniforms: numbers, arrays of 2 to 4 numbers, or { tex: name }
    draw(name, uniforms, fixed) {
      const gl = this.gl, p = this.progs[name]; if (!p || this.lost) return;
      if (!fixed) this.resize();
      gl.viewport(0, 0, this.canvas.width, this.canvas.height); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.useProgram(p.p);
      if (p.u.uRes) gl.uniform2f(p.u.uRes, this.canvas.width, this.canvas.height);
      let unit = 0;
      for (const k in uniforms) {
        const loc = p.u[k], v = uniforms[k]; if (!loc) continue;
        if (typeof v === 'number') gl.uniform1f(loc, v);
        else if (v.tex) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, this.tex[v.tex]); gl.uniform1i(loc, unit++); }
        else if (v.length === 2) gl.uniform2fv(loc, v); else if (v.length === 3) gl.uniform3fv(loc, v); else gl.uniform4fv(loc, v);
      }
      gl.bindVertexArray(this.vao); gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    dispose() { const e = this.gl.getExtension('WEBGL_lose_context'); if (e) e.loseContext(); }
  }
  XD.Quad = Quad;
})();
