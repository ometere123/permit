// Reads script.json aloud with ElevenLabs. Finished lines are kept, so nothing is paid for twice.
// Needs ELEVENLABS_API_KEY in the environment; the key is never printed or saved.
//   node voices.mjs [model] [id,id…]
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
const model = process.argv[2] ?? "eleven_v3", only = process.argv[3]?.split(","), dir = new URL("../.local/film/media/voice/", import.meta.url); mkdirSync(dir, { recursive: true });
const { voices, lines } = JSON.parse(readFileSync(new URL("script.json", import.meta.url))), todo = lines.filter((l) => !only || only.includes(l.id)); let spent = 0;
await Promise.all([0, 1].map(async () => { for (let l; (l = todo.shift()); ) {
  const v = voices[l.who], text = `${/v3|v4/.test(model) ? l.tag + " " : ""}${l.text}`, mark = createHash("sha1").update(`${model}|${JSON.stringify(v)}|${text}|${l.take ?? 0}`).digest("hex").slice(0, 10), done = new URL(`${l.id}.json`, dir);
  if (existsSync(done) && JSON.parse(readFileSync(done)).mark === mark) continue;
  const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${v.id}/with-timestamps?output_format=mp3_44100_128`, { method: "POST", headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY, "content-type": "application/json" }, body: JSON.stringify({ text, model_id: model, seed: 7 + (l.take ?? 0), voice_settings: { stability: v.stability, similarity_boost: 0.8 } }) });
  if (!r.ok) { console.log(l.id, r.status, (await r.text()).slice(0, 120)); if (r.status === 429) { todo.push(l); await new Promise((s) => setTimeout(s, 1500)); } continue; } const j = await r.json(); spent += text.length;
  writeFileSync(new URL(`${l.id}.mp3`, dir), Buffer.from(j.audio_base64, "base64")); writeFileSync(done, JSON.stringify({ mark, model, alignment: j.alignment })); console.log(l.id, j.alignment?.character_end_times_seconds.at(-1));
} })); console.log("characters sent:", spent);
