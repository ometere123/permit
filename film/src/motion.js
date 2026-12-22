// Small flat-graphics toolkit. Every drawing is a pure function of time.
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, k) => a + (b - a) * k;
export const E = {
  lin: (k) => k, io: (k) => (k < 0.5 ? 8 * k ** 4 : 1 - (-2 * k + 2) ** 4 / 2), out: (k) => 1 - (1 - k) ** 4, in: (k) => k ** 4,
  back: (k) => 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2, antic: (k) => 2.4 * k ** 3 - 1.4 * k ** 2,
};
/** key(t, [[time, value, ease into it]…]) */
export function key(t, ks) { if (t <= ks[0][0]) return ks[0][1]; for (let i = 1; i < ks.length; i++) { const [t1, v1, e = E.io] = ks[i], [t0, v0] = ks[i - 1]; if (t < t1) return lerp(v0, v1, e((t - t0) / (t1 - t0))); } return ks.at(-1)[1]; }
export const go = (t, a, d = 0.5, e = E.out) => e(clamp((t - a) / d));
export const ring = (t, t0, amp = 1, hz = 3, decay = 6) => (t < t0 ? 0 : amp * Math.exp(-decay * (t - t0)) * Math.sin((t - t0) * hz * 2 * Math.PI));
export const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
export const C = { paper: "#f2e9d5", sheet: "#fbf6e9", ink: "#1d1a16", soft: "#55503f", rule: "#c9bc9c", amber: "#ffc23d", red: "#c2321f", stamp: "#a8281c", green: "#1f6448", blue: "#31506f", sky: "#a9c3cf", night: "#14121a" };
export const F = { d: '"Fraunces Variable"', b: '"Instrument Sans Variable"', t: '"Courier Prime"' };
export const W = 1920, H = 1080;
export let g; export const drawOn = (ctx) => (g = ctx);

export function at(x, y, o, fn) { g.save(); g.translate(x, y); if (o.r) g.rotate(o.r); if (o.k) g.transform(1, 0, o.k, 1, 0, 0); g.scale(o.sx ?? o.s ?? 1, o.sy ?? o.s ?? 1); if (o.a !== undefined) g.globalAlpha *= clamp(o.a); fn(); g.restore(); }
const paint = (f, s, w) => { if (f) { g.fillStyle = f; g.fill(); } if (s) { g.strokeStyle = s; g.lineWidth = w; g.lineJoin = g.lineCap = "round"; g.stroke(); } };
export const bg = (c) => { g.fillStyle = c; g.fillRect(-4000, -4000, 9920, 9080); };
export const circ = (x, y, r, f, s, w = 9) => { g.beginPath(); g.arc(x, y, Math.max(0, r), 0, 7); paint(f, s, w); };
export const ell = (x, y, a, b, f, s, w = 9, r = 0) => { g.beginPath(); g.ellipse(x, y, Math.max(0, a), Math.max(0, b), r, 0, 7); paint(f, s, w); };
export const box = (x, y, w, h, r, f, s, lw = 9) => { g.beginPath(); g.roundRect(x, y, w, h, r); paint(f, s, lw); };
export const cbox = (x, y, w, h, r, f, s, lw) => box(x - w / 2, y - h / 2, w, h, r, f, s, lw);
/** Smooth line or closed blob through points. */
export function trace(p, closed) { const n = p.length, q = (i) => (closed ? p[(i + n) % n] : p[clamp(i, 0, n - 1)]); g.beginPath(); g.moveTo(...p[0]); for (let i = 0; i < (closed ? n : n - 1); i++) { const a = q(i - 1), b = q(i), c = q(i + 1), d = q(i + 2), k = 1 / 6; g.bezierCurveTo(b[0] + (c[0] - a[0]) * k, b[1] + (c[1] - a[1]) * k, c[0] - (d[0] - b[0]) * k, c[1] - (d[1] - b[1]) * k, c[0], c[1]); } if (closed) g.closePath(); }
export const blob = (p, f, s, w = 9) => { trace(p, true); paint(f, s, w); };
export const line = (p, s, w = 9) => { trace(p); paint(null, s, w); };
export const poly = (p, f, s, w = 9) => { g.beginPath(); p.forEach((q, i) => g[i ? "lineTo" : "moveTo"](...q)); g.closePath(); paint(f, s, w); };
/** A limb with an ink outline: thick ink line, thinner colour line on top. */
export const limb = (p, c, w, o = 9) => { line(p, C.ink, w + o * 2); line(p, c, w); };
export function clip(path, fn) { g.save(); path(); g.clip(); fn(); g.restore(); }

