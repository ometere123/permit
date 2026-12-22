import { C, E, F, H, W, at, bg, blob, box, burst, cbox, circ, clamp, clip, cursor, eye, g, go, hash, iris, key, kin, lerp, line, ring, slam, talk, text, typed, wide } from "./motion.js";
import { clerks, pip, press, quill, wax } from "./cast.js";
const TW = ["STEPS", "REFUSAL", "INVOKE", "WAIT", "SLEEP", "KEYS", "THROTTLE", "DEBOUNCE", "FAN-OUT", "PRIORITY", "BATCH", "EVALS"];
const ground = (y, c) => { g.fillStyle = c; g.fillRect(-200, y, W + 400, 900); };
const toggle = (x, y, k, s = 1) => at(x, y, { s }, () => { cbox(0, 12, 400, 200, 100, C.ink); cbox(0, 0, 400, 200, 100, k > 0.5 ? C.amber : "#8b8672", C.ink, 12); const kx = lerp(-100, 100, k); circ(kx, 0, 74, "#fffaf0", C.ink, 12); text(k > 0.5 ? "ON" : "OFF", k > 0.5 ? -92 : 84, 18, 52, C.ink, { f: F.b, w: 800, align: "center", ls: 0.02 }); });
const form = (w, h, n) => { box(-w / 2 + 12, -h / 2 + 14, w, h, 10, "rgba(29,26,22,.22)"); box(-w / 2, -h / 2, w, h, 10, C.sheet, C.ink, 7); text(`Form DI-${n}`, -w / 2 + 34, -h / 2 + 58, 28, C.soft, { f: F.t, w: 700 }); text(["Application", "Declaration", "Annex to annex", "Proof of bulb", "Consent of moth", "Form about forms"][n % 6], -w / 2 + 32, -h / 2 + 124, 54, C.ink); for (let i = 0; i < 5; i++) box(-w / 2 + 34, -h / 2 + 160 + i * 62, (w - 68) * (i % 2 ? 0.72 : 1), 38, 4, null, C.rule, 4); };
const stampMark = (x, y, s, c = C.stamp, r = -0.05) => at(x, y, { s, r }, () => { cbox(0, 0, 1120, 380, 14, null, c, 20); cbox(0, 0, 1064, 324, 8, null, c, 6); text("PERMIT", 0, 86, 252, c, { w: 850, align: "center", ls: 0.01 }); });
/** Real interface, cropped by a camera given in page pixels (1280 wide). */
const ui = (img, cx, cy, z) => g.drawImage(img, W / 2 - cx * z, H / 2 - cy * z, 1280 * z, 720 * z);

