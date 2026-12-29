# City rendering lab

From this worktree with the usual built map assets and dependencies, run `node scripts/city-lab/preview.mjs`. Open the printed address in Chrome with WebGPU. **Shift+R** switches between the experiment and ordinary full rendering. The console reports the selected path. Add `&reuse=off` to start with full rendering.

The preview targets a laptop viewport of up to six million physical pixels, camera distances of 2.2–19 km and pitches up to 60°. It uses the ordinary viewer outside this range, for WebGL, for highlighted buildings, and on the first stationary draw after motion. It is a local research tool. Neither the normal development server nor the production build loads these hooks.

## How the experiment works

Three padded horizontal bands retain their color and depth at four samples per pixel. A score based on age and remaining coverage selects the next band to redraw. Fresh bands use resolved color directly. Other bands map a ray from the moving camera into the stored camera, refine it with two depth lookups, then reconstruct color from individual samples. A fraction of the difference between cubic and linear filtering helps preserve roof edges. The label and place layers draw at the current camera position.

During wheel input the preview allows two frames in flight. If an animation tick hits that limit, the next GPU completion can draw the latest pose. Additional blocked ticks collapse into the same request. Each band skips pixels covered by a later neighbor inside its checked region. The full resting draw follows a 90 ms pause in wheel input.

Camera cuts and the start of motion can be expensive. Reprojection cannot recover surfaces hidden from the stored camera. Watch for softness, shimmer, changes at band edges and highlighted magenta gaps. The implementation relies on Three.js WebGPU internals, four-sample locations and the renderer structure of this checkout. The retained attachments can consume hundreds of MiB. Use a new tab or reload to reset the experiment.

## Comparing both paths

Run `node scripts/city-lab/bench.mjs /tmp/rome-lab` to exercise the local preview in headless Chrome. The optional directory receives screenshots of both paths at rest. Two rounds reverse the order of the paths. Each run includes a short zoom, a turn, a zoom out and a zoom in at 14 CE. Use the same machine, power source, viewport and city assets for comparisons.

The benchmark prints one JSON line per run. Frame rate counts draws during the input window. The 95th-percentile wait runs from the latest camera update to the WebGPU completion callback. The gap statistics measure intervals between those callbacks. The settle time includes the last input, the full stationary draw and waiting for the GPU. All durations are in milliseconds. These measurements include browser scheduling and do not establish physical display timing.

## Wheel response

With the preview running, use `node scripts/city-lab/wheel.mjs 5326` to exercise the canvas wheel listener with synthetic off-center pinch deltas. Use the port printed by the preview. Append `reverse` for the opposite order. The cases cover quick reversals, spaced bursts, crossing the 2.2 km cutoff and gentle changes. Sparse inputs deliberately limit the number of distinct camera poses.

The moving frame rate counts distinct zoom positions. Lag is the 95th percentile from the latest wheel event to the WebGPU completion callback for its draw. Gap and worst describe intervals between completion callbacks. Settle includes the 90 ms quiet window and the full draw at rest. All times are in milliseconds. Synthetic events omit the trackpad and OS input path.

Use `node scripts/city-lab/wheel.mjs 5326 --fast` for two pairs of rapid reversals in opposite orders. On Apple Silicon, `backgroundGpuPct` samples system-wide GPU utilization four times on each side of a trial while the camera is stationary. Compare runs with similar background load. These samples cannot attribute work to a specific app or detect a competing render entirely inside the gesture.

Check `worstInputGap` alongside `worst`. A long gap in synthetic input means the page also struggled to dispatch wheel events on schedule. In that case the test omits part of the intended movement, and lag from the latest dispatched event can understate the stall.

For consecutive distinct zoom positions, `drawGap` measures the 95th percentile between draw starts. `gap` measures the same percentile between WebGPU completion callbacks and `over50ms` counts gaps above 50 ms.

On Macs that report Metal queue times, `gpuTime` brackets the gesture and its half-second settling window with two samples. Chrome identifies its GPU process via the DevTools protocol. `chromeMs` and `otherMs` sum reported GPU time for that process and the remaining clients. `topOther` lists up to three other process IDs with their milliseconds. Compare trials of similar duration and competing load. WindowServer includes presentation work for the benchmark itself. These counters can overlap, so their sum is unsuitable as a utilization percentage. Treat trials with client turnover (`churn`) cautiously. A client that starts and stops between samples can go unobserved. A null result means attribution was unavailable.

## Shared redraw on wheel input

When a zoom exposes all three bands at once, the preview draws the full padded region in one pass. Each band references the same color and depth until its own next redraw. The camera scale, sampling, coverage checks and refresh cadence stay the same. The shared render target adds about 331 MiB of attachments at 2880 × 1720 and expires after three seconds at rest.

Run `node scripts/city-lab/wheel.mjs 5326 --join` to compare a shared capture with three separate ones in both orders. Both paths reuse surfaces. The `joined` counter records combined draws and `allocations` counts new shared targets within the sample. For manual comparison, set `cityLab.opts.join = false` in the preview console and let the camera settle before zooming.
