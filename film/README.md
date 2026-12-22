# The film

`public/demo/permit-demo.mp4` is made here. The cartoon is drawn in code
(`src/`). Every app screen is a real screenshot sequence of the live site, taken
by an ordinary guest. Speeded waits say so on screen.

Needs ffmpeg, Python with numpy, `npm install` at the root and in this folder.
Footage, voices and the mix are kept in `.local/film/media`, outside Git.

```bash
node record.mjs landing  # then hero, dark, jam, race, lost, blank: films the live site
node voices.mjs eleven_v4    # reads script.json aloud; needs ELEVENLABS_API_KEY
python3 cues.py         # when every word is heard; the pictures follow this
python3 sound.py        # original score and effects, and the mix
node shoot.mjs ../.local/film/frames x --range film:0:152 --ext jpg
```

Then join the frames (30 per second) with `mix.wav` using ffmpeg.

Voices: [elevenlabs.io](https://elevenlabs.io). Music and effects: synthesised in
`sound.py`, no samples.