export function font(size, { f = F.d, w = f === F.d ? 800 : 600, ls = f === F.d ? -0.025 : 0 } = {}) { g.font = `${w} ${size}px ${f}`; g.letterSpacing = `${size * ls}px`; }
export function text(s, x, y, size, c, o = {}) { font(size, o); g.textAlign = o.align ?? "left"; g.textBaseline = "alphabetic"; g.fillStyle = c; g.fillText(s, x, y); return g.measureText(s).width; }
export const wide = (s, size, o) => { font(size, o); return g.measureText(s).width; };
/** Words rise out of an invisible slot, one after the other, and leave the same way. */
export function kin(s, x, y, size, c, t, t0, { step = 0.07, dur = 0.5, out = 1e9, align = "left", hot = {}, rows, ...o } = {}) {
  if (t < t0 || t > out + 0.6) return; font(size, o); g.textAlign = "left"; const words = s.split(" "), sp = g.measureText(" ").width, ws = words.map((w) => g.measureText(w).width), tot = ws.reduce((a, b) => a + b, 0) + sp * (words.length - 1); let X = x - (align === "center" ? tot / 2 : align === "right" ? tot : 0);
  words.forEach((w, i) => { const a = go(t, t0 + i * step, dur), b = go(t, out + i * step * 0.4, 0.32, E.in), dy = (1 - a) * size * 1.15 - b * size * 1.2; g.save(); g.beginPath(); g.rect(X - size * 0.12, y - size * 0.98, ws[i] + size * 0.3, size * 1.28); g.clip(); g.fillStyle = hot[w] ?? c; g.fillText(w, X, y + dy); g.restore(); X += ws[i] + sp; }); void rows; return tot;
}
/** Letters land hard, out of order. */
export function slam(s, x, y, size, c, t, t0, { step = 0.035, align = "center", ...o } = {}) { font(size, o); g.textAlign = "left"; const tot = g.measureText(s).width; let X = x - (align === "center" ? tot / 2 : 0); [...s].forEach((ch, i) => { const w = g.measureText(s.slice(0, i + 1)).width - g.measureText(s.slice(0, i)).width, k = go(t, t0 + i * step, 0.16, E.in); if (k > 0) at(X + w / 2, y, { s: lerp(2.6, 1, k), r: (1 - k) * (i % 2 ? 0.3 : -0.3), a: clamp(k * 9) }, () => { g.fillStyle = c; g.textAlign = "center"; g.fillText(ch, 0, 0); }); X += w; }); return tot; }
export const typed = (s, x, y, size, c, t, t0, cps = 22, o = {}) => { const n = Math.floor(clamp((t - t0) * cps, 0, s.length)); if (t < t0) return; const w = text(s.slice(0, n), x, y, size, c, { f: F.t, w: 700, ...o }); if (n < s.length || (t * 2) % 1 < 0.5) { g.fillStyle = c; g.fillRect(x + (o.align === "center" ? w / 2 : w) + 5, y - size * 0.72, size * 0.09, size * 0.9); } };
/** Impact strokes around a point. */
export function burst(x, y, t, t0, c, { n = 16, r = 200, len = 150, w = 12, d = 0.45 } = {}) { const k = (t - t0) / d; if (k <= 0 || k >= 1) return; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + 0.13, q = 0.7 + 0.5 * hash(i), a0 = r + len * q * E.out(clamp(k * 1.05)), a1 = r + len * q * E.out(clamp(k * 1.9)); g.beginPath(); g.moveTo(x + Math.cos(a) * a0, y + Math.sin(a) * a0); g.lineTo(x + Math.cos(a) * a1, y + Math.sin(a) * a1); paint(null, c, w * (1 - k * 0.6)); } }
export const iris = (x, y, r, fn) => clip(() => { g.beginPath(); g.arc(x, y, Math.max(0, r), 0, 7); }, fn);
export function cursor(x, y, press = 0, s = 1) { at(x, y, { s: s * (1 - press * 0.18) }, () => poly([[0, 0], [0, 92], [21, 72], [36, 106], [54, 98], [39, 65], [68, 65]], C.ink, "#fff", 7)); }

