// xDylanFPS: fragment shaders. The blast door at the entrance, and the six effects of the FX range.
// Every effect is one function, fx(p, t): p is the pixel (0,0 in the middle, 1 unit = the picture's height),
// t the seconds since it was fired. It returns light, which is added to the stage behind it.
(function () {
  'use strict';
  const XD = (window.XD = window.XD || {});

  const COMMON = `
#define PI 3.14159265
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float hash1(float n){ return fract(sin(n * 127.1) * 43758.5453); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 5; i++){ s += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= .5; } return s; }
vec3 aces(vec3 x){ return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }`;

  const HEAD = `#version 300 es
precision highp float;
uniform vec2 uRes; uniform float uTime, uPower; uniform vec3 uColA, uColB;
out vec4 o;
${COMMON}
const float HZ = -.17;      // where the floor meets the back wall
const float EYE = .13;      // camera height above the floor
// the stage every effect plays on: a dark range with a floor grid running to the horizon
vec3 stage(vec2 p){
  vec3 c = mix(vec3(.010, .012, .017), vec3(.030, .034, .046), smoothstep(-.5, .6, p.y));
  if (p.y < HZ){
    float d = HZ - p.y; vec2 g = EYE * vec2(p.x / d, 1. / d) * 5.;
    vec2 w = abs(fract(g) - .5); float line = smoothstep(.46, .5, max(w.x, w.y));
    c = mix(vec3(.012, .013, .018), vec3(.062, .068, .086), line * smoothstep(0., .05, d)) * (.45 + .55 * smoothstep(0., .3, d));
  }
  return c * (1. - .5 * dot(p, p));
}
float occl = 0.;            // an effect sets this where something solid stands in front of the stage
vec3 fx(vec2 p, float t);
void main(){
  vec2 p = (gl_FragCoord.xy - .5 * uRes) / uRes.y;
  vec3 light = fx(p, uTime) * uPower;
  vec3 c = stage(p) * (1. - occl) + light;
  c += (hash(gl_FragCoord.xy + fract(uTime) * 91.) - .5) * .012;
  o = vec4(pow(aces(c), vec3(1. / 2.2)), 1.);
}
`;

  const BODY = {};

  BODY.shock = `// Shockwave: a ground burst. One loop is a flash, a ring racing out along the floor,
// dust behind the ring, a column of light, and sparks thrown up and falling back.
vec3 fx(vec2 p, float t){
  const float LOOP = 2.6;
  float k = mod(t, LOOP) / LOOP;                 // 0..1 through one burst
  float id = floor(t / LOOP);                    // which burst this is, so each one differs
  vec2 centre = vec2(0., HZ - EYE);              // where the burst sits on screen

  float front = 1. - pow(1. - k, 3.);            // fast at first, then slowing
  float R = front * .95;                         // ring radius, in floor units
  float fade = (1. - k) * (1. - k);

  float ring = 0., dust = 0.;
  if (p.y < HZ){
    // Undo the camera: turn this pixel into a position on the floor, measured from the burst.
    float d = HZ - p.y;
    vec2 g = EYE * vec2(p.x / d, 1. / d) - vec2(0., 1.);
    float r = length(g), a = atan(g.y, g.x);
    // the ring starts thin and bright, then widens and breaks up
    float ragged = (fbm(vec2(a * 3. + id * 7., k * 2.)) - .5) * .16 * front;
    ring = exp(-pow((r - R - ragged) / (.02 + .07 * k), 2.)) * fade;
    // dust hangs behind the front
    dust = fbm(vec2(a * 4. + id, r * 7. - k * 6.)) * (1. - smoothstep(R * .3, R, r)) * smoothstep(0., .1, r) * fade;
    float near = smoothstep(0., .03, d);         // fade out right at the horizon
    ring *= near; dust *= near;
  }

  float flash = exp(-k * 26.);
  vec2 q = p - centre;
  float column = exp(-abs(q.x) * 46.) * exp(-k * 9.) * step(0., q.y) * (1. - smoothstep(0., .55, q.y));

  vec3 c = vec3(1., .96, .9) * ring * 1.6 + uColA * ring * 1.4 + uColB * dust * .9;
  c += (vec3(1.) + uColA) * flash * exp(-dot(q, q) * 9.) * 1.6;
  c += uColA * column * 1.3;

  // sparks: each leaves the centre on its own heading, climbs, and falls
  for (int i = 0; i < 16; i++){
    float fi = float(i) + id * 31.;
    vec2 v = vec2((hash1(fi) - .5) * 1.7, .45 + .75 * hash1(fi * 3.));
    vec2 s = centre + v * k * .85 + vec2(0., -1.5) * k * k;
    c += uColA * .00009 / (dot(p - s, p - s) + .000018) * (1. - k) * step(HZ - .2, s.y);
  }
  return c;
}`;

  BODY.plasma = `// Plasma orb: a boiling shell round a white core, arcs jumping off it, sparks in orbit.
vec3 fx(vec2 p, float t){
  vec2 q = p - vec2(0., .05); float r = length(q), a = atan(q.y, q.x);
  float R = .19 + .01 * sin(t * 3.1);
  float n = fbm(vec2(a * 2.2 + t * .5, r * 8. - t * 1.6)), n2 = fbm(q * 9. + vec2(t * .8, -t * .5));
  float shell = exp(-pow((r - R - (n - .5) * .08) * 17., 2.));
  float body = (1. - smoothstep(R - .13, R + .03, r)) * (.1 + pow(n2, 3.) * 2.4);
  float core = exp(-r * r * 190.) * (1.1 + .25 * sin(t * 9.));
  float arcs = 0.;
  for (int i = 0; i < 5; i++){
    float fi = float(i), tick = floor(t * 9. + fi * 3.7);
    float a0 = hash1(tick + fi * 17.) * 2. * PI, len = .1 + .22 * hash1(tick * 1.3 + fi);
    float da = abs(mod(a - a0 + PI, 2. * PI) - PI);
    da = abs(da - (noise(vec2(r * 26., tick + fi)) - .5) * .34 * smoothstep(R, R + .2, r));
    float reach = (1. - smoothstep(R + len * .4, R + len, r)) * smoothstep(R * .75, R, r);
    arcs += .0022 / (da * r + .0016) * reach * step(.35, hash1(tick * 2.1 + fi));
  }
  float pool = exp(-(p.x * p.x * 9. + pow(p.y - HZ + .1, 2.) * 70.)) * (.5 + .2 * sin(t * 7.)) * step(p.y, HZ);
  vec3 c = uColA * (shell * 1.25 + arcs * 1.3) + uColB * (body * 1.1 + pool * 1.2) + uColA * body * .25 + vec3(1.) * core * 1.2 + uColA * .05 / (r * 14. + .25);
  for (int i = 0; i < 12; i++){
    float fi = float(i), sp = .5 + hash1(fi) * 1.3, rr = R + .05 + .16 * hash1(fi * 3.1);
    float an = t * sp * (mod(fi, 2.) < 1. ? 1. : -1.) + fi * 1.7;
    vec2 s = vec2(cos(an), sin(an) * .55) * rr + vec2(0., .05);
    c += uColA * .00011 / (dot(p - s, p - s) + .00002);
  }
  return c;
}`;

  BODY.arc = `// Arc lightning: three bolts between two pylons, redrawn twenty times a second, mirrored in the floor.
float bolt(vec2 p, float seed, float t, float amp){
  float x = (p.x + .56) / 1.12; if (x < 0. || x > 1.) return 0.;
  float tick = floor(t * 20.) + seed, env = sin(x * PI);
  float y = (noise(vec2(x * 4., tick * 1.7)) - .5) * amp + (noise(vec2(x * 13., tick * 3.1)) - .5) * amp * .4 + (noise(vec2(x * 44., tick * 5.3)) - .5) * amp * .12;
  float d = abs(p.y - (y * env + .06));
  return .0032 / (d + .0022) + exp(-d * 16.) * .22;
}
vec3 fx(vec2 p, float t){
  float f1 = step(.25, hash1(floor(t * 20.))), f2 = step(.55, hash1(floor(t * 20.) + 9.));
  float b = bolt(p, 0., t, .34) * (.6 + .4 * f1) + bolt(p, 31., t, .2) * .55 * f2 + bolt(p, 77., t * .5, .5) * .25;
  vec3 c = uColA * b + vec3(1.) * b * b * .03;
  if (p.y < HZ){ vec2 m = vec2(p.x, 2. * HZ - p.y); c += uColA * (bolt(m, 0., t, .34) * (.6 + .4 * f1) + bolt(m, 31., t, .2) * .5 * f2) * .16 * (1. - smoothstep(0., .4, HZ - p.y)); }
  for (int i = 0; i < 2; i++){
    float sx = i == 0 ? -1. : 1.; vec2 tip = vec2(sx * .56, .06);
    float w = mix(.05, .02, smoothstep(HZ - .14, .04, p.y));
    float post = step(abs(p.x - sx * .6), w) * step(p.y, .05) * step(HZ - .16, p.y);
    occl = max(occl, post * .9);
    c += post * (vec3(.012, .014, .018) + vec3(.012) * step(.5, fract(p.y * 24.)) + uColA * .1 * f1);
    float hd = length(p - tip);
    c += uColA * (.004 / (hd * hd + .0007)) * (.7 + .3 * f1) + vec3(.07) * (1. - smoothstep(.028, .034, hd));
  }
  for (int i = 0; i < 10; i++){
    float fi = float(i), sx = mod(fi, 2.) < 1. ? -1. : 1., life = fract(t * (.7 + .5 * hash1(fi)) + hash1(fi * 7.));
    vec2 v0 = vec2((hash1(fi * 3.) - .5) * .5 - sx * .1, .25 + .3 * hash1(fi * 5.));
    vec2 s = vec2(sx * .56, .06) + v0 * life + vec2(0., -.9) * life * life;
    c += uColA * .00008 / (dot(p - s, p - s) + .00002) * (1. - life);
  }
  return c;
}`;

  BODY.fire = `// Flame jet: noise scrolled upward and squeezed into a jet that widens, leans and gives out into smoke.
vec3 fx(vec2 p, float t){
  vec2 base = vec2(0., HZ - .1), q = p - base; float h = q.y;
  vec3 c = vec3(.04, .042, .05) * step(abs(q.x), .06) * step(abs(h + .035), .035) + uColA * .3 * step(abs(q.x), .05) * step(abs(h + .004), .006);
  if (h > 0.){
    float w = .06 + h * .34 + .02 * sin(t * 5. + h * 9.);
    float x = q.x / w + (fbm(vec2(h * 3. - t * 1.4, t * .4)) - .5) * 1.8 * h;
    float n = fbm(vec2(q.x * 8., h * 5.5 - t * 3.4)), n2 = fbm(vec2(q.x * 19. + 3., h * 12. - t * 5.6));
    float f = max((1. - x * x) + (n - .5) * 1.15 + (n2 - .5) * .5 - h * 1.02, 0.);
    c += uColB * smoothstep(0., .4, f) * 1.3 + uColA * smoothstep(.2, .75, f) * 1.7 + vec3(1., .95, .8) * smoothstep(.65, 1.25, f) * 1.6;
    c += vec3(.035, .037, .042) * fbm(vec2(q.x * 4. + 9., h * 3. - t * 1.1)) * smoothstep(.3, .7, h) * (1. - smoothstep(.2, .5, abs(q.x)));
  }
  for (int i = 0; i < 18; i++){
    float fi = float(i), life = fract(t * (.22 + .25 * hash1(fi)) + hash1(fi * 9.));
    vec2 s = base + vec2((hash1(fi * 3.) - .5) * .22 + sin(life * 7. + fi) * .05 * life + (hash1(fi * 4.) - .5) * .5 * life, life * (.55 + .5 * hash1(fi * 5.)));
    c += uColA * .00009 / (dot(p - s, p - s) + .000015) * (1. - life) * (.6 + .4 * sin(t * 20. + fi));
  }
  c += uColA * exp(-(q.x * q.x * 10. + pow(p.y - HZ + .13, 2.) * 50.)) * .5 * step(p.y, HZ) * (.8 + .2 * sin(t * 13.));
  return c;
}`;

  BODY.portal = `// Rift portal: spiral arms falling into a dark centre, a ragged bright rim, sparks circling it.
vec3 fx(vec2 p, float t){
  vec2 q = (p - vec2(0., .03)) * vec2(1.22, 1.); float r = length(q), a = atan(q.y, q.x), R = .27;
  float sw = a + r * 9. - t * 1.3;
  float arms = pow(.5 + .5 * sin(sw * 3. + fbm(vec2(r * 7. - t, a * 2.)) * 5.), 2.2);
  float inner = 1. - smoothstep(R * .75, R, r), depth = smoothstep(0., R, r);
  float rim = exp(-pow((r - R - (fbm(vec2(a * 3. - t * .7, r * 12. + t * .5)) - .5) * .05) * 20., 2.));
  float wisps = fbm(vec2(a * 5. + t * .4, r * 6. - t * 1.2)) * exp(-max(r - R, 0.) * 9.) * smoothstep(R * .9, R * 1.1, r);
  float stars = step(.988, hash(floor(q * 140.))) * inner * (1. - depth) * (.6 + .4 * sin(t * 6. + q.x * 90.));
  vec3 c = uColB * arms * inner * depth * 1.5 + uColA * rim * 2. + uColA * wisps * .9 + vec3(1.) * rim * rim * .9 + vec3(.9, .95, 1.) * stars * 1.2;
  c += uColB * .025 / (r * r * 9. + .08);
  for (int i = 0; i < 14; i++){
    float fi = float(i), rr = R + .03 + .12 * hash1(fi * 2.3) * (.6 + .4 * sin(t * .7 + fi)), an = -t * (.8 + hash1(fi) * 1.2) + fi * .9;
    vec2 s = vec2(cos(an) * rr / 1.22, sin(an) * rr) + vec2(0., .03);
    c += uColA * .00009 / (dot(p - s, p - s) + .000015);
  }
  c += uColA * exp(-(p.x * p.x * 8. + pow(p.y - HZ + .1, 2.) * 60.)) * .45 * step(p.y, HZ);
  return c;
}`;

  BODY.muzzle = `// Muzzle flash and tracers: bursts at nine rounds a second, a flash per shot, smoke, and a tracer
// for each round that leaves a little higher than the last as the gun climbs.
vec3 fx(vec2 p, float t){
  const float RATE = 9.;
  float cyc = mod(t, 2.), firing = step(cyc, 1.25), shot = floor(t * RATE), ph = fract(t * RATE);
  float kick = firing * exp(-ph * 5.);
  vec2 m = vec2(-.42 - kick * .02, kick * .006), g = p - m;
  float slide = step(g.x, 0.) * step(-.62, g.x) * step(abs(g.y), .034);
  float comp = step(g.x, 0.) * step(-.09, g.x) * step(abs(g.y), .042);
  float frame = step(g.x, -.1) * step(-.62, g.x) * step(g.y, -.03) * step(-.075, g.y);
  float gx = g.x + (g.y + .07) * .22;
  float grip = step(-.58, gx) * step(gx, -.42) * step(g.y, -.07) * step(-.3, g.y);
  float body = max(max(slide, comp), max(frame, grip)), fl = firing * exp(-ph * 9.); occl = body * .95;
  vec3 c = body * (vec3(.004, .0045, .006) + uColA * fl * .3 * (.3 + .7 * smoothstep(-.6, 0., g.x))) + slide * vec3(.03, .034, .045) * step(abs(g.y - .031), .0025);
  float fr = length(g), fa = atan(g.y, g.x), seed = hash1(shot);
  float cone = exp(-pow(fa * 2.6, 2.)) * exp(-fr * 7.) * (.7 + .6 * fbm(vec2(fa * 6. + seed * 9., fr * 9. - ph * 3.)));
  float lobes = pow(abs(cos(fa * 2.5 + seed * 6.)), 10.) * exp(-fr * 13.);
  float ports = exp(-pow((fa - 1.45) * 3., 2.)) * exp(-fr * 15.) + exp(-pow((fa + 1.45) * 3., 2.)) * exp(-fr * 17.);
  float F = (cone * 2.2 + lobes * 1.2 + ports * 1.3) * step(-.02, g.x) + exp(-fr * fr * 900.) * 2.;
  c += (uColA * F * 1.5 + vec3(1., .95, .85) * F * F * .5) * fl * 3.;
  vec2 sp = g - vec2(.06 + cyc * .03, cyc * .05);
  c += vec3(.05, .052, .058) * fbm(sp * 7. + vec2(-t * .3, -t * .5)) * exp(-dot(sp, sp) * 9.) * .9 * smoothstep(0., .3, cyc) * (1. - smoothstep(1.6, 2., cyc));
  for (int i = 0; i < 7; i++){
    float s = shot - float(i), st = s / RATE, age = t - st, c2 = mod(st, 2.);
    if (c2 > 1.25 || age < 0.) continue;
    float n = floor(c2 * RATE);
    vec2 dir = normalize(vec2(1., .012 * n + (hash1(s) - .5) * .035));
    vec2 head = vec2(-.42, 0.) + dir * age * 3.4, tail = head - dir * min(.22, age * 3.4);
    vec2 pa = p - tail, ba = head - tail; float hh = clamp(dot(pa, ba) / dot(ba, ba), 0., 1.), d = length(pa - ba * hh);
    c += (uColA * 1.2 + vec3(1., .9, .7) * hh) * (.0016 / (d + .0012)) * hh;
  }
  c += uColA * fl * exp(-(pow(p.x + .3, 2.) * 5. + pow(p.y - HZ + .1, 2.) * 40.)) * .6 * step(p.y, HZ);
  return c;
}`;

  const EMBER = [[1.0, 0.46, 0.1], [0.9, 0.12, 0.02]], ARC = [[0.35, 0.8, 1.0], [0.1, 0.25, 1.0]], TOXIC = [[0.55, 1.0, 0.3], [0.05, 0.5, 0.2]], VOID = [[0.82, 0.42, 1.0], [0.3, 0.1, 0.9]];
  XD.PALETTES = [{ name: 'Ember', c: EMBER }, { name: 'Arc', c: ARC }, { name: 'Toxic', c: TOXIC }, { name: 'Void', c: VOID }];
  XD.EFFECTS = {
    muzzle: { name: 'Muzzle Flash + Tracers', text: 'Burst fire, smoke and tracer rounds', palette: 0, still: 0.67 },
    plasma: { name: 'Plasma Orb', text: 'A contained charge, arcing at the shell', palette: 1, still: 1.3 },
    shock: { name: 'Shockwave', text: 'Ground burst with a dust ring and sparks', palette: 0, still: 0.42 },
    arc: { name: 'Arc Lightning', text: 'A live arc between two pylons', palette: 1, still: 0.6 },
    fire: { name: 'Flame Jet', text: 'Pressurised fire, embers and smoke', palette: 0, still: 2.2 },
    portal: { name: 'Rift Portal', text: 'A spiral tear with orbiting sparks', palette: 3, still: 2.0 },
  };
  XD.effectOrder = ['muzzle', 'plasma', 'shock', 'arc', 'fire', 'portal'];
  XD.effectFrag = (id) => HEAD + BODY[id];
  XD.effectSource = (id) => BODY[id];

  // ---------- the blast door ----------
  // Two plates of the scratched-steel texture meet on a toothed seam. A lamp follows the pointer across the
  // normal map; uUnlock turns the collar of the lock, uOpen slides the plates apart and leaves the gap clear.
  XD.GATE_FRAG = `#version 300 es
precision highp float;
uniform vec2 uRes, uMouse; uniform float uTime, uOpen, uUnlock, uGlow, uPx; uniform sampler2D uN, uARM;
out vec4 o;
${COMMON}
const vec3 HOT = vec3(1., .42, .1);
const vec3 PAINT = vec3(.95, .58, .05), TAR = vec3(.035, .037, .042);
float zig(float y, float S){ float f = abs(fract(y / (S * .2) + .25) - .5) * 2.; return (smoothstep(.3, .7, f) - .5) * S * .07; }
void main(){
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y), c = uRes * .5; float S = min(uRes.x * 1.45, uRes.y);
  float off = uOpen * (uRes.x * .5 + S * .12);
  float rumble = (hash(vec2(floor(uTime * 50.), 3.)) - .5) * S * .006 * smoothstep(0., .06, uOpen) * (1. - smoothstep(.8, 1., uOpen));
  vec2 pl = p + vec2(off, rumble), pr = p - vec2(off, rumble);
  float sl = pl.x - (c.x + zig(pl.y, S)), sr = pr.x - (c.x + zig(pr.y, S));
  if (sl >= 0. && sr <= 0.){
    // the opening: first the thickness of each plate, then light spilling out of the room
    float wall = S * .02 * smoothstep(0., .1, uOpen), d = min(sl, -sr);
    if (d < wall){ o = vec4(mix(vec3(.2, .1, .04) * (.6 + uGlow * .5), vec3(.006), d / max(wall, 1.)), 1.); return; }
    float g = exp(-(d - wall) / (S * .1)) * uGlow * .42;
    o = vec4(HOT * g, g * .5); return;
  }
  bool L = sl < 0.; vec2 q = L ? pl : pr; float se = L ? -sl : sr, side = L ? 1. : -1.;
  vec2 uv = q / max(S * .95, 880.);
  vec3 tn = texture(uN, uv).xyz * 2. - 1., arm = texture(uARM, uv).rgb;
  vec3 N = vec3(tn.xy * 1.25, tn.z), emis = vec3(0.);
  vec3 alb = vec3(.19, .205, .24) * (.5 + arm.r * .85); float rough = clamp(.28 + arm.g * .55, .1, 1.), metal = 1., occ = 1.;
  vec2 d0 = q - c; float r = length(d0) / S, ang = atan(d0.y, d0.x), px = uPx / S; vec2 rd = d0 / max(length(d0), 1.);
  float wornPaint = smoothstep(.45, .72, arm.b * 1.2 + arm.r * .3);

  // chamfer where the plates meet
  N.x += side * (1. - smoothstep(0., 7. * uPx, se)) * .9; occ *= 1. - .6 * (1. - smoothstep(0., 2.5 * uPx, se));

  // the lock: a sunk dish, a hazard ring, a turning collar, a circle of bolts
  const float R0 = .352, R1 = .388, R2 = .452, RB = .492;
  if (r < R0){ alb *= .5; rough = min(rough + .12, 1.); occ *= mix(.5, 1., smoothstep(0., .05, R0 - r)); }
  N.xy -= rd * (1. - smoothstep(0., 3.5 * px, abs(r - R0))) * .9;
  if (r > R0 && r < R1){
    vec3 pc = fract(ang * 28. / (2. * PI) + r * 9.) > .5 ? PAINT : TAR;
    alb = mix(pc * (.65 + arm.r * .5), alb, wornPaint); metal = wornPaint; rough = mix(.62, rough, wornPaint);
  }
  for (int i = 0; i < 2; i++){ float rr = i == 0 ? R1 : R2, g = 1. - smoothstep(0., 2.5 * px, abs(r - rr)); N.xy -= rd * sign(r - rr) * g * .9; occ *= 1. - .55 * g; }
  if (r > R1 && r < R2){
    float sa = (ang + uUnlock * PI * .5) * 12. / (2. * PI), cell = fract(sa);
    alb *= mix(.8, 1.18, step(.5, fract(sa * .5)));
    float g = 1. - smoothstep(0., .03, min(cell, 1. - cell)); vec2 tg = vec2(-rd.y, rd.x);
    N.xy += tg * (cell > .5 ? 1. : -1.) * g * .9; occ *= 1. - .5 * g;
    float dash = (1. - smoothstep(.1, .14, abs(cell - .5))) * (1. - smoothstep(0., 2.2 * px, abs(r - (R1 + R2) * .5) - .004));
    emis += mix(HOT, vec3(.25, 1., .55), smoothstep(.55, 1., uUnlock)) * dash * (1.1 + uUnlock * 2.2) * (.65 + .35 * sin(uTime * 3. + floor(sa) * 1.3));
  }
  { float wa = 2. * PI / 16., ca = (floor(ang / wa) + .5) * wa; vec2 db = q - (c + vec2(cos(ca), sin(ca)) * RB * S); float rb = length(db) / (S * .016);
    if (rb < 1.){ N.xy += db / (S * .016) * .9; alb *= 1.25; rough *= .8; occ *= 1. - .7 * (1. - smoothstep(.34, .42, rb)); }
    else occ *= mix(.6, 1., smoothstep(1., 1.5, rb)); }

  // panel seams and rivets outside the lock
  if (r > .56){
    float sy = abs(d0.y) - S * .33, g = 1. - smoothstep(0., 2.5 * uPx, abs(sy));
    N.y -= sign(sy) * sign(d0.y) * g * .9; occ *= 1. - .55 * g;
    float sx = abs(d0.x) - S * .72; g = 1. - smoothstep(0., 2.5 * uPx, abs(sx));
    N.x -= sign(sx) * sign(d0.x) * g * .9; occ *= 1. - .55 * g;
    vec2 cp = vec2(mod(d0.x, S * .09) - S * .045, abs(sy) - S * .028); float rv = length(cp) / (S * .008);
    if (rv < 1.){ N.xy += vec2(cp.x, cp.y * sign(sy) * sign(d0.y)) / (S * .008) * .8; alb *= 1.2; }
    else occ *= mix(.7, 1., smoothstep(1., 1.6, rv));
  }
  // hazard bands along the top and bottom
  float edgeY = uRes.y * .5 - abs(d0.y), band = S * .075;
  if (edgeY < band && r > RB + .04){
    vec3 pc = fract((q.x + q.y * sign(d0.y)) / (S * .085)) > .5 ? PAINT : TAR;
    alb = mix(pc * (.65 + arm.r * .5), alb, wornPaint); metal = wornPaint; rough = mix(.62, rough, wornPaint);
  }
  if (r > RB + .04){ float g = 1. - smoothstep(0., 2.5 * uPx, abs(edgeY - band)); N.y += sign(d0.y) * sign(edgeY - band) * g * .9; occ *= 1. - .5 * g; }
  { float g = 1. - smoothstep(0., 2.5 * px, abs(r - RB - .04)); N.xy -= rd * g * .7; occ *= 1. - .4 * g; }   // the lip of the lock's own plate

  N = normalize(N); vec3 V = vec3(0., 0., 1.);
  vec3 F0 = mix(vec3(.04), alb, metal), dif = alb * (1. - metal), col = vec3(0.);
  float shin = mix(120., 6., rough), sk = mix(2.4, .2, rough);
  // the room's light, from the upper left
  vec3 Ld = normalize(vec3(-.5, -.62, .6)); float nl = max(dot(N, Ld), 0.);
  col += (dif * nl + F0 * (pow(max(dot(N, normalize(Ld + V)), 0.), shin) * sk + .22 * nl)) * vec3(.62, .74, 1.) * .75;
  // the lamp that follows the pointer
  vec3 lv = vec3(uMouse - p, S * .3); float dist = length(lv); Ld = lv / dist; nl = max(dot(N, Ld), 0.);
  float att = 1. / (1. + pow(dist / (S * .5), 2.) * 2.6);
  col += (dif * nl + F0 * (pow(max(dot(N, normalize(Ld + V)), 0.), shin) * sk * 1.6 + .5 * nl)) * vec3(1., .92, .82) * att * 2.6;
  // light leaking through the seam
  vec3 lg = normalize(vec3(side * se, 0., S * .035)); nl = max(dot(N, lg), 0.);
  float ga = uGlow / (1. + pow(se / (S * .075), 2.));
  col += (dif + F0 * .8) * nl * HOT * ga * 1.5 + F0 * pow(max(dot(N, normalize(lg + V)), 0.), 24.) * HOT * ga;
  col = col * occ + emis;
  col *= 1. - .55 * pow(length((p - c) / uRes) * 1.6, 2.);
  o = vec4(pow(aces(col), vec3(1. / 2.2)), 1.);
}`;
})();