// The opening: hook, promise, name, and a cut nobody sees into the live page.
function open(t, img) {
  if (t < 1.62) { // one click
    bg(C.paper); ground(860, "#e6d8b6"); const inn = go(t, -0.3, 0.7), press_ = key(t, [[1.28, 0], [1.38, 1], [1.62, 1]]), cx = key(t, [[0.1, 1980], [1.2, 1392]]), cy = key(t, [[0.1, 1120], [1.2, 556]]), look = clamp((cx - 700) / 900);
    pip(600, lerp(1300, 500, inn), t, { s: 1.28, shut: key(t, [[0.35, 0.72], [0.62, 0.06, E.out]]), lx: look * 0.9, ly: key(t, [[0.3, 0], [0.9, 0.35]]), brows: go(t, 0.6), tilt: 0.5, m: { curve: key(t, [[0.4, 0], [0.9, 1]]), open: 0 }, r: go(t, 0.7, 0.6) * 0.07, sq: ring(t, 0.45, 0.05, 2.4, 5), tip: ring(t, 0.3, 0.6, 1.6, 3) });
    line([[600, 905], [820, 960], [1100, 940], [1352, 760]], C.ink, 13); toggle(1352, 640, 1 - key(t, [[1.38, 0], [1.62, 0.42, E.out]]), 1); cursor(cx, cy, press_, 1.25);
  } else if (t < 4.5) { // STOP
    const h = 1.62, out = go(t, 4.12, 0.38, E.in); bg(C.red); const sh = ring(t, h, 26, 11, 9), up = go(t, 2.42, 0.5, E.io);
    at(sh, sh * 0.6, {}, () => {
      if (t < 3) { at(960, lerp(760, -260, up), {}, () => slam("STOP.", 0, 0, 640, C.sheet, t, h - 0.1, { step: 0.02, w: 900, ls: -0.05 })); burst(960, 540, t, h, C.ink, { r: 520, len: 560, n: 26, w: 22, d: 0.5 }); }
      const y = key(t, [[2.4, 1500], [2.85, 610, E.back]]), wm = talk(t, 2.95, 4.0), my = lerp(0, 700, out); if (t > 2.4) { cbox(1390, 720 + my, 900, 1010, 460, "#8f1f12"); cbox(1390, 720 + my, 900, 1010, 460, null, C.ink, 12); clip(() => { g.beginPath(); g.roundRect(940, 100, 900, 1080 + my, 450); }, () => quill(1390, y + 40 + my, t, { s: 1.5, lx: -0.75, ly: 0.15, say: wm, brows: 0.3, one: go(t, 3.3, 0.3), r: go(t, 3.0, 0.4) * -0.04 })); box(860, 1010 + my, 1060, 120, 10, "#6d1409", C.ink, 12); }
      const o = { out: 4.1, step: 0.1, w: 850 }; kin("Do you", 110, 400, 190, C.sheet, t, 2.9, o); kin("have a", 110, 590, 190, C.sheet, t, 3.1, o); kin("permit?", 110, 780, 190, C.amber, t, 3.35, o);
      const cu = key(t, [[h, 0], [h + 0.35, 1, E.out]]); if (t < 2.7) cursor(1392 + cu * 190, 556 + cu * 250 + go(t, 2.35, 0.35, E.in) * 500, 0, 1.25);
    });
  } else if (t < 9.0) { // the promise
    bg(C.ink); const k = go(t, 4.4, 0.55, E.out); circ(960, 540, 1400 * (1 - k), C.red);
    kin("Switching off a light", 960, 470, 150, C.sheet, t, 4.7, { align: "center", out: 6.85, step: 0.08 }); kin("used to take one click.", 960, 650, 150, C.sheet, t, 5.35, { align: "center", out: 6.9, step: 0.08, hot: { one: C.amber, "click.": C.amber } });
    if (t > 5.75 && t < 7.1) { const a = go(t, 5.75, 0.4, E.back) * (1 - go(t, 6.8, 0.25, E.in)); toggle(960, 830, 1 - go(t, 6.15, 0.18), 0.55 * a); }
    if (t > 7.0) { const w = go(t, 7.0, 0.3, E.back); at(960, 620, { s: lerp(0.7, 1, w), a: w * 2 }, () => text("We fixed that.", 0, 0, 260, C.amber, { align: "center", w: 850, ls: -0.035 })); }
    for (let i = 0; i < 34; i++) { const a = 7.75 + i * 0.03, d = go(t, a, 0.34, E.out); if (d > 0) at(lerp(960 + (hash(i) - 0.5) * 500, 160 + (i % 6) * 320 + (hash(i * 3) - 0.5) * 190, d), lerp(-700, 90 + Math.floor((i * 0.618 * 4) % 4) * 300 + (hash(i * 5) - 0.5) * 120, d), { r: (hash(i * 7) - 0.5) * 0.7 + (1 - d) * 1.4, s: 1.12 }, () => form(560, 620, i + 1)); }
  } else if (t < 11.0) { // the name
    bg(C.paper); const h = 9.12, k = go(t, 8.98, 0.14, E.in), sh = ring(t, h, 20, 12, 10), z = 1 + (t - 9) * 0.012; for (let i = 0; i < 34; i++) { const d = go(t, h, 0.5); at(lerp(160 + (i % 6) * 320 + (hash(i * 3) - 0.5) * 190, 960 + (160 + (i % 6) * 320 - 960) * 3.4, d), lerp(90 + Math.floor((i * 0.618 * 4) % 4) * 300 + (hash(i * 5) - 0.5) * 120, 540 + (90 + Math.floor((i * 0.618 * 4) % 4) * 300 - 540) * 4, d), { r: (hash(i * 7) - 0.5) * 0.7 + d * (hash(i) - 0.5) * 3, s: 1.12 }, () => form(560, 620, i + 1)); }
    const out = go(t, 10.6, 0.36, E.in); at(960 + sh, 470 + sh, { s: (k < 1 ? lerp(2.8, 1, k) : z) * (1 - out * 0.88), a: k * 1.5 * (1 - out * 0.5) }, () => stampMark(0, 0, 1)); burst(960, 470, t, h, C.stamp, { r: 640, len: 420, n: 30, w: 14, d: 0.5 }); if (t > 9.3 && t < 10.66) typed("Department of Illumination", 960 - wide("Department of Illumination", 52, { f: F.t, w: 700 }) / 2, 800, 52, C.ink, t, 9.4, 34);
  } else if (t < 14.7) { // one bulb, twelve procedures, and then it is simply the website
    const pull = go(t, 13.0, 0.95, E.io), z = lerp(1.3, 1, pull), ox = lerp(960, 1386, pull), oy = lerp(520, 562, pull), irisR = go(t, 13.05, 0.95, E.io) * 1900, push = go(t, 14.35, 0.45, E.in); bg(C.paper);
    at(960, 540, { s: 1 + push * 1.5 }, () => at(-960 + 560 * push * 0.9, -540 - 230 * push * 0.9, {}, () => at(ox, oy, { s: z }, () => at(-1386, -562, {}, () => {
      if (irisR > 1) iris(1386, 562, irisR, () => g.drawImage(img.landing, 0, 0, W, H)); const own = 1 - go(t, 13.75, 0.3, E.lin);
      at(0, 0, { a: own }, () => { const pk = go(t, 10.92, 0.45, E.back); at(1386, 516, { s: pk }, () => { if (pull < 0.9) circ(0, 0, 175, `rgba(255,190,60,${0.3 * (1 - pull)})`); pip(0, -8, t, { s: 0.735, glow: 0, shut: 0.3 + pull * 0.2, lx: Math.cos(t * 5.2 - 1.6) * 0.8 * (1 - pull), ly: Math.sin(t * 5.2 - 1.6) * 0.8 * (1 - pull), cap: 0, m: { curve: 0.5 }, tilt: 0.4 }); });
        for (let i = 0; i < 12; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 6, p = go(t, 11.35 + i * 0.075, 0.36, E.back), hot = 1 - go(t, 11.55 + i * 0.075, 0.6); at(1386 + Math.cos(a) * 318 * lerp(0.4, 1, p), 562 + Math.sin(a) * 318 * lerp(0.4, 1, p), { s: p, r: (1 - p) * -2 }, () => { circ(0, 0, 65, p > 0 && hot > 0.2 ? C.amber : C.sheet, C.rule, 3); g.setLineDash([8, 6]); circ(0, 0, 65, null, C.rule, 5); g.setLineDash([]); text(String(i + 1), 0, -8, 28, C.soft, { align: "center", w: 700, ls: 0 }); text(TW[i], 0, 24, 18, C.soft, { f: F.t, w: 700, align: "center" }); }); } });
      if (t > 13.9) { const b = key(t, [[13.75, 0], [14.25, 1]]), pr = key(t, [[14.25, 0], [14.33, 1], [14.45, 0]]); cursor(lerp(1250, 330, b), lerp(1150, 806, b), pr, 0.8); }
    })))); if (t < 13.1) { const o = { out: 12.85 }; kin("One", 70, 480, 118, C.ink, t, 10.95, o); kin("bulb.", 70, 600, 118, C.ink, t, 11.05, o); kin("Twelve", 1500, 480, 84, C.ink, t, 11.5, o); kin("procedures.", 1500, 570, 72, C.ink, t, 11.62, o); kin("No", 70, 890, 92, C.stamp, t, 12.2, o); kin("shortcuts.", 70, 985, 92, C.stamp, t, 12.3, o); }
  } else { // the live application, held still while things happen, moving on the result
    const m = go(t, 16.25, 0.8, E.io), en = go(t, 14.7, 0.6, E.out), z = lerp(lerp(3.4, 2.72, en), 2.72, m), cx = 872, cy = lerp(286, 440, m); ui(img.desk, cx, cy, z);
    if (t < 16.1) { const n = clamp((t - 15.05) / 0.95), X = W / 2 + (582 + n * 480 - cx) * z, Y = H / 2 + (250 - cy) * z; g.fillStyle = "#fffdf6"; if (n < 1) { g.fillRect(X, Y, (585 - n * 480) * z, 30 * z); g.fillStyle = C.ink; g.fillRect(X, Y + 8 * z, 2 * z, 18 * z); } }
    tag("8", "Debounce", "waits until you stop typing", t, 16.45);
  }
}
const tag = (n, name, note, t, a) => { const k = go(t, a, 0.45); if (k <= 0) return; at(lerp(-900, 70, k), 880, {}, () => { font2(); const w = wide(name, 50, { f: F.b, w: 700 }) + wide(note, 34, { f: F.t, w: 700 }) + 230; box(8, 10, w, 104, 52, "rgba(29,26,22,.35)"); box(0, 0, w, 104, 52, C.ink); circ(52, 52, 38, C.amber); text(n, 52, 69, 46, C.ink, { align: "center", w: 800, ls: 0 }); const x = 112 + text(name, 112, 69, 50, C.sheet, { f: F.b, w: 700, ls: -0.01 }); text(note, x + 30, 65, 34, C.rule, { f: F.t, w: 700 }); }); }; const font2 = () => {};

