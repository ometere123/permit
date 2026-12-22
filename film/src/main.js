import { H, W, drawOn, setData } from "./motion.js";
import { SHOW, crisp } from "./scenes.js";
const Q = new URLSearchParams(location.search), w = +(Q.get("w") ?? W), k = w / W, fonts = ["850 40px 'Fraunces Variable'", "600 40px 'Instrument Sans Variable'", "400 40px 'Courier Prime'", "700 40px 'Courier Prime'"];
await Promise.all(fonts.map((f) => document.fonts.load(f)));
const pic = async (n) => { const i = new Image(); i.src = `/media/${n}.png`; await i.decode(); return createImageBitmap(i); }, img = Object.fromEntries(await Promise.all(["landing", "ceremony"].map(async (n) => [n, await pic(n)])));
// Footage frames are fetched when a drawing asks for one: it throws, waits, and draws again.
const held = new Map(), wanted = {}; setData(await (await fetch("/media/cues.json")).json(), (path) => { const b = held.get(path); if (b) { held.delete(path); held.set(path, b); return b; } throw Object.assign(wanted, { path }); });
const load = async (path) => { const b = await createImageBitmap(await (await fetch(`/media/${path}`)).blob()); held.set(path, b); while (held.size > 5) { const [k0, b0] = held.entries().next().value; held.delete(k0); b0.close(); } };
const mk = () => { const c = document.createElement("canvas"); c.width = w; c.height = H * k; return c; }, out = mk(), pass = mk(), o = out.getContext("2d"), p = pass.getContext("2d", { alpha: false }); document.body.append(out); p.imageSmoothingQuality = "high";
// paper tooth: printed graphics, not vector-clean ones
const tooth = [0, 1, 2].map((s) => { const c = document.createElement("canvas"); c.width = c.height = 512; const x = c.getContext("2d"), d = x.createImageData(512, 512); let r = 7 + s * 99; for (let i = 0; i < d.data.length; i += 4) { r = (r * 16807) % 2147483647; const v = 112 + (r % 32); d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; } x.putImageData(d, 0, 0); return c; });
window.shoot = async (name, t, { samples = 5, fps = 30, shutter = 0.3 } = {}) => {
  drawOn(p); if (crisp(t)) samples = 1; for (let i = 0; i < samples; i++) { p.reset(); p.imageSmoothingQuality = "high"; p.setTransform(k, 0, 0, k, 0, 0); p.globalAlpha = 1; try { SHOW[name].draw(samples === 1 ? t : t + ((i / samples) * shutter) / fps, img); } catch (e) { if (e !== wanted) throw e; await load(e.path); i--; continue; } o.globalAlpha = 1 / (i + 1); o.drawImage(pass, 0, 0); }
  o.globalAlpha = 0.5; o.globalCompositeOperation = "soft-light"; o.fillStyle = o.createPattern(tooth[0], "repeat"); o.fillRect(0, 0, w, H * k); o.globalCompositeOperation = "source-over"; o.globalAlpha = 1;
};
window.ready = true;
