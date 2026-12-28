# City rendering lab

From this worktree with the usual built map assets and dependencies, run `node scripts/city-lab/preview.mjs`. Open the printed address in Chrome with WebGPU. **Shift+R** switches between the experiment and ordinary full rendering. The console reports the selected path. Add `&reuse=off` to start with full rendering.

The preview targets a laptop viewport of up to six million physical pixels, camera distances of 2.2–19 km and pitches up to 60°. It uses the ordinary viewer outside this range, for WebGL, for highlighted buildings, and on the first stationary draw after motion. It is a local research tool. Neither the normal development server nor the production build loads these hooks.

## How the experiment works

Three padded horizontal bands retain their color and depth at four samples per pixel. A score based on age and remaining coverage selects the next band to redraw. Fresh bands use resolved color directly. Other bands map a ray from the moving camera into the stored camera, refine it with two depth lookups, then reconstruct color from individual samples. A fraction of the difference between cubic and linear filtering helps preserve roof edges. The label and place layers draw at the current camera position.

Camera cuts and the start of motion can be expensive. Reprojection cannot recover surfaces hidden from the stored camera. Watch for softness, shimmer, changes at band edges and highlighted magenta gaps. The implementation relies on Three.js WebGPU internals, four-sample locations and the renderer structure of this checkout. The retained attachments can consume hundreds of MiB. Use a new tab or reload to reset the experiment.

## Comparing both paths

Run `node scripts/city-lab/bench.mjs /tmp/rome-lab` to exercise the local preview in headless Chrome. The optional directory receives screenshots of both paths at rest. Two rounds reverse the order of the paths. Each run includes a short zoom, a turn, a zoom out and a zoom in at 14 CE. Use the same machine, power source, viewport and city assets for comparisons.

The benchmark prints one JSON line per run. Frame rate counts draws during the input window. The 95th-percentile wait runs from the latest camera update to the WebGPU completion callback. The gap statistics measure intervals between those callbacks. The settle time includes the last input, the full stationary draw and waiting for the GPU. All durations are in milliseconds. These measurements include browser scheduling and do not establish physical display timing.