// The jam: cartoon on the left, the real journal of a real run on the right.
function retry(t, img) {
  bg(C.red); const J = 1.0, h = ring(t, J, 1, 7, 4); at(480 + h * 14, 690, {}, () => press(0, 0, t, { s: 0.8, r: 0.03 * go(t, J, 0.2), ram: key(t, [[0.4, 0.15], [0.72, 0, E.io], [J, 0.62, E.in]]), sq: key(t, [[0.4, 0], [0.74, 0.05], [J, -0.05, E.in], [J + 0.25, 0]]), lx: key(t, [[J, 0], [J + 0.5, 0], [J + 0.6, 0.8, E.out]]), ly: -0.2, pup: t < J + 0.6 ? 0.28 : 0.42, brows: t < J ? -1 : 1.2, tilt: t < J ? -0.7 : 0.8, shut: t < J && t > 0.45 ? 0.45 : 0.05, spring: go(t, J, 0.25, E.back), mo: 0.2 + h, m: { curve: 0.3, open: 0 } })); kin("“I’m fine.”", 960, 240, 150, C.sheet, t, 1.7, { w: 800 });
  const k = go(t, 2.3, 0.6); at(lerp(2100, 930, k), 360, { r: lerp(0.12, 0.012, k) }, () => { const z = 2.62, y0 = 338, hh = 86; box(14, 18, 960, hh * z, 16, "rgba(29,26,22,.35)"); clip(() => { g.beginPath(); g.roundRect(0, 0, 960, hh * z, 16); }, () => { bg("#17151c"); const col = (sx, sw, dx) => g.drawImage(img.retry, sx * 3, (y0 + 0) * 3, sw * 3, hh * 3, dx, 0, sw * z, hh * z); col(430, 366, 0); }); box(0, 0, 960, hh * z, 16, null, C.ink, 10); });
  kin("Only the jammed stamp", 930, 800, 92, C.sheet, t, 3.0, {}); kin("is tried again.", 930, 905, 92, C.amber, t, 3.35, {}); void img;
}
// Everything waits for a person.
function waits(t) {
  bg(C.amber); const sw = 0.18 + t * 0.02; for (let i = 0; i < 3; i++) circ(1400, 540, 640 - i * 120, i % 2 ? C.amber : "#ffb01f"); g.beginPath(); g.arc(1400, 540, 460, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - sw)); g.strokeStyle = C.ink; g.lineWidth = 34; g.lineCap = "butt"; g.stroke(); for (let i = 0; i < 60; i++) { const a = (i / 60) * Math.PI * 2; line([[1400 + Math.cos(a) * 500, 540 + Math.sin(a) * 500], [1400 + Math.cos(a) * (i % 5 ? 514 : 536), 540 + Math.sin(a) * (i % 5 ? 514 : 536)]], C.ink, i % 5 ? 5 : 11); }
  pip(1400, 500, t, { s: 1.12, glow: 0, shut: 0.24, lx: -0.7, ly: 0.35, m: { curve: -0.1 }, tilt: 0.6, brows: 0.4 }); const o = { step: 0.09, w: 850 }; kin("Then it", 100, 330, 200, C.ink, t, 0.2, o); kin("waits.", 100, 530, 200, C.ink, t, 0.5, o); kin("For you.", 100, 730, 200, C.stamp, t, 1.1, o); const k = go(t, 1.6, 0.4, E.back); at(100, 800, { s: 1 }, () => { if (k > 0) at(230, 74, { s: k }, () => { cbox(9, 11, 460, 118, 10, C.ink); cbox(0, 0, 460, 118, 10, C.sheet, C.ink, 9); text("Countersign", 0, 20, 58, C.ink, { f: F.b, w: 700, align: "center" }); }); });
}
// Fan-out: four windows, one bulb.
function four(t) {
  const L = [[C.sky, "watts", "It’s on.", 0, 0], ["#e8b7a0", "seal", "Same form.", 960, 0], ["#efcf7c", "paper", "Ten words.", 0, 540], ["#9cc2a4", "counter", "Signed. With a signature.", 960, 540]], look = [[0.75, 0.6], [-0.75, 0.6], [0.75, -0.6], [-0.75, -0.6]], q = go(t, 4.2, 0.25);
  L.forEach(([c, who, , x, y], i) => { const k = go(t, 0.1 + i * 0.09, 0.55, E.io), ox = (x ? 1 : -1) * (1 - k) * 1000; clip(() => { g.beginPath(); g.rect(x + ox, y, 960, 540); }, () => { g.fillStyle = c; g.fillRect(x + ox, y, 960, 540); const dir = x ? 1 : -1; for (let r = 0; r < 5; r++) circ(960 + ox, 540, 330 + r * 150, null, "rgba(255,255,255,.28)", 16); const lk = q > 0 ? [[1, 0], [-1, 0], [1, 0], [-1, 0]][i] : look[i]; clerks[who](x + 480 + dir * 232 + ox, y + 262, t, { s: 0.74, lx: lk[0], ly: lk[1], k: go(t, 0.9 + i * 0.25, 0.5, E.io), say: talk(t, 1.2 + i * 0.7, 1.7 + i * 0.7) }); void dir; }); });
  g.fillStyle = C.ink; g.fillRect(954, 0, 12, H * go(t, 0.1, 0.5)); g.fillRect(0, 534, W * go(t, 0.1, 0.5), 12); const p = go(t, 0.5, 0.45, E.back); circ(960, 540, 246 * p, C.paper, C.ink, 12); at(960, 540, { s: p }, () => pip(0, -26, t, { s: 0.8, glow: 0.35, shut: 0.3, lx: q ? 0 : Math.cos(t * 2.4) * 0.8, ly: q ? 0.1 : Math.sin(t * 2.4) * 0.6, m: { curve: -0.25 }, tilt: 0.7, brows: 0.5 }));
  L.forEach(([, , say, x, y], i) => { const a = 1.2 + i * 0.7, k = go(t, a, 0.32, E.back) * (1 - q); if (k <= 0) return; const lines = say.length > 12 ? say.split(/(?<=\.) /) : [say], s = lines.length > 1 ? 54 : 74, w = Math.max(...lines.map((l) => wide(l, s))) + 76, hh = lines.length * s * 1.08 + 46, X = (x ? 1236 : 684) - w / 2, Y = (y ? 925 : 145) - hh / 2; at(X + w / 2, Y + hh / 2, { s: k, r: (i % 2 ? 1 : -1) * 0.025 }, () => { cbox(8, 10, w, hh, 18, C.ink); cbox(0, 0, w, hh, 18, C.sheet, C.ink, 9); lines.forEach((l, j) => text(l, 0, -hh / 2 + 24 + s * (0.86 + j * 1.05), s, C.ink, { align: "center" })); }); });
}
// The pause, and then the dark.
function dark(t) {
  const D = 1.6, k = go(t, D, 0.55, E.out); bg(C.amber); if (k < 1 || t < D) pip(1380, 510, t, { s: 1.35, glow: 0.4, shut: 0.55, m: { curve: 0.4 }, lx: -0.3 }); if (t >= D) iris(1380, 510, k * 1900, () => { bg(C.night); const z = Math.max(0, Math.sin((t - D) * 1.7)); circ(1380, 510, 560, "#1c1925"); circ(1380, 510, 400, "#252131"); pip(1380, 510, t, { s: 1.35, on: 0, shut: 1, r: -0.09, sq: z * 0.02, m: { curve: 0.7, open: z * 0.25 }, tip: -0.15 }); for (let i = 0; i < 3; i++) { const q = ((t - D) * 0.35 + i / 3) % 1; at(1610 + q * 150 + Math.sin(q * 7) * 18, 330 - q * 250, { s: 0.5 + q, a: Math.sin(q * Math.PI) * go(t, D + 0.8), r: -0.15 }, () => text("z", 0, 0, 120, "#8f88a8", { w: 800 })); } });
  const c = t > D ? C.sheet : C.ink, o = { step: 0.1 }; kin("And then,", 110, 400, 150, c, t, 0.1, o); kin("once,", 110, 560, 150, t > D ? C.amber : C.stamp, t, 0.6, o); kin("the lamp goes off.", 110, 720, 118, t > D ? "#8f88a8" : C.ink, t, 1.05, o);
}
// All twelve, each one big for a beat.
const NAMES = ["Durable steps", "Fail fast", "Invoke", "Wait for event", "Sleep and cancel", "Concurrency keys", "Throttling", "Debounce", "Fan-out", "Priority", "Batching", "Agent evals"];
function twelve(t) { const p = clamp((t - 0.35) / 0.4, 0, 11.001), i0 = Math.floor(p), f = E.io(clamp((p - i0) / 0.5)), pos = Math.min(11, i0 + f); bg(C.green); at(0, 0, {}, () => { NAMES.forEach((n, i) => { const d = i - pos, a = Math.abs(d); if (a > 3.4) return; const hot = clamp(1 - a), s = lerp(112, 190, hot), y = 600 + d * 205 + Math.sign(d) * Math.min(1, a) * 26; g.globalAlpha = clamp(1.15 - a * 0.3); text(n, 440, y, s, hot > 0.5 ? C.amber : "#5fa283", { w: 850 }); text(String(i + 1), 380, y, s, hot > 0.5 ? C.sheet : "#5fa283", { w: 850, align: "right" }); g.globalAlpha = 1; }); }); }
// One action, then the joke.
function end(t) {
  const D = 2.6; if (t < D) { bg(C.paper); const k = go(t, 0.05, 0.14, E.in), sh = ring(t, 0.19, 18, 12, 10); at(960 + sh, 400 + sh, { s: lerp(2.6, 0.86, k), a: k * 1.5 }, () => stampMark(0, 0, 1)); burst(960, 400, t, 0.19, C.stamp, { r: 560, len: 380, n: 28, w: 13 }); kin("Apply for darkness.", 960, 760, 120, C.ink, t, 0.5, { align: "center" }); kin("permit-illumination.vercel.app", 960, 860, 52, C.soft, t, 0.9, { align: "center", f: F.b, w: 600 }); text("The lamp is virtual. Built on Inngest. Voices: elevenlabs.io", 960, 1010, 30, C.soft, { f: F.t, align: "center" }); return; }
  bg("#000"); const o = go(t, D + 1.5, 0.08); if (o > 0) { const lx = key(t, [[D + 2.1, 0], [D + 2.2, -0.9], [D + 2.7, -0.9], [D + 2.8, 0.9], [D + 3.2, 0.9], [D + 3.3, 0]]); for (const q of [-1, 1]) eye(960 + q * 92, 480, 66, 82, { lx, pup: 0.36, shut: key(t, [[D + 1.8, 0], [D + 1.86, 0.9], [D + 1.94, 0]]), lid: "#000" }); }
}
void [blob, wax];
// Beats joined by coloured bands or an iris; each new beat is already moving when it arrives.
const REEL = [["open", 18.2], ["retry", 4.9, "up"], ["waits", 3.9, "iris", 480, 300], ["four", 6.0, "left"], ["dark", 5.2, "iris", 960, 510], ["twelve", 5.5, "up"], ["end", 7.0, "iris", 960, 540]];
function reel(t, img) {
  let a = 0; for (let i = 0; i < REEL.length; i++) { const [n, d, kind, x, y] = REEL[i], u = t - a; a += d; if (u >= d && i < REEL.length - 1) continue; const X = 0.55; if (!i || u > X) return SHOW[n].draw(u, img);
    SHOW[REEL[i - 1][0]].draw(REEL[i - 1][1] + u, img); [[0, C.ink], [0.07, C.amber], [0.14, null]].forEach(([w, c]) => { const k = E.io(clamp((u - w) / (X - 0.14))), fn = c ? () => bg(c) : () => SHOW[n].draw(u, img); if (k <= 0) return; if (kind === "iris") iris(x, y, k * 2100, fn); else clip(() => { g.beginPath(); if (kind === "up") g.rect(0, H * (1 - k), W, H); else g.rect(W * (1 - k), 0, W, H); }, fn); }); return; }
}
export const REEL_LENGTH = REEL.reduce((s, r) => s + r[1], 0);
export const SHOW = { reel: { length: REEL_LENGTH, draw: reel }, open: { length: 18.2, draw: open }, retry: { length: 5, draw: retry }, waits: { length: 4, draw: waits }, four: { length: 6, draw: four }, dark: { length: 5, draw: dark }, twelve: { length: 5.6, draw: twelve }, end: { length: 7, draw: end } };
