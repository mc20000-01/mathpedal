# mathPedal

Single-page math synth + expression pedalboard. Audio runs in an AudioWorklet; instrument and effects are editable math expressions.

## Controls
- `a w s e d f t g y h u j k o l p ; '` play notes, `z` / `x` octave, `space` sustain
- Click a pedal **bind** button, then press a key (toggle or hold mode). `Esc` cancels bind / leaves fields.
- Add/remove/reorder effects; each pedal has its own expression, knobs (`a b c d`), and key binding.
- Patch (instrument, knobs, pedals, order, bindings, master, octave) autosaves to localStorage; export/import as JSON.

## Expression vars
- `wave(p, t, f, a,b,c,d)`, `freq(f, t, a,b,c,d)`, `amp(t, r, a,b,c,d)`
- FX: `x, t, y1, x1, dx(n), dy(n), a,b,c,d`
- fns: `sin cos tan asin acos atan atan2 sinh cosh tanh abs pow sqrt exp log floor ceil round min max sign hypot fract clamp mix saw sqr tri rnd crush hz`
- consts: `PI TAU E sr`

## Run locally
```sh
python -m http.server
# open http://localhost:8000
```
(AudioWorklet needs a secure context: localhost or https.)