// ---- faces ------------------------------------------------------------------
export function eye(x, y, a, b, { lx = 0, ly = 0, shut = 0, pup = 0.52, lid = C.amber, line: lw = 7, white = "#fff", cheek = 0 } = {}) {
  if (shut > 0.93) return line([[x - a, y + b * 0.1], [x, y + b * 0.42], [x + a, y + b * 0.1]], C.ink, lw * 1.15);
  ell(x, y, a, b, white); clip(() => { g.beginPath(); g.ellipse(x, y, a, b, 0, 0, 7); }, () => {
    const p = a * pup, px = x + lx * (a - p * 0.75), py = y + ly * (b - p * 0.8); ell(px, py, p, p * 1.12, C.ink); circ(px + p * 0.34, py - p * 0.42, p * 0.3, "#fff");
    const ly_ = y - b + shut * b * 1.75; g.beginPath(); g.moveTo(x - a * 1.3, y - b * 1.4); g.lineTo(x + a * 1.3, y - b * 1.4); g.lineTo(x + a * 1.3, ly_); g.quadraticCurveTo(x, ly_ + b * 0.3, x - a * 1.3, ly_); g.closePath(); if (shut > 0.02) { g.fillStyle = lid; g.fill(); g.strokeStyle = C.ink; g.lineWidth = lw; g.stroke(); }
    if (cheek > 0) ell(x, y + b * (1.95 - cheek * 0.75), a * 1.5, b, lid, C.ink, lw); });
  ell(x, y, a, b, null, C.ink, lw);
}
export function mouth(x, y, w, { curve = 0.5, open = 0, lw = 7 } = {}) { if (open > 0.04) { const h = open * w; g.beginPath(); g.moveTo(x - w, y - curve * 8); g.quadraticCurveTo(x, y + curve * 10, x + w, y - curve * 8); g.bezierCurveTo(x + w * 0.9, y + h * 1.5, x - w * 0.9, y + h * 1.5, x - w, y - curve * 8); g.closePath(); g.save(); g.fillStyle = "#4a130d"; g.fill(); g.clip(); ell(x, y + h * 1.25, w * 0.62, h * 0.55, "#e0614e"); g.restore(); g.strokeStyle = C.ink; g.lineWidth = lw; g.lineJoin = "round"; g.stroke(); } else line([[x - w, y - curve * w * 0.4], [x, y + curve * w * 0.4], [x + w, y - curve * w * 0.4]], C.ink, lw); }
export const brow = (x, y, w, tilt = 0, c = C.ink, lw = 11) => line([[x - w, y + tilt * 14], [x, y - 7], [x + w, y - tilt * 14]], c, lw);
export const blink = (t, seed = 1) => { const n = Math.floor((t + seed) / 2.9), a = n * 2.9 - seed + 0.4 + hash(n + seed) * 1.8, k = (t - a) / 0.15; return k > 0 && k < 1 ? Math.sin(k * Math.PI) : 0; };
export const talk = (t, a, b) => (t < a || t > b ? 0 : clamp(0.2 + 0.8 * Math.abs(Math.sin(t * 16) * Math.sin(t * 7.1 + 1))));

