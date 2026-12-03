// xDylanFPS: the five example models. Each one is built from parts by XD.Builder (engine.js) when the page loads,
// so the triangle and part counts the page shows are counted from the real mesh.
// Axes: +Y up, +Z forward. Sizes are in metres.
(function () {
  'use strict';
  const XD = window.XD, M = XD.M, RAD = Math.PI / 180;

  // materials: c colour, metal, rough, tex (how much of the steel texture shows), wear (bare metal on edges),
  // kind 1 = hazard stripes, 2 = glass or lamp; e + glow = light it gives off
  const GUN = { c: [0.2, 0.21, 0.24], metal: 1, rough: 0.42 };
  const DARK = { c: [0.07, 0.075, 0.085], metal: 1, rough: 0.52 };
  const STEEL = { c: [0.62, 0.64, 0.68], metal: 1, rough: 0.3 };
  const POLY = { c: [0.035, 0.037, 0.043], metal: 0, rough: 0.58, tex: 0.6, wear: 0.12 };
  const RUBBER = { c: [0.017, 0.017, 0.019], metal: 0, rough: 0.92, tex: 0.4, wear: 0 };
  const ORANGE = { c: [0.86, 0.27, 0.035], metal: 0, rough: 0.42, wear: 0.95 };
  const OLIVE = { c: [0.15, 0.18, 0.1], metal: 0, rough: 0.6, wear: 0.95 };
  const HAZARD = { c: [0.95, 0.58, 0.04], metal: 0, rough: 0.5, kind: 1, wear: 0.8 };
  const GLASS = { c: [0.012, 0.016, 0.024], metal: 1, rough: 0.06, tex: 0, kind: 2 };
  const COPPER = { c: [0.78, 0.4, 0.19], metal: 1, rough: 0.3 };
  const CYAN = { c: [0.02, 0.05, 0.06], metal: 0, rough: 0.3, tex: 0, kind: 2, e: [0.18, 0.8, 1.0], glow: 3.4 };
  const HOT = { c: [0.06, 0.03, 0.02], metal: 0, rough: 0.3, tex: 0, kind: 2, e: [1.0, 0.4, 0.07], glow: 3.6 };
  const GREEN = { c: [0.02, 0.06, 0.03], metal: 0, rough: 0.3, tex: 0, kind: 2, e: [0.2, 1.0, 0.45], glow: 3.2 };

  const MODELS = {
    // ---------------------------------------------------------------- recon drone
    drone: {
      name: 'Kestrel-4 Recon Drone', kind: 'Vehicle · Recon', size: '62 cm across',
      text: 'A quad-rotor scout: gimballed camera under the nose, guarded rotors, battery pack at the tail.',
      mats: [GUN, POLY, STEEL, ORANGE, CYAN, RUBBER, GLASS, HOT, DARK, HAZARD], texScale: 3.6, stripe: 50, fit: 0.92, lookY: -0.06, view: [0.62, 0.42],
      build(b) {
        b.S(0.4);
        b.use(0).rbox(0.46, 0.17, 0.92, 0.06, 3);
        b.use(3).at(0, 0.095, -0.04, (b) => b.rbox(0.36, 0.05, 0.6, 0.022, 2));
        b.use(8).at(0, 0.128, -0.04, (b) => b.rbox(0.2, 0.03, 0.34, 0.012, 1));
        for (let i = 0; i < 5; i++) b.use(1).at(0, 0.146, -0.16 + i * 0.06, (b) => b.rbox(0.15, 0.012, 0.03, 0.004, 1));
        b.use(1).at(0, -0.005, 0.47, (b) => b.rbox(0.34, 0.12, 0.08, 0.03, 2));
        for (const sx of [-1, 1]) { b.use(6).at(sx * 0.09, 0, 0.512, (b) => b.cyl(0.032, 0.02, 16, 0.004), 90); b.use(4).at(sx * 0.09, 0, 0.524, (b) => b.cyl(0.014, 0.004, 10, 0.001), 90).glow(sx * 0.09, 0, 0.54, 0.06, [0.2, 0.8, 1.0], 0.2); }
        // camera gimbal
        b.use(8).at(0, -0.11, 0.33, (b) => b.cyl(0.05, 0.06, 16, 0.008));
        b.use(1).at(0, -0.2, 0.33, (b) => b.sphere(0.095, 22, 10));
        b.use(0).at(0, -0.2, 0.33, (b) => b.torus(0.102, 0.014, 30, 8), 0, 0, 90);
        b.use(6).at(0, -0.205, 0.415, (b) => b.cyl(0.05, 0.036, 20, 0.006), 90);
        b.use(4).at(0, -0.205, 0.435, (b) => b.cyl(0.03, 0.006, 16, 0.001), 90).glow(0, -0.205, 0.46, 0.13, [0.2, 0.85, 1.0], 0.2);
        // arms, motors, guards, rotors
        const pods = [[0.5, 0.5], [-0.5, 0.5], [0.5, -0.5], [-0.5, -0.5]];
        pods.forEach(([x, z], i) => {
          const ang = Math.atan2(x, z) / RAD;
          b.use(0).at(x * 0.608, 0.01, z * 0.608, (b) => b.rbox(0.085, 0.055, 0.5, 0.022, 2), 0, ang);
          b.use(3).at(x * 0.608, 0.04, z * 0.608, (b) => b.rbox(0.03, 0.01, 0.3, 0.004, 1), 0, ang);
          b.use(8).at(x, 0.03, z, (b) => b.cyl(0.075, 0.13, 24, 0.012));
          b.use(2).at(x, 0.105, z, (b) => b.cyl(0.05, 0.03, 20, 0.006));
          b.use(1).at(x, 0.075, z, (b) => b.torus(0.27, 0.016, 44, 8));
          for (const a of [60, 180, 300]) b.push().T(x, 0.075, z).RY(ang + a).T(0, 0, 0.17).use(1).rbox(0.018, 0.012, 0.2, 0.004, 1).pop();
          const lamp = z > 0 ? 4 : 7, col = z > 0 ? [0.2, 0.8, 1.0] : [1.0, 0.4, 0.08];
          b.use(lamp).at(x * 1.11, 0.03, z * 1.11, (b) => b.rbox(0.03, 0.03, 0.02, 0.006, 1), 0, ang).glow(x * 1.13, 0.03, z * 1.13, 0.07, col, 0.5);
          b.use(1, i + 1).cyl(0.03, 0.03, 14, 0.004).rbox(0.5, 0.008, 0.045, 0.004, 1).push().RY(90).rbox(0.5, 0.008, 0.045, 0.004, 1).pop().use(1, 0);
        });
        // skids
        for (const sx of [-1, 1]) {
          b.use(1).tube([[sx * 0.15, -0.08, 0.26], [sx * 0.2, -0.2, 0.3], [sx * 0.22, -0.27, 0.24], [sx * 0.22, -0.27, -0.24], [sx * 0.2, -0.2, -0.3], [sx * 0.15, -0.08, -0.26]], 0.014, 8, 5);
          for (const z of [-0.2, 0.2]) b.use(5).at(sx * 0.22, -0.275, z, (b) => b.cyl(0.024, 0.07, 12, 0.006), 90);
        }
        // battery, antenna, fasteners, side panels
        b.use(8).at(0, 0, -0.5, (b) => b.rbox(0.3, 0.13, 0.12, 0.025, 2));
        b.use(9).at(0, 0, -0.562, (b) => b.rbox(0.24, 0.04, 0.008, 0.002, 1));
        b.use(2).at(0.12, 0.2, -0.36, (b) => b.cyl(0.006, 0.22, 8, 0.001));
        b.use(7).at(0.12, 0.315, -0.36, (b) => b.sphere(0.014, 10, 6)).glow(0.12, 0.315, -0.36, 0.08, [1.0, 0.35, 0.08], 0.9);
        for (const sx of [-1, 1]) for (const z of [-0.3, -0.04, 0.22]) b.use(2).at(sx * 0.15, 0.122, z, (b) => b.cyl(0.012, 0.008, 10, 0.002));
        for (const sx of [-1, 1]) { b.use(1).at(sx * 0.232, 0, -0.02, (b) => b.rbox(0.012, 0.09, 0.5, 0.004, 1)); b.use(7).at(sx * 0.239, 0.02, -0.02, (b) => b.rbox(0.004, 0.012, 0.34, 0.001, 1)); for (const z of [-0.14, -0.02, 0.1]) b.glow(sx * 0.25, 0.02, z, 0.05, [1.0, 0.4, 0.08], 0.1); }
      },
      anim(t) { const G = [null]; [[0.5, 0.5], [-0.5, 0.5], [0.5, -0.5], [-0.5, -0.5]].forEach(([x, z], i) => G.push(M.mul(M.trans(x * 0.4, 0.135 * 0.4, z * 0.4), M.rotY(t * (i % 3 === 0 ? 19 : -19) + i)))); return G; },
    },

    // ---------------------------------------------------------------- sidearm
    sidearm: {
      name: 'VX-9 Sidearm', kind: 'Weapon · Pistol', size: '23 cm long',
      text: 'Compensated service pistol: serrated slide, accessory rail, under-barrel light and a rubber-panelled grip.',
      mats: [GUN, POLY, STEEL, ORANGE, CYAN, RUBBER, GLASS, HOT, DARK], texScale: 13, fit: 0.9, lookY: 0.0, view: [1.0, 0.16],
      build(b) {
        b.S(0.2);
        b.use(0).at(0, 0.3, 0.06, (b) => b.rbox(0.15, 0.14, 0.92, 0.022, 3));
        b.use(8).at(0, 0.375, 0.04, (b) => b.rbox(0.06, 0.012, 0.76, 0.004, 1));
        for (let i = 0; i < 7; i++) for (const sx of [-1, 1]) b.use(8).at(sx * 0.0755, 0.3, -0.36 + i * 0.028, (b) => b.rbox(0.006, 0.105, 0.012, 0.002, 1), 14);
        for (let i = 0; i < 3; i++) for (const sx of [-1, 1]) b.use(8).at(sx * 0.0755, 0.31, 0.3 + i * 0.05, (b) => b.rbox(0.004, 0.05, 0.022, 0.002, 1), 20);
        b.use(8).at(0.05, 0.345, 0.12, (b) => b.rbox(0.06, 0.052, 0.2, 0.008, 1));
        b.use(8).at(0, 0.385, 0.46, (b) => b.rbox(0.022, 0.03, 0.04, 0.004, 1));
        b.use(4).at(0, 0.392, 0.439, (b) => b.rbox(0.008, 0.008, 0.004, 0.001, 1));
        for (const sx of [-1, 1]) b.use(8).at(sx * 0.035, 0.385, -0.36, (b) => b.rbox(0.025, 0.03, 0.035, 0.004, 1));
        // compensator and muzzle
        b.use(0).at(0, 0.3, 0.57, (b) => b.rbox(0.165, 0.155, 0.12, 0.02, 2));
        for (const z of [0.545, 0.595]) b.use(8).at(0, 0.378, z, (b) => b.rbox(0.09, 0.01, 0.022, 0.003, 1));
        b.use(2).at(0, 0.3, 0.6, (b) => b.lathe([[0, -0.05], [0.036, -0.05], [0.036, 0.05], [0.021, 0.05], [0.021, -0.02], [0, -0.02]], 22), 90);
        // frame, rail, light
        b.use(1).at(0, 0.195, 0.12, (b) => b.rbox(0.14, 0.09, 0.74, 0.02, 2));
        for (let i = 0; i < 4; i++) b.use(1).at(0, 0.142, 0.2 + i * 0.06, (b) => b.rbox(0.12, 0.025, 0.035, 0.005, 1));
        b.use(8).at(0, 0.085, 0.33, (b) => b.rbox(0.11, 0.1, 0.24, 0.02, 2));
        b.use(6).at(0, 0.085, 0.455, (b) => b.cyl(0.04, 0.02, 18, 0.004), 90);
        b.use(4).at(0, 0.085, 0.467, (b) => b.cyl(0.026, 0.004, 14, 0.001), 90).glow(0, 0.085, 0.5, 0.15, [0.25, 0.85, 1.0], 0.15);
        b.use(3).at(0, 0.085, 0.3, (b) => b.rbox(0.114, 0.03, 0.05, 0.004, 1));
        // grip: outline drawn in (forward, up), pushed through the width
        b.push().RY(-90).use(1).extrude([[0.02, 0.16], [-0.33, 0.16], [-0.4, 0.1], [-0.5, -0.4], [-0.47, -0.44], [-0.2, -0.44], [-0.17, -0.4], [-0.1, 0.0], [-0.02, 0.06]], 0.125, 0.02)
          .use(5).extrude([[-0.15, 0.02], [-0.35, 0.05], [-0.44, -0.35], [-0.23, -0.37]], 0.139, 0.008).pop();
        b.use(1).at(0, 0.2, -0.4, (b) => b.rbox(0.1, 0.06, 0.12, 0.025, 2), -20);
        b.use(1).tube([[0, 0.15, 0.2], [0, 0.02, 0.19], [0, -0.03, 0.1], [0, -0.03, -0.02], [0, 0.03, -0.09]], 0.014, 8, 5);
        b.use(3).at(0, 0.07, 0.06, (b) => b.rbox(0.03, 0.12, 0.035, 0.012, 2), 14);
        b.use(8).at(0, -0.455, -0.335, (b) => b.rbox(0.135, 0.035, 0.34, 0.012, 1));
        // controls and pins
        for (const sx of [-1, 1]) { b.use(2).at(sx * 0.072, 0.21, -0.05, (b) => b.cyl(0.016, 0.012, 12, 0.003), 0, 0, 90); b.use(2).at(sx * 0.071, 0.19, 0.2, (b) => b.cyl(0.01, 0.008, 10, 0.002), 0, 0, 90); }
        b.use(8).at(-0.078, 0.225, -0.13, (b) => b.rbox(0.012, 0.022, 0.11, 0.004, 1));
        b.use(3).at(-0.078, 0.235, -0.3, (b) => b.rbox(0.014, 0.03, 0.06, 0.005, 1));
        for (const sx of [-1, 1]) { b.use(7).at(sx * 0.0762, 0.262, 0.1, (b) => b.rbox(0.003, 0.01, 0.4, 0.001, 1)); for (const z of [-0.05, 0.1, 0.25]) b.glow(sx * 0.085, 0.262, z, 0.05, [1.0, 0.4, 0.08], 0.1); }
      },
    },

    // ---------------------------------------------------------------- supply crate
    crate: {
      name: 'Supply Crate Mk II', kind: 'Prop · Container', size: '124 × 68 × 78 cm',
      text: 'A stackable field crate: ribbed shell, steel corner guards, over-centre latches and carry handles.',
      mats: [OLIVE, DARK, STEEL, ORANGE, HAZARD, RUBBER, POLY, GREEN, GUN], texScale: 1.2, stripe: 12, fit: 0.95, lookY: -0.04, view: [0.55, 0.36],
      build(b) {
        b.use(0).at(0, -0.06, 0, (b) => b.rbox(1.2, 0.5, 0.74, 0.03, 2));
        b.use(0).at(0, 0.27, 0, (b) => b.rbox(1.24, 0.14, 0.78, 0.03, 2));
        b.use(6).at(0, 0.195, 0, (b) => b.rbox(1.18, 0.02, 0.72, 0.004, 1));
        for (const sz of [-1, 1]) for (let i = 0; i < 5; i++) b.use(0).at(-0.44 + i * 0.22, -0.06, sz * 0.375, (b) => b.rbox(0.07, 0.44, 0.03, 0.01, 1));
        for (const sx of [-1, 1]) for (let i = 0; i < 2; i++) b.use(0).at(sx * 0.605, -0.06, -0.15 + i * 0.3, (b) => b.rbox(0.03, 0.44, 0.07, 0.01, 1));
        for (let i = 0; i < 3; i++) b.use(0).at(-0.36 + i * 0.36, 0.345, 0, (b) => b.rbox(0.1, 0.02, 0.66, 0.008, 1));
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
          b.use(1).at(sx * 0.575, -0.285, sz * 0.345, (b) => b.rbox(0.11, 0.11, 0.11, 0.015, 2));
          b.use(1).at(sx * 0.6, 0.3, sz * 0.37, (b) => b.rbox(0.1, 0.12, 0.1, 0.015, 2));
          b.use(2).at(sx * 0.6, 0.362, sz * 0.37, (b) => b.cyl(0.014, 0.008, 10, 0.002));
          b.use(5).at(sx * 0.45, 0.348, sz * 0.24, (b) => b.cyl(0.035, 0.012, 14, 0.003));
        }
        for (const sx of [-1, 1]) {
          const x = sx * 0.34;
          b.use(8).at(x, 0.1, 0.385, (b) => b.rbox(0.12, 0.16, 0.02, 0.006, 1));
          b.use(8).at(x, 0.25, 0.4, (b) => b.rbox(0.12, 0.06, 0.02, 0.006, 1));
          b.use(3).at(x, 0.13, 0.404, (b) => b.rbox(0.07, 0.15, 0.022, 0.008, 2));
          b.use(2).at(x, 0.2, 0.412, (b) => b.cyl(0.012, 0.1, 10, 0.002), 0, 0, 90);
          b.use(2).at(x, 0.06, 0.412, (b) => b.cyl(0.01, 0.08, 10, 0.002), 0, 0, 90);
          b.use(2).at(x, 0.195, -0.392, (b) => b.cyl(0.016, 0.14, 12, 0.003), 0, 0, 90);
          b.use(8).at(sx * 0.622, 0, 0, (b) => b.rbox(0.02, 0.16, 0.34, 0.006, 1));
          b.use(2).tube([[sx * 0.63, 0.03, -0.12], [sx * 0.7, 0.03, -0.12], [sx * 0.7, 0.03, 0.12], [sx * 0.63, 0.03, 0.12]], 0.014, 8, 4);
          b.use(5).at(sx * 0.7, 0.03, 0, (b) => b.cyl(0.02, 0.16, 12, 0.004), 90);
        }
        b.use(4).at(0, 0.27, 0.392, (b) => b.rbox(0.5, 0.07, 0.006, 0.002, 1));
        b.use(2).at(0.18, 0.345, 0.2, (b) => b.rbox(0.2, 0.008, 0.1, 0.003, 1));
        b.use(7).at(-0.18, 0.348, 0.22, (b) => b.cyl(0.016, 0.01, 12, 0.002)).glow(-0.18, 0.36, 0.22, 0.08, [0.2, 1.0, 0.5], 0.6);
      },
    },

    // ---------------------------------------------------------------- arc cell
    cell: {
      name: 'Arc Cell', kind: 'Prop · Power', size: '132 cm tall',
      text: 'A portable energy cell: a live core wound in copper, held in a four-rod roll cage between two machined caps.',
      mats: [GUN, DARK, STEEL, COPPER, CYAN, GLASS, HAZARD, POLY, ORANGE], texScale: 1.5, stripe: 10, fit: 0.9, lookY: 0.0, view: [0.5, 0.26],
      build(b) {
        const cap = [[0, 0], [0.3, 0], [0.33, 0.03], [0.33, 0.1], [0.3, 0.13], [0.3, 0.17], [0.24, 0.2], [0.24, 0.24], [0, 0.24]];
        b.use(0).at(0, -0.56, 0, (b) => b.lathe(cap, 40));
        b.use(0).at(0, 0.56, 0, (b) => b.lathe(cap, 40), 180);
        b.use(4).cyl(0.105, 0.66, 24, 0.012).glow(0, 0, 0, 0.62, [0.12, 0.6, 1.0], 0.12).glow(0, 0.2, 0, 0.3, [0.2, 0.8, 1.0], 0.2).glow(0, -0.2, 0, 0.3, [0.2, 0.8, 1.0], 0.2);
        for (let i = -2; i <= 2; i++) b.use(3).at(0, i * 0.115, 0, (b) => b.torus(0.145, 0.024, 36, 10));
        for (let k = 0; k < 4; k++) { const a = (45 + k * 90) * RAD; b.use(2).at(Math.cos(a) * 0.27, 0, Math.sin(a) * 0.27, (b) => b.cyl(0.018, 0.66, 10, 0.003)); }
        for (const y of [-0.17, 0.17]) b.use(0).at(0, y, 0, (b) => b.torus(0.27, 0.014, 40, 8));
        for (let k = 0; k < 8; k++) { const a = (22.5 + k * 45) * RAD; b.use(2).at(Math.cos(a) * 0.22, 0.566, Math.sin(a) * 0.22, (b) => b.cyl(0.022, 0.014, 6, 0.003)); }
        b.use(2).tube([[-0.16, 0.56, 0], [-0.16, 0.7, 0], [0.16, 0.7, 0], [0.16, 0.56, 0]], 0.02, 10, 5);
        b.use(7).at(0, 0.708, 0, (b) => b.cyl(0.03, 0.2, 12, 0.005), 0, 0, 90);
        b.use(1).at(0, -0.59, 0, (b) => b.cyl(0.38, 0.06, 44, 0.012));
        b.use(6).at(0, -0.495, 0, (b) => b.lathe([[0.333, -0.03], [0.333, 0.03]], 40));
        b.use(8).at(0.34, 0.495, 0, (b) => b.cyl(0.035, 0.07, 14, 0.006), 0, 0, 90);
        b.use(1).at(0.34, -0.495, 0, (b) => b.cyl(0.03, 0.06, 14, 0.006), 0, 0, 90);
        b.use(2).tube([[0.36, 0.495, 0], [0.42, 0.495, 0], [0.42, 0.2, 0], [0.42, -0.2, 0], [0.42, -0.495, 0], [0.36, -0.495, 0]], 0.016, 8, 4);
        b.use(4).at(0, 0.5, 0.332, (b) => b.rbox(0.12, 0.03, 0.006, 0.002, 1)).glow(0, 0.5, 0.35, 0.09, [0.2, 0.8, 1.0], 0.3);
      },
    },

    // ---------------------------------------------------------------- pulse grenade
    grenade: {
      name: 'Pulse Grenade', kind: 'Weapon · Thrown', size: '11 cm tall',
      text: 'Ribbed shell with a charge band, fuse block, a sprung lever down the side and a pull ring on its pin.',
      mats: [GUN, DARK, STEEL, ORANGE, HOT, POLY], texScale: 22, fit: 0.86, lookY: 0.02, view: [0.9, 0.2],
      build(b) {
        b.S(0.13);
        const R = (y) => 0.26 * Math.sqrt(1 - Math.pow(y / 0.34, 2)), N = 7, st = 0.6 / N, g = 0.014, p = [[0, -0.3]];
        for (let i = 0; i < N; i++) { const y0 = -0.3 + i * st, y1 = y0 + st; p.push([R(y0) - 0.024, y0], [R(y0 + g), y0 + g], [R((y0 + y1) / 2), (y0 + y1) / 2], [R(y1 - g), y1 - g], [R(y1) - 0.024, y1]); }
        p.push([0, 0.3]);
        b.use(0).lathe(p, 44, 20);
        b.use(4).lathe([[0.26, -0.022], [0.268, -0.014], [0.268, 0.014], [0.26, 0.022]], 44);
        for (let k = 0; k < 6; k++) { const a = k * 60 * RAD; b.glow(Math.cos(a) * 0.28, 0, Math.sin(a) * 0.28, 0.11, [1.0, 0.4, 0.07], 0.25); }
        b.use(1).at(0, -0.31, 0, (b) => b.cyl(0.1, 0.03, 20, 0.006));
        b.use(2).at(0, 0.33, 0, (b) => b.cyl(0.1, 0.07, 24, 0.01));
        b.use(1).at(0, 0.42, 0, (b) => b.rbox(0.17, 0.12, 0.15, 0.02, 2));
        b.use(2).at(0, 0.5, 0, (b) => b.cyl(0.045, 0.05, 16, 0.008));
        b.use(3).extrude(XD.stripOutline([[-0.07, 0.487], [0.06, 0.487], [0.13, 0.45], [0.2, 0.3], [0.272, 0.1], [0.288, -0.05]], 0.016), 0.09, 0.004);
        b.use(2).at(0, 0.42, 0, (b) => b.cyl(0.012, 0.26, 8, 0.002), 90);
        b.use(2).at(0, 0.355, 0.135, (b) => b.torus(0.065, 0.009, 28, 8), 90);
        b.use(4).at(-0.086, 0.43, 0, (b) => b.rbox(0.004, 0.02, 0.05, 0.001, 1)).glow(-0.1, 0.43, 0, 0.07, [1.0, 0.4, 0.07], 0.8);
      },
    },
  };

  XD.MODELS = MODELS;
  XD.modelOrder = ['drone', 'sidearm', 'crate', 'cell', 'grenade'];
  XD.getModel = function (id) {
    const def = MODELS[id]; if (!def) throw new Error('no model called ' + id);
    if (!def.mesh) { const b = new XD.Builder(); def.build(b); def.mesh = b.done(); def.id = id; }
    return def;
  };
})();
