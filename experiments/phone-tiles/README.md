# Can a phone draw the city?

A test of holding only the part of Rome in view: 1.8 km round the Forum, baked into
150 m tiles at three levels of detail, drawn with the engine's own city material on a page
of its own. The engine is not changed by it.

From the repository's root, with the model of Rome built (`build/rome`):

    node --import tsx experiments/phone-tiles/bake.mts
    npx vite build -c experiments/phone-tiles/vite.config.ts
    node experiments/phone-tiles/serve.mjs

Open the address it prints on a phone on the same network, and accept the warning about
the certificate, which is the server's own. What the phone measures is written to
`build/results.jsonl` here.

Options go in the address: `?budget=300` (MB of tiles held), `dpr=2` (pixels drawn per CSS
pixel, at the most), `shadow=2048` (the shadow map's side, 0 for
none), `cell=1` (how many pixels a
simplified detail may cover), `webgl`, and `auto` (runs the test by itself) or `auto=both`
(then looks for the memory limit too, up to `most=3000` MB).

`plain` (one colour for the city's paint) and `rough` (no smoothing of edges) help to tell
what is slow, and `tries=dpr=1;dpr=1,webgl` tries one list of settings after another.

Left out: trees, the streets' and capitals' fine detail, the terrain's own paving and
water, labels, other years, and pointing at buildings.
