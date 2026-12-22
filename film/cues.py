"""Turns script.json and the recorded voices into cues.json: when every line, sentence and word is heard."""
import json, os, re
here = os.path.dirname(os.path.abspath(__file__)); media = here + "/../.local/film/media/"
script = json.load(open(here + "/script.json")); cues, last = {}, 0
for l in script["lines"]:
    a = json.load(open(f"{media}voice/{l['id']}.json"))["alignment"]; chars = "".join(a["characters"]); i = chars.index(l["text"][:6]); t0 = l["at"]
    s = [round(t0 + x, 3) for x in a["character_start_times_seconds"][i:]]; e = [round(t0 + x, 3) for x in a["character_end_times_seconds"][i:]]
    parts = [(m.start(), m.group().strip()) for m in re.finditer(r"[^.?!]+[.?!]\s*", l["text"])]
    cues[l["id"]] = dict(who=l["who"], text=l["text"], shown=l.get("shown", False), a=s[0], b=e[len(l["text"]) - 1], start=s[: len(l["text"])], parts=[dict(text=p, a=s[k], b=e[k + len(p) - 1]) for k, p in parts])
    c = cues[l["id"]]; print(f"{l['id']:9} {c['a']:7.2f} – {c['b']:7.2f}  gap {c['a'] - last:5.2f}"); last = c["b"]
rolls = {d: json.load(open(f"{media}rolls/{d}/roll.json")) for d in sorted(os.listdir(media + "rolls")) if os.path.exists(f"{media}rolls/{d}/roll.json")}
json.dump(dict(length=script["length"], cues=cues, rolls=rolls), open(media + "cues.json", "w"))