// ---- the voices, and the real footage ----------------------------------------
let D = { cues: {}, rolls: {} }, fetchFrame = () => null; export const setData = (d, f) => { D = d; fetchFrame = f; };
export const cue = (id) => D.cues[id] ?? { a: 0, b: 0, parts: [], text: "", start: [0] };
/** The moment a word or phrase of a line is spoken. */
export const said = (id, words) => { const c = cue(id); return c.start[Math.max(0, c.text.indexOf(words))] ?? c.a; };
export const saying = (id, t) => talk(t, cue(id).a, cue(id).b);
export const roll = (name) => D.rolls[name];
/** A real screenshot from a live recording at roll time rt, seen by a camera in page pixels. z is zoom; ox, oy is where the focus lands. */
export function shot(name, rt, cx, cy, z, { ox = W / 2, oy = 440, vw = W } = {}) {
  const r = roll(name), { x, y, width: w, height: h } = r.clip; let f = r.frames[0]; for (const q of r.frames) if (q.t <= rt) f = q; const im = fetchFrame(`rolls/${name}/${f.f}`);
  cx = w * z <= vw ? x + w / 2 : clamp(cx, x + vw / 2 / z, x + w - vw / 2 / z); if (vw === W) cy = h * z <= H ? y + h / 2 : clamp(cy, y + oy / z, y + h - (H - oy) / z); g.drawImage(im, ox + (x - cx) * z, oy + (y - cy) * z, w * z, h * z); return (px, py) => [ox + (px - cx) * z, oy + (py - cy) * z];
}
const pill = (x, y, w, h, c) => box(x, y, w, h, h / 2, c);
/** An Inngest primitive, named at the moment it happens. */
export function tag(n, name, note, t, a, b, y = 800) { const k = go(t, a, 0.42) * (1 - go(t, b, 0.3, E.in)); if (k <= 0) return; const w = Math.max(wide(name, 62, { f: F.b, w: 700, ls: -0.01 }), wide(note, 34, { f: F.t, w: 700 })) + 200; at(lerp(-w - 40, 60, k), y, {}, () => { box(9, 11, w, 136, 26, "rgba(29,26,22,.3)"); box(0, 0, w, 136, 26, C.ink, C.sheet, 5); circ(76, 68, 48, C.amber); text(String(n), 76, 90, 60, C.ink, { align: "center", w: 850, ls: -0.02 }); text(name, 148, 66, 62, C.sheet, { f: F.b, w: 700, ls: -0.01 }); text(note, 150, 110, 34, C.rule, { f: F.t, w: 700 }); }); }
/** Says plainly that this is the live site, and when a wait is sped up. */
export function live(t, a, b, note = "Live app, real run") { const k = go(t, a + 0.25, 0.35) * (1 - go(t, b - 0.3, 0.25, E.in)); if (k <= 0) return; const w = wide(note, 32, { f: F.b, w: 650 }) + 82; at(W - 50 - w, lerp(-80, 44, k), {}, () => { pill(0, 0, w, 60, C.ink); circ(36, 30, 10, C.red); text(note, 60, 41, 32, C.sheet, { f: F.b, w: 650 }); }); }
const WHO = { N: C.sheet, Q: "#f3b9a8", P: C.amber, R: "#a9c3cf", W: C.amber, S: "#a9c3cf", I: "#efcf7c", C: "#cbbfe6" };
export function captions(t) { for (const c of Object.values(D.cues)) { if (c.shown) continue; for (let i = 0; i < c.parts.length; i++) { const q = c.parts[i], end = c.parts[i + 1]?.a ?? c.b + 0.35; if (t < q.a - 0.06 || t >= end - (c.parts[i + 1] ? 0.06 : 0)) continue; const w = wide(q.text, 46, { f: F.b, w: 600 }) + 72, k = go(t, q.a - 0.06, 0.16); at(W / 2, 1002 + (1 - k) * 14, { a: 0.3 + k * 0.7 }, () => { cbox(0, 0, w, 82, 16, "rgba(24,21,17,.94)"); text(q.text, 0, 16, 46, WHO[c.who], { f: F.b, w: 600, align: "center" }); }); } } }
