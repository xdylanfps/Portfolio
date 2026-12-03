// xDylanFPS: the page's own script. It fills the page from content.js, runs the entrance, and drives the live
// canvases (hero model, showroom, effects, recoil lab). No libraries: engine.js, models.js and fx.js are its parts.
(function () {
  'use strict';
  const XD = window.XD, C = window.XD_CONTENT;
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const pad2 = (n) => String(n).padStart(2, '0');
  const num = (n) => Math.round(n).toLocaleString('en-GB');
  const icon = (id) => `<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-${id}"/></svg>`;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const now = () => performance.now() / 1000;
  const easeOut = (x) => 1 - Math.pow(1 - x, 3), easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const params = new URLSearchParams(location.search);
  const body = document.body, gate = $('#gate');

  const state = { gl: true, ready: false, entering: false, opening: false, revealed: false, gateAlive: true, enterT: 0, q: 1, fps: 60 };
  const vis = { hero: true, show: false, fx: false, lab: false };
  const thumbs = { model: {}, fx: {} };
  let gateQ = null, heroV = null, showV = null, fxQ = null;

  // The shader entry of the script viewer shows the code that really draws the Shockwave effect.
  const scripts = C.scripts.map((s) => Object.assign({}, s, { code: s.id === 'shader' && XD.effectSource ? XD.effectSource('shock') : s.code }));

  // ---------- sound: synthesised, and silent until the visitor asks for it ----------
  const SFX = {
    noise(ctx) {
      if (!ctx._xdNoise) { const b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; ctx._xdNoise = b; }
      const s = ctx.createBufferSource(); s.buffer = ctx._xdNoise; s.loop = true; return s;
    },
    env(ctx, out, t, peak, attack, decay) {
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay); g.connect(out); return g;
    },
    burst(ctx, out, t, o) {
      const attack = o.attack || 0.004, decay = o.decay || 0.1, n = this.noise(ctx), f = ctx.createBiquadFilter();
      f.type = o.type || 'bandpass'; f.frequency.setValueAtTime(o.f, t); if (o.f2) f.frequency.exponentialRampToValueAtTime(o.f2, t + attack + decay); f.Q.value = o.q || 1;
      n.connect(f); f.connect(this.env(ctx, out, t, o.peak, attack, decay)); n.start(t); n.stop(t + attack + decay + 0.05);
    },
    tone(ctx, out, t, o) {
      const attack = o.attack || 0.004, decay = o.decay || 0.1, osc = ctx.createOscillator();
      osc.type = o.type || 'sine'; osc.frequency.setValueAtTime(o.f, t); if (o.f2) osc.frequency.exponentialRampToValueAtTime(o.f2, t + attack + decay);
      osc.connect(this.env(ctx, out, t, o.peak, attack, decay)); osc.start(t); osc.stop(t + attack + decay + 0.05);
    },
    tick(ctx, out, t) { this.tone(ctx, out, t, { type: 'square', f: 1500, peak: 0.02, decay: 0.03 }); },
    click(ctx, out, t) { this.tone(ctx, out, t, { type: 'square', f: 900, f2: 420, peak: 0.04, decay: 0.07 }); },
    shot(ctx, out, t) { this.burst(ctx, out, t, { f: 1400, f2: 500, q: 0.7, peak: 0.15, decay: 0.09 }); this.tone(ctx, out, t, { f: 150, f2: 48, peak: 0.2, decay: 0.11 }); },
    whoosh(ctx, out, t) { this.burst(ctx, out, t, { f: 300, f2: 2400, q: 1.4, peak: 0.34, attack: 0.12, decay: 0.3 }); },
    // three latches, a servo winding up, then the plates letting go
    door(ctx, out, t) {
      for (let i = 0; i < 3; i++) this.burst(ctx, out, t + i * 0.22, { f: 2400, q: 3, peak: 0.09, decay: 0.05 });
      this.tone(ctx, out, t, { type: 'sawtooth', f: 70, f2: 190, peak: 0.04, attack: 0.5, decay: 0.4 });
      const o = t + 0.9;
      this.burst(ctx, out, o, { type: 'lowpass', f: 500, f2: 120, peak: 0.26, decay: 0.3 });
      this.tone(ctx, out, o, { f: 64, f2: 34, peak: 0.3, decay: 0.5 });
      this.burst(ctx, out, o + 0.05, { type: 'lowpass', f: 140, peak: 0.16, attack: 0.25, decay: 1.3 });
      this.burst(ctx, out, o, { type: 'highpass', f: 3200, peak: 0.035, attack: 0.05, decay: 1.1 });
    },
    hum(ctx, out) {
      const g = ctx.createGain(); g.gain.value = 0; g.connect(out);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 170; lp.connect(g);
      [55, 55.5, 82.6].forEach((f, i) => { const o = ctx.createOscillator(), og = ctx.createGain(); o.type = 'sawtooth'; o.frequency.value = f; og.gain.value = i === 2 ? 0.25 : 0.5; o.connect(og); og.connect(lp); o.start(); });
      return g;
    },
  };
  XD.SFX = SFX;
  const sound = {
    ctx: null, on: false, out: null, humG: null,
    enable() {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      try {
        if (!this.ctx) {
          this.ctx = new AC(); const comp = this.ctx.createDynamicsCompressor(); comp.connect(this.ctx.destination);
          this.out = this.ctx.createGain(); this.out.gain.value = 0.7; this.out.connect(comp); this.humG = SFX.hum(this.ctx, this.out);
        }
        this.ctx.resume(); this.on = true; this.humG.gain.setTargetAtTime(0.05, this.ctx.currentTime, 0.8);
      } catch (e) { this.on = false; }
      this.ui();
    },
    disable() {
      this.on = false;
      if (this.ctx) { this.humG.gain.setTargetAtTime(0, this.ctx.currentTime, 0.1); setTimeout(() => { if (!this.on && this.ctx) this.ctx.suspend(); }, 500); }
      this.ui();
    },
    play(name, delay) { if (!this.on || !this.ctx) return; try { SFX[name](this.ctx, this.out, this.ctx.currentTime + (delay || 0) + 0.01); } catch (e) { /* a sound is never worth an error */ } },
    ui() { const b = $('#soundBtn'); b.setAttribute('aria-pressed', String(this.on)); b.title = this.on ? 'Sound is on' : 'Sound is off'; $('#soundIc').setAttribute('href', this.on ? '#i-sound' : '#i-mute'); },
  };

  // ---------- small helpers for the page ----------
  let toastTimer = 0;
  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 3200); }
  function go(sel) { const el = $(sel); if (el) el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' }); }
  function slider(el, fn) { const set = () => { el.style.setProperty('--v', ((el.value - el.min) / (el.max - el.min)) * 100 + '%'); fn(+el.value); }; el.addEventListener('input', set); set(); }
  function pressed(list, on) { list.forEach((b) => b.setAttribute('aria-pressed', String(b === on))); }

  // ---------- code colouring: one pass per language, split into lines afterwards ----------
  const NUM = '\\d[\\d_]*(?:\\.\\d*)?(?:[eE][+-]?\\d+)?f?|\\.\\d+f?', STR = '"(?:\\\\.|[^"\\\\\\n])*"|\'(?:\\\\.|[^\'\\\\\\n])*\'';
  const LANG = {
    luau: { c: '--\\[\\[[\\s\\S]*?\\]\\]|--[^\\n]*', s: STR, k: 'local function end if then else elseif for while do repeat until return not and or nil true false in break continue export type', t: 'Vector2 CFrame Camera RunService Pattern math os game self number string boolean setmetatable' },
    cpp: { c: '\\/\\/[^\\n]*|\\/\\*[\\s\\S]*?\\*\\/', m: '^[ \\t]*#[^\\n]*', s: STR, k: 'class public protected private virtual override const void float bool int if else return this nullptr true false', t: /^[UAFT][A-Z]\w*$/, macro: /^[A-Z][A-Z0-9_]{3,}$/ },
    python: { c: '#[^\\n]*', s: '[fr]?"""[\\s\\S]*?"""|[fr]?' + STR.replace('|', '|[fr]?'), k: 'def return if not for in import from None is raise else elif class and or True False with as', t: 'int str list float bool any abs len print Path bpy' },
    glsl: { c: '\\/\\/[^\\n]*', m: '^[ \\t]*#[^\\n]*', s: null, k: 'const for if else return in out uniform precision highp', t: 'void float int vec2 vec3 vec4 mat2 mat3 mat4 bool sampler2D' },
  };
  Object.values(LANG).forEach((L) => {
    L.re = new RegExp(`(?<c>${L.c})` + (L.m ? `|(?<m>${L.m})` : '') + (L.s ? `|(?<s>${L.s})` : '') + `|(?<n>${NUM})|(?<w>[A-Za-z_]\\w*)`, 'gm');
    L.kw = new Set(L.k.split(' ')); L.ty = typeof L.t === 'string' ? new Set(L.t.split(' ')) : null;
  });
  function highlight(code, lang) {
    const L = LANG[lang] || LANG.glsl, lines = [''];
    const put = (text, cls) => text.split('\n').forEach((p, i) => { if (i) lines.push(''); if (p) lines[lines.length - 1] += cls ? `<span class="tk-${cls}">${esc(p)}</span>` : esc(p); });
    let last = 0, m; L.re.lastIndex = 0;
    while ((m = L.re.exec(code))) {
      if (m[0] === '') { L.re.lastIndex++; continue; }
      if (m.index > last) put(code.slice(last, m.index));
      const g = m.groups; let cls = g.c ? 'c' : g.m ? 'm' : g.s ? 's' : g.n ? 'n' : '';
      if (g.w) { const w = g.w; cls = L.kw.has(w) ? 'k' : (L.ty ? L.ty.has(w) : L.t.test(w)) ? 't' : L.macro && L.macro.test(w) ? 'm' : /^\s*\(/.test(code.slice(L.re.lastIndex, L.re.lastIndex + 3)) ? 'f' : ''; }
      put(m[0], cls); last = L.re.lastIndex;
    }
    if (last < code.length) put(code.slice(last));
    return lines;
  }

  // ---------- 1. the words: everything that only needs content.js ----------
  function fill() {
    $('#gateTag').textContent = C.tagline; $('#heroTag').textContent = C.tagline; $('#heroStatus').textContent = C.status;
    $('#heroLead').innerHTML = C.lead;
    $('#heroChips').innerHTML = C.chips.map((c) => `<span class="chip">${esc(c)}</span>`).join('');
    $('#aboutTitle').innerHTML = C.about.title; $('#aboutText').innerHTML = C.about.text.map((p) => `<p>${esc(p)}</p>`).join('');
    $('#pfName').textContent = C.name; $('#pfRole').textContent = C.about.role; $('#pfTools').textContent = C.about.tools;
    $('#buildGrid').innerHTML = C.build.map((b, i) => `<article class="plate cap rv"><i class="glare"></i><span class="n">${pad2(i + 1)}</span><div class="ic">${icon(b.icon)}</div><h3>${esc(b.title)}</h3><p>${esc(b.text)}</p><div class="chips">${b.tags.map((t) => `<span class="chip">${esc(t)}</span>`).join('')}</div></article>`).join('');
    $('#workNote').textContent = C.exampleNote || ''; $('#workNote').hidden = !C.exampleNote;
    $('#steps').innerHTML = C.process.map((p, i) => `<li class="plate step rv" style="--i:${i}"><span class="n hotmetal">${pad2(i + 1)}</span><h3>${esc(p.title)}</h3><p>${esc(p.text)}</p></li>`).join('');
    $('#loadout').innerHTML = C.loadout.map((c) => `<span class="chip">${esc(c)}</span>`).join('');
    $('#contactTitle').innerHTML = C.contact.title; $('#contactText').textContent = C.contact.text;
    $('#links').innerHTML = C.contact.links.map((l, i) => { const inner = `<div><b>${esc(l.label)}</b><span>${esc(l.handle)}</span></div>${icon('arrow')}`; return l.url ? `<a class="lnk" href="${esc(l.url)}" target="_blank" rel="noopener">${inner}</a>` : `<button class="lnk" type="button" data-empty="${i}">${inner}</button>`; }).join('');
    $('#footNote').textContent = `© ${new Date().getFullYear()} ${C.name}` + (C.exampleNote ? ` · ${C.exampleNote}` : '');
    $('#showCount').textContent = pad2(XD.modelOrder.length);
    $('#codeTabs').innerHTML = scripts.map((s, i) => `<button class="tab" type="button" role="tab" aria-selected="${i === 0}" data-id="${esc(s.id)}">${esc(s.file)}</button>`).join('');
    $('#vfxSwatches').innerHTML = XD.PALETTES.map((p, i) => { const rgb = (c) => `rgb(${c.map((v) => Math.round(clamp(v) * 255)).join(',')})`; return `<button class="sw" type="button" aria-pressed="false" aria-label="${esc(p.name)}" title="${esc(p.name)}" data-i="${i}" style="--a:${rgb(p.c[0])};--b:${rgb(p.c[1])}"></button>`; }).join('');
  }

  // ---------- 2. the pictures: everything that needs the models built and the previews rendered ----------
  function fillLive() {
    $('#showStrip').innerHTML = XD.modelOrder.map((id, i) => { const d = XD.MODELS[id]; return `<button class="pick" type="button" aria-pressed="${i === 0}" data-i="${i}">${thumbs.model[id] ? `<img src="${thumbs.model[id]}" alt="">` : ''}<span>${esc(d.name)}</span></button>`; }).join('');
    $('#vfxList').innerHTML = XD.effectOrder.map((id) => { const e = XD.EFFECTS[id]; return `<button class="plate fxpick" type="button" aria-pressed="false" data-id="${id}">${thumbs.fx[id] ? `<img src="${thumbs.fx[id]}" alt="">` : '<img alt="">'}<div><b>${esc(e.name)}</b><span>${esc(e.text)}</span></div></button>`; }).join('');
    $('#works').innerHTML = C.work.map((w, i) => {
      let pic = '', live = '';
      if (w.video) pic = `<video src="${esc(w.video)}" muted loop playsinline preload="metadata"></video>`;
      else if (w.image) pic = `<img src="${esc(w.image)}" alt="" loading="lazy">`;
      else if (w.kind === 'script') { const s = scripts.find((x) => x.id === w.show); pic = `<div class="codepeek">${s ? highlight(s.code, s.lang).slice(0, 16).join('\n') : ''}</div>`; }
      else { const src = (w.kind === 'model' ? thumbs.model : thumbs.fx)[w.show]; pic = src ? `<img src="${src}" alt="">` : ''; live = '<span class="live"><i></i>Live</span>'; }
      const href = w.kind === 'model' ? '#models' : w.kind === 'vfx' ? '#vfx' : '#scripts';
      return `<a class="plate work rv" href="${href}" data-kind="${esc(w.kind)}" data-i="${i}"><i class="glare"></i><div class="thumb">${pic}<span class="kind ${esc(w.kind)}">${KIND[w.kind] || esc(w.kind)}</span>${live}</div><div class="meta"><h3>${esc(w.title)}</h3><p>${esc(w.text)}</p></div></a>`;
    }).join('');
    const tris = XD.modelOrder.reduce((n, id) => n + XD.getModel(id).mesh.tris, 0), lines = scripts.reduce((n, s) => n + s.code.split('\n').length, 0);
    $('#facts').innerHTML = [[XD.modelOrder.length, 'Models, rendered live'], [tris, 'Triangles in the armoury'], [XD.effectOrder.length, 'Shader effects'], [lines, 'Lines of script on show']].map(([n, l]) => `<div class="fact"><b class="hotmetal" data-n="${n}">${num(n)}</b><span>${esc(l)}</span></div>`).join('');
  }
  const KIND = { model: 'Model', vfx: 'VFX', script: 'Script' };

  // ---------- the showroom ----------
  const show = { i: 0 };
  function showSet(i, quiet) {
    const n = XD.modelOrder.length; show.i = ((i % n) + n) % n; const id = XD.modelOrder[show.i], def = XD.getModel(id), m = def.mesh;
    $('#showIdx').textContent = pad2(show.i + 1); $('#showKind').textContent = def.kind; $('#showTitle').textContent = def.name; $('#showText').textContent = def.text;
    $('#showSpecs').innerHTML = [['Triangles', num(m.tris)], ['Parts', num(m.parts)], ['Materials', def.mats.length], ['Size', def.size]].map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('');
    pressed($$('#showStrip .pick'), $$('#showStrip .pick')[show.i]);
    if (showV) { showV.setModel(id); showV.yaw = def.view[0]; showV.pitch = def.view[1]; showV.vyaw = 0; showV.hold = 1.2; }
    const scan = $('#showStage .scan'); scan.classList.remove('go'); void scan.offsetWidth; scan.classList.add('go');
    if (!quiet) sound.play('click');
  }

  // ---------- the effects ----------
  const fx = { id: 'muzzle', t0: 0, playing: true, hold: 0, power: 1, pal: 0, dirty: true };
  function fxSet(id, quiet) {
    if (!XD.EFFECTS[id]) return; fx.id = id; const e = XD.EFFECTS[id]; fx.pal = e.palette; fx.t0 = now(); fx.hold = 0; fx.dirty = true;
    $('#vfxTitle').textContent = e.name; $('#vfxText').textContent = e.text;
    pressed($$('#vfxList .fxpick'), $(`#vfxList .fxpick[data-id="${id}"]`)); pressed($$('#vfxSwatches .sw'), $$('#vfxSwatches .sw')[fx.pal]);
    if (!quiet) sound.play('whoosh');
  }
  function fxPlay(on) { const t = now(); if (on && !fx.playing) fx.t0 = t - fx.hold; if (!on && fx.playing) fx.hold = t - fx.t0; fx.playing = on; $('#vfxPlayIc').setAttribute('href', on ? '#i-pause' : '#i-play'); $('#vfxPlay').setAttribute('aria-label', on ? 'Pause the effect' : 'Play the effect'); }
  function fxDraw(t) {
    if (!fx.playing && !fx.dirty) return; const p = XD.PALETTES[fx.pal].c;
    fxQ.draw(fx.id, { uTime: fx.playing ? t - fx.t0 : fx.hold, uPower: fx.power, uColA: p[0], uColB: p[1] }); fx.dirty = false;
  }

  // ---------- the script viewer ----------
  const code = { id: null };
  function codeSet(id) {
    const s = scripts.find((x) => x.id === id) || scripts[0]; code.id = s.id;
    $$('#codeTabs .tab').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.id === s.id)));
    $('#codeNote').textContent = s.note; const pre = $('#code'); pre.innerHTML = highlight(s.code, s.lang).map((l) => `<span class="l">${l}</span>`).join(''); pre.scrollTop = 0;
  }
  function copyCode() {
    const s = scripts.find((x) => x.id === code.id); if (!s) return;
    const done = () => toast(`${s.file} copied`), old = () => { const ta = document.createElement('textarea'); ta.value = s.code; ta.style.cssText = 'position:fixed;opacity:0'; body.appendChild(ta); ta.select(); try { document.execCommand('copy'); done(); } catch (e) { toast('Copy did not work here'); } ta.remove(); };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(s.code).then(done, old); else old();
  }

  // ---------- the recoil lab: the same spring as RecoilController.luau, in degrees ----------
  const PATTERN = Array.from({ length: 30 }, (_, i) => [i < 6 ? 0.04 * (i % 2 ? 1 : -1) : i < 15 ? -0.26 : i < 24 ? 0.3 : -0.2, i < 8 ? 0.52 - i * 0.02 : 0.32 + 0.05 * Math.sin(i * 0.9)]);
  const lab = { K: 180, D: 22, spread: 0.3, off: [0, 0], vel: [0, 0], shot: 0, last: -9, firing: false, next: 0, auto: 0, holes: [], trail: [], shots: 0, flash: 0, used: false, demo: false };
  function labFire(t) {
    if (t - lab.last > 0.35) lab.shot = 0;
    lab.last = t; lab.shot = Math.min(lab.shot + 1, PATTERN.length); const k = PATTERN[lab.shot - 1];
    lab.holes.push({ x: lab.off[0] + (Math.random() - 0.5) * 0.05, y: lab.off[1] + (Math.random() - 0.5) * 0.05, t }); if (lab.holes.length > 150) lab.holes.shift();
    lab.vel[0] += (k[0] + (Math.random() - 0.5) * lab.spread) * 60; lab.vel[1] += (k[1] + (Math.random() - 0.5) * lab.spread) * 60;
    lab.shots++; lab.flash = 1; sound.play('shot');
  }
  function labStep(t, dt) {
    let fired = 0;
    while ((lab.firing || lab.auto > 0) && t >= lab.next && fired < 3) { labFire(t); lab.next = Math.max(lab.next + 0.1, t - 0.05); if (!lab.firing) lab.auto--; fired++; }
    for (let left = dt; left > 0; left -= 1 / 240) { // velocity first, then position
      const h = Math.min(left, 1 / 240);
      for (let a = 0; a < 2; a++) { lab.vel[a] += (-lab.off[a] * lab.K - lab.vel[a] * lab.D) * h; lab.off[a] += lab.vel[a] * h; }
    }
    lab.flash = Math.max(0, lab.flash - dt * 9); lab.trail.push([lab.off[0], lab.off[1]]); if (lab.trail.length > 40) lab.trail.shift();
    const cv = $('#labCv'), dpr = Math.min(window.devicePixelRatio || 1, 2), W = Math.round(cv.clientWidth * dpr), H = Math.round(cv.clientHeight * dpr);
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    const g = cv.getContext('2d'), ppd = H / 5.6, cx = W / 2, cy = H * 0.7, X = (d) => cx + d * ppd, Y = (d) => cy - d * ppd, u = dpr;
    g.clearRect(0, 0, W, H); g.fillStyle = 'rgba(4,5,7,.74)'; g.fillRect(0, 0, W, H);
    g.lineWidth = u; g.font = `700 ${10 * u}px Transformers, sans-serif`; g.textBaseline = 'middle';
    for (let r = 1; r <= 4; r++) { g.strokeStyle = r === 1 ? 'rgba(255,106,26,.5)' : 'rgba(255,255,255,.13)'; g.beginPath(); g.arc(cx, cy, r * ppd, 0, 7); g.stroke(); g.fillStyle = 'rgba(160,168,182,.6)'; g.fillText(r + '°', cx + r * ppd + 5 * u, cy - 8 * u); }
    g.strokeStyle = 'rgba(255,255,255,.1)'; g.beginPath(); g.moveTo(0, cy); g.lineTo(W, cy); g.moveTo(cx, 0); g.lineTo(cx, H); g.stroke();
    if (lab.trail.length > 1) { g.strokeStyle = 'rgba(58,214,255,.35)'; g.lineWidth = 1.5 * u; g.beginPath(); lab.trail.forEach((p, i) => (i ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1])))); g.stroke(); }
    let far = 0;
    for (const h of lab.holes) {
      const age = t - h.t, heat = clamp(1 - age / 0.9), x = X(h.x), y = Y(h.y); far = Math.max(far, Math.hypot(h.x, h.y));
      if (heat > 0) { g.fillStyle = `rgba(255,${Math.round(120 + 100 * heat)},40,${0.5 * heat})`; g.beginPath(); g.arc(x, y, (5 + 7 * heat) * u, 0, 7); g.fill(); }
      g.fillStyle = '#020203'; g.beginPath(); g.arc(x, y, 3.2 * u, 0, 7); g.fill(); g.strokeStyle = `rgba(${Math.round(150 + 105 * heat)},${Math.round(155 - 20 * heat)},${Math.round(170 - 120 * heat)},.9)`; g.lineWidth = u; g.stroke();
    }
    const ax = X(lab.off[0]), ay = Y(lab.off[1]), gap = (6 + lab.flash * 7) * u; // the sight, riding the spring
    g.strokeStyle = '#3ad6ff'; g.lineWidth = 2 * u; g.beginPath();
    [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => { g.moveTo(ax + dx * gap, ay + dy * gap); g.lineTo(ax + dx * (gap + 9 * u), ay + dy * (gap + 9 * u)); }); g.stroke();
    g.fillStyle = '#ff6a1a'; g.fillRect(ax - 1.5 * u, ay - 1.5 * u, 3 * u, 3 * u);
    if (lab.flash > 0) { g.fillStyle = `rgba(255,170,80,${0.1 * lab.flash})`; g.fillRect(0, 0, W, H); }
    if (!lab.used) { g.fillStyle = 'rgba(190,198,212,.75)'; g.textAlign = 'center'; g.font = `700 ${11 * u}px Transformers, sans-serif`; g.fillText('PRESS AND HOLD ON THE TARGET', cx, 16 * u); g.textAlign = 'left'; }
    $('#labShots').textContent = lab.shots; $('#labSpread').textContent = far.toFixed(1) + '°'; $('#labKick').textContent = Math.hypot(lab.off[0], lab.off[1]).toFixed(1) + '°';
  }

  // ---------- embers drifting up behind the page ----------
  const emb = { list: [], w: 0, h: 0 };
  function embers(t, dt) {
    const cv = $('#embers'); if (cv.width !== innerWidth || cv.height !== innerHeight) { cv.width = emb.w = innerWidth; cv.height = emb.h = innerHeight; }
    if (!emb.list.length) for (let i = 0; i < 34; i++) emb.list.push({ x: Math.random(), y: Math.random(), v: 0.02 + Math.random() * 0.05, s: 1 + Math.random() * 2.2, p: Math.random() * 6.3, cool: Math.random() < 0.25 });
    const g = cv.getContext('2d'); g.clearRect(0, 0, emb.w, emb.h);
    for (const e of emb.list) {
      e.y -= e.v * dt; if (e.y < -0.02) { e.y = 1.02; e.x = Math.random(); }
      const x = (e.x + Math.sin(t * 0.6 + e.p) * 0.012) * emb.w, y = e.y * emb.h, a = (0.25 + 0.3 * Math.sin(t * 2 + e.p)) * clamp(e.y * 4) * clamp((1 - e.y) * 4);
      g.fillStyle = e.cool ? `rgba(90,210,255,${a * 0.7})` : `rgba(255,140,50,${a})`; g.fillRect(x, y, e.s, e.s);
    }
  }

  // ---------- the entrance ----------
  const G = { open: 0, unlock: 0, glow: 0.35, tx: 0, ty: 0, mx: 0, my: 0, moved: false };
  function drawGate(t) {
    gateQ.resize(); const c = gateQ.canvas, k = c.width / Math.max(1, c.clientWidth), S = Math.min(c.width, c.height);
    let mx, my;
    if (G.moved) { G.mx += (G.tx - G.mx) * 0.14; G.my += (G.ty - G.my) * 0.14; mx = G.mx * k; my = G.my * k; }
    else { mx = c.width / 2 + Math.cos(t * 0.5) * S * 0.36; my = c.height / 2 + Math.sin(t * 0.8) * S * 0.2; }
    gateQ.draw('door', { uTime: t, uOpen: G.open, uUnlock: G.unlock, uGlow: G.glow, uPx: k, uMouse: [mx, my], uN: { tex: 'n' }, uARM: { tex: 'arm' } }, true);
  }
  function gateStep(t) {
    G.glow = 0.34 + 0.08 * Math.sin(t * 1.7);
    if (state.entering) {
      const e = t - state.enterT; G.unlock = easeOut(clamp(e / 0.9)); G.glow += G.unlock * 1.2;
      if (e >= 0.9 && !state.opening) {
        state.opening = true; state.revealed = true; gate.classList.add('open'); body.classList.remove('gated');
        $$('main,#top,footer').forEach((el) => { el.inert = false; });
      }
      if (state.opening) { G.open = easeInOut(clamp((e - 0.9) / 1.7)); G.glow += 0.9 * (1 - G.open); }
      if (e >= 2.7) { state.entering = false; state.gateAlive = false; gate.classList.add('gone'); if (gateQ) { gateQ.dispose(); gateQ = null; } }
    }
    if (gateQ && state.gateAlive) drawGate(t);
  }
  function enter(withSound) {
    if (!state.ready || state.entering || state.opening) return;
    if (withSound) { sound.enable(); sound.play('door'); }
    state.entering = true; state.enterT = now(); gate.classList.add('unlock');
  }

  // ---------- the frame loop: only what is on screen is drawn ----------
  let lastT = 0, fpsAcc = 0, fpsN = 0, scrollDirty = true; const tilt = [0, 0], tiltTo = [0, 0];
  function applyScroll() {
    scrollDirty = false; const y = window.scrollY, max = document.documentElement.scrollHeight - innerHeight, p = max > 0 ? clamp(y / max) : 0;
    $('#top').classList.toggle('solid', y > 24); $('#progress').style.setProperty('--p', p.toFixed(4)); $('#bg').style.setProperty('--sy', p.toFixed(4));
  }
  function quality() {
    if (params.has('q')) return;
    if (state.fps < 42 && state.q > 0.5) state.q = Math.max(0.5, state.q - 0.12); else if (state.fps > 57 && state.q < 1) state.q = Math.min(1, state.q + 0.04);
    [heroV, showV, fxQ, gateQ].forEach((v) => { if (v) v.scale = state.q; }); if (fxQ) fx.dirty = true;
  }
  function loop(ms) {
    requestAnimationFrame(loop);
    const t = ms / 1000, raw = t - lastT, dt = clamp(raw, 0, 0.1); lastT = t;
    if (raw < 0.25) { fpsAcc += raw; fpsN++; if (fpsAcc >= 0.5) { state.fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0; $('#hudFps').textContent = Math.round(state.fps); quality(); } }
    if (state.gateAlive) gateStep(t);
    if (scrollDirty) applyScroll();
    if (!state.revealed) return;
    try {
      if (heroV && vis.hero) { tilt[0] += (tiltTo[0] - tilt[0]) * 0.06; tilt[1] += (tiltTo[1] - tilt[1]) * 0.06; heroV.tilt = tilt; heroV.render(t); }
      if (showV && vis.show) showV.render(t);
      if (fxQ && vis.fx) fxDraw(t);
    } catch (e) { console.error(e); heroV = showV = fxQ = null; }
    if (vis.lab) labStep(t, dt);
    if (!reduced && !state.gateAlive) embers(t, dt);
  }

  // ---------- wiring ----------
  function wire() {
    // the entrance
    $('#enter').addEventListener('click', () => enter(true)); $('#enterQuiet').addEventListener('click', () => enter(false));
    gate.addEventListener('pointermove', (e) => { G.tx = e.clientX; G.ty = e.clientY; if (!G.moved) { G.moved = true; G.mx = G.tx; G.my = G.ty; } });
    const clock = () => { const d = new Date(); $('#gateClock').textContent = [d.getHours(), d.getMinutes(), d.getSeconds()].map(pad2).join(':'); }; clock(); const clockId = setInterval(() => (state.gateAlive ? clock() : clearInterval(clockId)), 1000);
    // top bar
    window.addEventListener('scroll', () => { scrollDirty = true; }, { passive: true }); window.addEventListener('resize', () => { scrollDirty = true; fx.dirty = true; });
    $('#soundBtn').addEventListener('click', () => (sound.on ? sound.disable() : (sound.enable(), sound.play('click'))));
    const nav = $('#nav'), menu = $('#menuBtn'), setMenu = (on) => { nav.classList.toggle('open', on); menu.setAttribute('aria-expanded', String(on)); menu.firstElementChild.firstElementChild.setAttribute('href', on ? '#i-close' : '#i-menu'); };
    menu.addEventListener('click', () => setMenu(!nav.classList.contains('open'))); nav.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });
    document.addEventListener('visibilitychange', () => { if (sound.ctx && sound.on) (document.hidden ? sound.ctx.suspend() : sound.ctx.resume()); });
    // showroom
    $('#showPrev').addEventListener('click', () => showSet(show.i - 1)); $('#showNext').addEventListener('click', () => showSet(show.i + 1));
    $('#showStrip').addEventListener('click', (e) => { const b = e.target.closest('.pick'); if (b) showSet(+b.dataset.i); });
    $$('.modes .tab').forEach((b) => b.addEventListener('click', () => { pressed($$('.modes .tab'), b); if (showV) showV.setMode(b.dataset.mode); sound.play('tick'); }));
    // the work
    $('#workTabs').addEventListener('click', (e) => { const b = e.target.closest('.tab'); if (!b) return; pressed($$('#workTabs .tab'), b); $$('#works .work').forEach((w) => w.classList.toggle('hide', b.dataset.f !== 'all' && w.dataset.kind !== b.dataset.f)); sound.play('tick'); });
    $('#works').addEventListener('click', (e) => {
      const a = e.target.closest('.work'); if (!a) return; e.preventDefault(); const w = C.work[+a.dataset.i];
      if (w.image || w.video) { $('#lbBody').innerHTML = w.video ? `<video src="${esc(w.video)}" controls autoplay loop muted playsinline></video>` : `<img src="${esc(w.image)}" alt="${esc(w.title)}">`; $('#lightbox').hidden = false; $('#lbClose').focus(); }
      else if (w.kind === 'model') { showSet(XD.modelOrder.indexOf(w.show)); go('#showStage'); }
      else if (w.kind === 'vfx') { fxSet(w.show); fxPlay(true); go('.vfx-player'); }
      else { codeSet(w.show); go('.code-win'); }
    });
    $('#works').addEventListener('pointerover', (e) => { const v = e.target.closest('.work') && e.target.closest('.work').querySelector('video'); if (v) v.play().catch(() => {}); });
    $('#works').addEventListener('pointerout', (e) => { const v = e.target.closest('.work') && e.target.closest('.work').querySelector('video'); if (v) v.pause(); });
    const closeLb = () => { $('#lightbox').hidden = true; $('#lbBody').innerHTML = ''; };
    $('#lbClose').addEventListener('click', closeLb); $('#lightbox').addEventListener('click', (e) => { if (e.target.id === 'lightbox') closeLb(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeLb(); setMenu(false); } });
    // effects
    $('#vfxList').addEventListener('click', (e) => { const b = e.target.closest('.fxpick'); if (b) { fxSet(b.dataset.id); fxPlay(true); } });
    $('#vfxSwatches').addEventListener('click', (e) => { const b = e.target.closest('.sw'); if (!b) return; fx.pal = +b.dataset.i; fx.dirty = true; pressed($$('#vfxSwatches .sw'), b); sound.play('tick'); });
    $('#vfxPlay').addEventListener('click', () => fxPlay(!fx.playing)); $('#vfxFire').addEventListener('click', () => { fx.t0 = now(); fx.hold = 0; fxPlay(true); sound.play('whoosh'); });
    slider($('#vfxPower'), (v) => { fx.power = v / 100; fx.dirty = true; });
    // scripts and the lab
    $('#codeTabs').addEventListener('click', (e) => { const b = e.target.closest('.tab'); if (b) { codeSet(b.dataset.id); sound.play('tick'); } }); $('#codeCopy').addEventListener('click', copyCode);
    slider($('#labStiff'), (v) => { lab.K = v; }); slider($('#labDamp'), (v) => { lab.D = v; }); slider($('#labJit'), (v) => { lab.spread = v / 100; });
    const cv = $('#labCv'), stop = () => { lab.firing = false; };
    cv.addEventListener('pointerdown', (e) => { e.preventDefault(); lab.firing = true; lab.used = true; lab.auto = 0; lab.next = now(); try { cv.setPointerCapture(e.pointerId); } catch (x) { /* fine without */ } });
    cv.addEventListener('pointerup', stop); cv.addEventListener('pointercancel', stop); cv.addEventListener('lostpointercapture', stop);
    $('#labReset').addEventListener('click', () => { lab.holes.length = 0; lab.shots = 0; lab.shot = 0; sound.play('tick'); });
    // contact tiles without an address yet
    $('#links').addEventListener('click', (e) => { const b = e.target.closest('[data-empty]'); if (b) { const link = C.contact.links[+b.dataset.empty]; const ta = document.createElement('textarea'); ta.value = link.handle; ta.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); toast(`${link.label}: "${link.handle}" copied`); } catch (err) { toast('Copy did not work here'); } ta.remove(); } });
    // the hero model leans toward the pointer
    window.addEventListener('pointermove', (e) => { tiltTo[0] = (e.clientX / innerWidth - 0.5) * 0.5; tiltTo[1] = (e.clientY / innerHeight - 0.5) * 0.14; }, { passive: true });
    // cards tilt and catch the light
    $$('.cap').forEach((el) => {
      el.addEventListener('pointermove', (e) => { const r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height; el.style.setProperty('--mx', x * 100 + '%'); el.style.setProperty('--my', y * 100 + '%'); el.style.setProperty('--ry', ((x - 0.5) * 7).toFixed(2) + 'deg'); el.style.setProperty('--rx', ((0.5 - y) * 7).toFixed(2) + 'deg'); });
      el.addEventListener('pointerleave', () => { el.style.setProperty('--rx', '0deg'); el.style.setProperty('--ry', '0deg'); });
    });
    $('#works').addEventListener('pointermove', (e) => { const el = e.target.closest('.work'); if (!el) return; const r = el.getBoundingClientRect(); el.style.setProperty('--mx', ((e.clientX - r.left) / r.width) * 100 + '%'); el.style.setProperty('--my', ((e.clientY - r.top) / r.height) * 100 + '%'); });
    // a crosshair for a pointer, on devices that have one
    if (matchMedia('(hover:hover) and (pointer:fine)').matches) {
      const cur = $('#cursor');
      window.addEventListener('mousemove', (e) => { cur.style.transform = `translate3d(${e.clientX}px,${e.clientY}px,0)`; body.classList.add('has-cursor'); cur.classList.toggle('hot', !!(e.target.closest && e.target.closest('a,button,input,canvas,label'))); }, { passive: true });
      window.addEventListener('mousedown', () => cur.classList.add('down')); window.addEventListener('mouseup', () => cur.classList.remove('down'));
      document.documentElement.addEventListener('mouseleave', () => body.classList.remove('has-cursor'));
    }
    let lastTick = 0; document.addEventListener('mouseover', (e) => { if (!sound.on) return; const el = e.target.closest && e.target.closest('a,button'); if (el && !el.contains(e.relatedTarget) && now() - lastTick > 0.07) { lastTick = now(); sound.play('tick'); } });
  }
  function observe() {
    const names = { home: 'Home', models: 'Armoury', build: 'Capabilities', work: 'The work', vfx: 'FX range', scripts: 'Script bay', process: 'Field manual', contact: 'Comms' };
    if (!('IntersectionObserver' in window)) { $$('.rv').forEach((el) => el.classList.add('on')); vis.show = vis.fx = vis.lab = true; return; }
    const rv = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('on'); rv.unobserve(e.target); if (e.target.id === 'facts') countUp(); } }), { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
    $$('.rv').forEach((el) => rv.observe(el));
    const sec = new IntersectionObserver((es) => es.forEach((e) => { if (!e.isIntersecting) return; const id = e.target.id; $('#hudSec').textContent = names[id] || ''; $$('#nav a').forEach((a) => a.classList.toggle('on', a.getAttribute('href') === '#' + (id === 'build' ? 'models' : id === 'process' ? 'scripts' : id))); }), { rootMargin: '-45% 0px -50% 0px' });
    Object.keys(names).forEach((id) => { const el = document.getElementById(id); if (el) sec.observe(el); });
    const map = new Map([[$('#heroGL'), 'hero'], [$('#showGL'), 'show'], [$('#vfxGL'), 'fx'], [$('#labCv'), 'lab']]);
    const on = new IntersectionObserver((es) => es.forEach((e) => {
      const k = map.get(e.target); vis[k] = e.isIntersecting; if (k === 'fx' && e.isIntersecting) fx.dirty = true;
      if (k === 'lab' && e.isIntersecting && !lab.demo && !reduced) { lab.demo = true; lab.auto = 12; lab.next = now() + 0.6; } // a short burst, so the lab is seen working
    }), { rootMargin: '80px' });
    map.forEach((v, el) => on.observe(el));
  }
  function countUp() {
    if (reduced) return; const t0 = now();
    const run = () => { const k = easeOut(clamp((now() - t0) / 1.3)); $$('#facts b').forEach((b) => { b.textContent = num(+b.dataset.n * k); }); if (k < 1) requestAnimationFrame(run); }; run();
  }

  // ---------- boot: load, compile, build and preview everything behind the door, then offer the way in ----------
  async function boot() {
    fill(); wire(); codeSet(scripts[0].id);
    $$('main,#top,footer').forEach((el) => { el.inert = true; });
    const step = (pct, msg) => { $('#bootFill').style.width = pct + '%'; $('#bootPct').textContent = Math.round(pct) + '%'; if (msg) $('#bootMsg').textContent = msg; };
    step(5, 'Loading typeface');
    try { await Promise.race([document.fonts.load('700 20px "Transformers"'), wait(1500)]); } catch (e) { /* the fallback face will do */ }
    step(12, 'Decoding textures');
    let T = null;
    try {
      T = await XD.loadTextures();
      gateQ = new XD.Quad($('#gateGL'), { alpha: true, maxDpr: 1.5 }); gateQ.add('door', XD.GATE_FRAG); gateQ.texture('n', T.plateN); gateQ.texture('arm', T.plateARM);
      drawGate(now()); gate.classList.add('live');
    } catch (e) { console.error(e); state.gl = false; gateQ = null; body.classList.add('no-gl'); }
    requestAnimationFrame(loop);
    await wait(15);
    if (state.gl) {
      try {
        step(22, 'Compiling shaders');
        await wait(15); heroV = new XD.Viewer($('#heroGL'), { yaw: 0.62, pitch: 0.42, auto: 0.22, ring: 1 });
        step(30); await wait(10); showV = new XD.Viewer($('#showGL'), { yaw: 0.6, pitch: 0.3, auto: 0.3, ring: 1 });
        step(38); await wait(10); fxQ = new XD.Quad($('#vfxGL'), { alpha: false, maxDpr: 1.25 });
        for (let i = 0; i < XD.effectOrder.length; i++) { const id = XD.effectOrder[i]; fxQ.add(id, XD.effectFrag(id)); step(40 + (i + 1) * 4); await wait(8); }
        step(66, 'Building models');
        for (let i = 0; i < XD.modelOrder.length; i++) { XD.getModel(XD.modelOrder[i]); step(66 + (i + 1) * 3); await wait(8); }
        await Promise.all([heroV.ready, showV.ready]);
        step(82, 'Rendering previews');
        for (const id of XD.modelOrder) { const d = XD.MODELS[id]; thumbs.model[id] = showV.snapshot(id, 480, 300, d.view[0], d.view[1]); await wait(10); }
        step(92);
        const cv = fxQ.canvas; cv.width = 480; cv.height = 300;
        for (const id of XD.effectOrder) { const e = XD.EFFECTS[id], p = XD.PALETTES[e.palette].c; fxQ.draw(id, { uTime: e.still, uPower: 1, uColA: p[0], uColB: p[1] }, true); thumbs.fx[id] = cv.toDataURL('image/webp', 0.8); await wait(10); }
        const hd = XD.getModel('drone'); heroV.setModel('drone'); heroV.yaw = hd.view[0]; heroV.pitch = hd.view[1];
        $('#heroModel').textContent = hd.name; $('#heroTris').textContent = num(hd.mesh.tris) + ' triangles';
      } catch (e) { console.error(e); state.gl = false; heroV = showV = fxQ = null; body.classList.add('no-gl-page'); }
    }
    if (!state.gl) { XD.modelOrder.forEach((id) => XD.getModel(id)); toast('This browser has WebGL 2 switched off, so the live models and effects are not drawn.'); }
    fillLive(); showSet(0, true); fxSet('muzzle', true); observe();
    step(100, 'Ready'); await wait(350);
    state.ready = true; $('#boot').hidden = true; $('#gateGo').hidden = false;
    if (params.has('nogate')) { state.enterT = now() - 5; state.entering = true; gate.classList.add('unlock'); } else { try { $('#enter').focus({ preventScroll: true }); } catch (e) { /* no focus, no harm */ } }
  }
  XD.app = { state, enter, showSet, fxSet, fxPlay, codeSet, lab, fx, vis, sound };
  boot().catch((e) => { console.error(e); body.classList.remove('gated'); gate.classList.add('gone'); state.gateAlive = false; state.revealed = true; $$('main,#top,footer').forEach((el) => { el.inert = false; }); $$('.rv').forEach((el) => el.classList.add('on')); });
})();
