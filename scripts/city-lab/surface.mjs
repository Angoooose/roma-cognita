// The ordinary draw handles stationary views, selection, changes of year and WebGL.
const params = new URLSearchParams(location.search)
const lab = (window.cityLab = {
  enabled: params.get('reuse') !== 'off',
  reused: 0,
  session: 0,
  pending: 0,
  joined: 0,
  joinedAllocations: 0,
  wheelUntil: 0,
  frame(map) {
    lab.blocked = false
    if (!lab.enabled || map.backend !== 'WebGPU' || !map.prewarmed) {
      map.tick()
      return
    }
    // Wheel events can reverse faster than the GPU drains the queue. Count
    // full draws as well as reused ones, particularly at the distance cutoff.
    const scrolling = performance.now() < lab.wheelUntil
    if (lab.pending >= (scrolling ? 2 : 4)) {
      lab.blocked = scrolling
      return
    }
    // A missing wheel event for a single refresh is common during a pinch.
    // Give the gesture time to continue before drawing a stationary frame.
    if (scrolling && lab.drawnWheel === lab.wheelUntil) return
    const before = map.lastTime
    map.tick()
    if (before === map.lastTime) return
    lab.drawnWheel = lab.wheelUntil
    lab.pending++
    map.renderer.backend.device.queue.onSubmittedWorkDone().finally(() => {
      lab.pending--
      // A blocked animation tick can use the newly available slot immediately.
      // Only one retry is armed, even when both completions arrive together.
      if (
        lab.blocked &&
        lab.enabled &&
        window.map === map &&
        map.renderer.domElement.isConnected &&
        performance.now() < lab.wheelUntil
      )
        lab.frame(map)
    })
  },
  opts: {
    focus: 3,
    join: true,
    iter: 2,
    k: 0.8,
    filter: -0.45,
    radius: 0.155,
    full: 0,
    reused: 0,
  },
})
function toggle(e) {
  if (
    e.code !== 'KeyR' ||
    !e.shiftKey ||
    e.ctrlKey ||
    e.metaKey ||
    e.repeat ||
    e.target.closest?.('input,textarea,[contenteditable]')
  )
    return
  lab.enabled = !lab.enabled
  if (window.map) window.map.dirty = true
  console.info(lab.enabled ? 'City surface preview' : 'Full scene rendering')
}
function wheel(event) {
  if (event.target === window.map?.renderer.domElement)
    lab.wheelUntil = performance.now() + 90
}
window.addEventListener('wheel', wheel, { passive: true, capture: true })
if (import.meta.hot)
  import.meta.hot.dispose(() => window.removeEventListener('wheel', wheel, true))
window.addEventListener('keydown', toggle)
if (import.meta.hot)
  import.meta.hot.dispose(() => window.removeEventListener('keydown', toggle))

function captureTarget(THREE, renderer, width, height) {
  const source = new THREE.RenderTarget(width, height, {
    type: renderer.getOutputBufferType(),
    samples: renderer.samples,
    depthTexture: new THREE.DepthTexture(width, height),
  })
  source.storeMultisampledColorBuffer = true
  source.storeMultisampledDepthBuffer = true
  return source
}

function releaseWhole(layer) {
  clearTimeout(layer.wholeTimer)
  if (!layer.whole) return
  layer.whole.gpu?.buf.destroy()
  layer.whole.source.dispose()
  layer.whole = null
  layer.last = null
}

export function release(layer) {
  releaseWhole(layer)
  clearTimeout(layer.releaseTimer)
  layer.releaseTimer = null
  for (const slot of layer.strips ?? []) {
    slot.gpu?.buf.destroy()
    slot.source.dispose()
  }
  layer.strips = null
  layer.layer?.dispose()
  layer.layer = null
  layer.last = null
  layer.primed = false
  layer.holdUntil = 0
  layer.finishMotion = false
}

export function motion(layer, THREE) {
  const m = window.map
  const wasMoving = layer.finishMotion
  layer.finishMotion = false
  if (
    !m ||
    m.miniature !== layer ||
    m.backend !== 'WebGPU' ||
    !m.model.ready ||
    !m.prewarmed
  )
    return false
  const v = m.view.state
  const vp = new THREE.Matrix4().multiplyMatrices(
    layer.camera.projectionMatrix,
    layer.camera.matrixWorldInverse,
  )
  const changed = layer.labView && !layer.labView.equals(vp)
  layer.labView = vp
  const invalid =
    layer.labYear !== m.year ||
    layer.labWidth !== layer.size.x ||
    layer.labHeight !== layer.size.y
  layer.labWidth = layer.size.x
  layer.labHeight = layer.size.y
  layer.labYear = m.year
  const eligible =
    lab.enabled &&
    m.model.group.visible &&
    layer.lit.value === 0 &&
    v.distance >= 2200 &&
    v.distance <= 19000 &&
    v.pitch <= 60
  // Full-size multisampled attachments are expensive. Bound this experiment
  // to laptop-sized drawing buffers. Leave headroom for the padded source.
  if (
    !lab.enabled ||
    layer.size.x * layer.size.y > 6000000 ||
    layer.size.x * 1.14 > m.renderer.backend.device.limits.maxTextureDimension2D
  ) {
    if (layer.strips) release(layer)
    return false
  }
  // Keep the allocation through brief excursions out of the city range.
  // The first reused draw after re-entry must refresh its contents.
  if (!eligible) {
    if (layer.strips && !layer.releaseTimer) {
      layer.releaseTimer = setTimeout(() => release(layer), 1000)
    }
    layer.primed = false
    layer.holdUntil = 0
    return false
  }
  clearTimeout(layer.releaseTimer)
  layer.releaseTimer = null
  // Prime each new size while the camera is stationary. Defer to the
  // ordinary renderer for this draw and the one that settles the view.
  if (invalid && layer.strips) release(layer)
  if (!layer.strips && !changed) {
    const initial = { ...lab.opts, force: true }
    reuse.call(layer, initial, THREE)
    layer.frameColour.value = layer.target.texture
    layer.primed = true
    return false
  }
  // A brief pause between scroll events can leave a perfectly usable
  // band cache. Always draw the resting frame in full. Discard the grace
  // period if the scene asks for another draw at the same pose.
  if (!changed) {
    // A gesture may resume within the cache grace period. Once that
    // expires a new gesture always starts with fresh sources.
    if (layer.whole) {
      clearTimeout(layer.wholeTimer)
      layer.wholeTimer = setTimeout(() => releaseWhole(layer), 3000)
    }
    layer.holdUntil = wasMoving ? performance.now() + 350 : 0
    return false
  }
  clearTimeout(layer.wholeTimer)
  const opt = lab.opts
  opt.force = !wasMoving && !layer.primed && !(performance.now() < layer.holdUntil)
  layer.primed = false
  opt.backlog = lab.pending
  if (opt.force) lab.session++
  reuse.call(layer, opt, THREE)
  layer.finishMotion = true
  lab.reused++
  return true
}
// The three bands have individual cameras, color and depth. Newer bands
// cover older ones at the overlapping edges. Only the center has a bias
// in its favor when two sources have aged by the same amount.
function reuse(opt, THREE) {
  const r = this.renderer,
    b = r.backend,
    d = b.device,
    c = this.camera

  const overlay = [window.map.labels.group, window.map.places.group]
  const w = this.size.x,
    h = this.size.y
  const n = opt.focus
  const H = Math.ceil(h / n) + 2 * Math.round(h * (opt.pad ?? 0.055)),
    W = w + 2 * Math.round(w * (opt.pad ?? 0.065))
  if (
    !this.strips ||
    this.strips[0].source.width !== W ||
    this.strips.length !== n ||
    this.strips[0].source.height !== H
  ) {
    releaseWhole(this)
    for (const a of this.strips ?? []) {
      a.gpu?.buf.destroy()
      a.source.dispose()
    }
    this.strips = Array.from({ length: n }, () => ({
      source: captureTarget(THREE, r, W, H),
    }))
    this.layer?.dispose()
    this.layer = new THREE.RenderTarget(w, h, {
      type: r.getOutputBufferType(),
      depthBuffer: false,
    })
    r.initRenderTarget(this.layer)
    this.last = null
  }
  const vp = new THREE.Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)
  const inv = vp.clone().invert()
  const reset = !this.last || !!opt.force
  this.last = vp.clone()
  // Test the projected corners of each band at two heights. The source
  // must cover the band itself, including the filter footprint.
  const redraw = new Set()
  const planes = [-20, 160].map((z) =>
    new THREE.Vector4(0, 0, 1, -z).applyMatrix4(inv.clone().transpose()),
  )
  const priority = this.strips.map((slot, index) => {
    const nominal = Math.round(((index + 0.5) * h) / n - H * 0.5)
    let top = nominal
    const offset = (W - w) / 2
    // Three rotates PCF taps with interleaved gradient noise in screen space.
    // Pick nearby integer offsets with nearly the same sampling phase.
    if (slot.pad === undefined) {
      slot.pad = offset
      slot.y = nominal
      let best = Infinity
      for (let x = offset - 12; x <= offset + 12; x++)
        for (let y = nominal - 14; y <= nominal + 14; y++) {
          const phi = 0.06711056 * x - 0.00583715 * y
          const dist = Math.abs(phi - Math.round(phi))
          const error =
            Math.abs(52.9829189 * dist - Math.round(52.9829189 * dist)) + dist * 0.014
          if (error < best) {
            best = error
            slot.pad = x
            slot.y = y
          }
        }
    }
    top = slot.y
    slot.top = top
    slot.age = (slot.age ?? 0) + 1
    if (reset) {
      redraw.add(index)
      return 0
    }
    let risk = 0
    const capture = slot.shared ? this.whole : slot
    const transform = capture.key.clone().multiply(inv)
    for (const x of [-1, 1])
      for (const y of [1 - (index * 2) / n, 1 - ((index + 1) * 2) / n]) {
        for (const plane of planes) {
          const v = new THREE.Vector4(
            x,
            y,
            -(x * plane.x + y * plane.y + plane.w) / plane.z,
            1,
          ).applyMatrix4(transform)
          const u0 = ((1 + v.x / v.w) * W) / 2
          // Keep the coverage test in the nominal band's coordinates,
          // including when several bands reference one larger image.
          const v0 = ((1 - v.y / v.w) * capture.source.height) / 2 + capture.top - top
          const horizontal = Math.min(u0, W - u0) / ((W - w) / 2)
          const vertical = Math.min(v0, H - v0) / ((H - h / n) / 2)
          const danger = Math.max(1 - horizontal, 1 - vertical)
          if (Math.min(u0, W - u0, v0, H - v0) < 4) redraw.add(index)
          risk = Math.max(risk, danger)
        }
      }
    return risk + slot.age * 0.145 + (Math.abs(index + 0.5 - n * 0.5) < 0.6 ? 0.19 : 0)
  })
  if (reset) {
    opt.full++
    this.phase = 0
  } else {
    opt.reused++
    this.phase++
    if (
      !redraw.size &&
      ((this.phase % (opt.period ?? 2) === 0 && (!opt.defer || opt.backlog < opt.defer)) ||
        Math.max(...priority) > (opt.risk ?? 1.45))
    )
      redraw.add(priority.indexOf(Math.max(...priority)))
  }
  opt.repairs ??= new Array(n + 1).fill(0)
  opt.repairs[redraw.size]++
  for (const i of redraw) this.strips[i].age = 0
  const order = this.strips
    .map((_, i) => i)
    .sort((i, j) => this.strips[j].age - this.strips[i].age)
  // A fast zoom out can uncover every band. Draw their union
  // once at the same pixel scale. Each later repair switches just its
  // band back to a private target. The shared capture stays immutable.
  const unionHeight = this.strips[n - 1].top + H - this.strips[0].top
  const join =
    opt.join &&
    redraw.size === n &&
    n === 3 &&
    performance.now() < lab.wheelUntil &&
    unionHeight <= d.limits.maxTextureDimension2D
  if (join) lab.joined++
  if (join && !this.whole) {
    const source = captureTarget(THREE, r, W, unionHeight)
    lab.joinedAllocations++
    const { pad, top } = this.strips[0]
    this.whole = { source, pad, top }
  }
  const draws = []
  for (const index of order) {
    const band = this.strips[index]
    if (redraw.has(index)) band.shared = join
    if (join && index !== 0) continue
    const slot = band.shared ? this.whole : band
    const top = slot.top
    if (redraw.has(index)) {
      const height = slot.source.height
      const original = c.projectionMatrix.clone()
      c.projectionMatrix.elements[0] *= w / W
      c.projectionMatrix.elements[5] *= h / height
      c.projectionMatrix.elements[8] = (W - w - 2 * slot.pad) / W
      c.projectionMatrix.elements[9] = (h - 2 * top - height) / height
      c.projectionMatrixInverse.copy(c.projectionMatrix).invert()
      slot.key = new THREE.Matrix4().multiplyMatrices(
        c.projectionMatrix,
        c.matrixWorldInverse,
      )
      r.setRenderTarget(slot.source)
      const visible = overlay.map((g) => g.visible)
      overlay.forEach((g) => (g.visible = false))
      try {
        r.render(this.scene, c)
      } finally {
        overlay.forEach((g, i) => (g.visible = visible[i]))
      }
      r.setRenderTarget(null)
      c.projectionMatrix.copy(original)
      c.projectionMatrixInverse.copy(original).invert()
    }
    // Read the native attachments of this renderer. The normal Vite
    // entry point has no dependency on this backend-specific layout.
    if (!slot.gpu) {
      const src = b.get(slot.source.texture).texture
      const dep = b.get(slot.source.depthTexture).texture
      const out = b.get(this.layer.texture).texture

      const mod = d.createShaderModule({
        code: `
struct Params{m:mat4x4f, plane:vec4f, config:vec4f, kernel:vec4f}
@group(0) @binding(0) var<uniform> p:Params;
@group(0) @binding(1) var col:texture_2d<f32>;
@group(0) @binding(2) var smp:sampler;
@group(0) @binding(3) var dep:texture_depth_multisampled_2d;
@group(0) @binding(4) var samples:texture_multisampled_2d<f32>;
// Recover coverage from the four individual MSAA sample locations.
fn resolve(pos:vec2f)->vec4f{
 let points=array<vec2f,4>(vec2f(.375,.125),vec2f(.875,.375),vec2f(.125,.625),vec2f(.625,.875));
 var result=vec4f(0.);
 let extent=vec2i(textureDimensions(samples))-1;
 for(var i=0;i<4;i++){
   let coord=pos-points[i];
   let corner=vec2i(floor(coord));
   if(p.kernel.y<=0.){
     result+=textureLoad(samples,clamp(vec2i(floor(coord+.5)),vec2i(0),extent),i);
   }else{
     let delta=fract(coord);
     let w=smoothstep(vec2f(.5-p.kernel.y),vec2f(.5+p.kernel.y),delta);
     let a=textureLoad(samples,clamp(corner,vec2i(0),extent),i);
     let b=textureLoad(samples,clamp(corner+vec2i(1,0),vec2i(0),extent),i);
     let c=textureLoad(samples,clamp(corner+vec2i(0,1),vec2i(0),extent),i);
     let d=textureLoad(samples,clamp(corner+1,vec2i(0),extent),i);
     result+=mix(mix(a,b,w.x),mix(c,d,w.x),w.y);
   }
 }
 return result*.25;
}
@vertex fn vert(@builtin(vertex_index)i:u32)->@builtin(position) vec4f{
return vec4f(f32((i<<1)&2)*2.-1.,f32(i&2)*2.-1.,0.,1.);
}
fn uv(a:vec4f)->vec2f {return a.xy/a.w*vec2f(.5,-.5)+.5;}
@fragment fn frag(@builtin(position) at:vec4f)->@location(0) vec4f{
if(p.config.z>0.5){
 return textureLoad(col,vec2i(at.xy)+vec2i(i32(p.config.w),i32(round(p.config.x))),0);
}
let n=vec4f(at.xy*vec2f(2./${w}.,-2./${h}.)+vec2f(-1.,1.),0.,1.);
let o=p.m*n;
let z=p.m[2];
var u=uv(o-z*(dot(p.plane,n)/p.plane.z));
// A ground-plane estimate gives the first lookup. Refine it using captured depth.
for(var i=0;i<i32(p.config.x);i++){
 let coord=u*vec2f(textureDimensions(dep));
 let cell=clamp(vec2i(coord),vec2i(0),vec2i(textureDimensions(dep))-1);
 let t=textureLoad(dep,cell,0);
 u=uv(o+z*((t*o.w-o.z)/(z.z-t*z.w)));
}
if(any(u<vec2f(0.))||any(u>vec2f(1.))){discard;}
let size=vec2f(textureDimensions(col));
if (p.kernel.x==1.) {return resolve(u*size);}
// Restore detail with the difference between cubic and linear filtering.
let xy=u*size-.5;
let a=floor(xy);
let f=xy-a;
let t=1.-f;
let k=p.config.y;
let w0=-k*f*t*t;
let w3=-k*t*f*f;
let w1=1.+(k-3.)*f*f+(2.-k)*f*f*f;
let w2=1.-w0-w1-w3;
let mid=w1+w2;
let q=(a+.5+w2/mid)/size;
let lo=(a-.5)/size;
let hi=(a+2.5)/size;
var val=textureSampleLevel(col,smp,q,0.)*mid.x*mid.y;
val+=(textureSampleLevel(col,smp,vec2f(lo.x,q.y),0.)*w0.x+textureSampleLevel(col,smp,vec2f(hi.x,q.y),0.)*w3.x)*mid.y;
val+=(textureSampleLevel(col,smp,vec2f(q.x,lo.y),0.)*w0.y+textureSampleLevel(col,smp,vec2f(q.x,hi.y),0.)*w3.y)*mid.x;
val/=1.-(w0.x+w3.x)*(w0.y+w3.y);
if(p.kernel.x<0.) {
 let native=resolve(u*size);
 let regular=textureSampleLevel(col,smp,u,0.);
 let hiPass=val-regular;
 let amount=-p.kernel.x;
 return max(native+hiPass*amount,vec4f(0.));
}
if(p.kernel.x>0.){return mix(max(val,vec4f(0.)),resolve(u*size),p.kernel.x);}
return max(val,vec4f(0.));

}`,
      })
      const pipe = d.createRenderPipeline({
        layout: 'auto',
        vertex: { module: mod, entryPoint: 'vert' },
        fragment: {
          module: mod,
          entryPoint: 'frag',
          targets: [{ format: out.format }],
        },
      })
      const buf = d.createBuffer({
        size: 112,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
      })
      const group = d.createBindGroup({
        layout: pipe.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: { buffer: buf } },
          { binding: 1, resource: src.createView() },
          {
            binding: 4,
            resource: b.get(slot.source.texture).msaaTexture.createView(),
          },
          {
            binding: 2,
            resource: d.createSampler({
              minFilter: 'linear',
              magFilter: 'linear',
            }),
          },
          { binding: 3, resource: dep.createView() },
        ],
      })
      slot.gpu = { pipe, buf, group, out }
    }
    const { pipe, buf, group, out } = slot.gpu
    const plane = new THREE.Vector4(0, 0, 1, -45).applyMatrix4(inv.clone().transpose())
    const direct = redraw.has(index)
    d.queue.writeBuffer(
      buf,
      0,
      new Float32Array([
        ...slot.key.clone().multiply(inv).elements,
        ...plane.toArray(),
        direct ? -top : opt.iter,
        opt.k ?? 0.75,
        direct ? 1 : 0,
        slot.pad,
        opt.filter,
        opt.radius,
        0,
        0,
      ]),
    )
    draws.push({ pipe, group, top: band.top, index })
  }
  const out = b.get(this.layer.texture).texture
  const enc = d.createCommandEncoder()
  const pass = enc.beginRenderPass({
    colorAttachments: [
      {
        view: out.createView(),
        loadOp: 'clear',
        clearValue: [1, 0, 1, 1],
        storeOp: 'store',
      },
    ],
  })
  // Skip overlap hidden by a subsequent draw, but only within the part
  // whose projected coverage was checked at both heights.
  for (const [j, { pipe, group, top, index }] of draws.entries()) {
    let lo = Math.max(0, top),
      hi = Math.min(h, top + H)
    for (let k = j + 1; k < draws.length; k++) {
      const next = draws[k]
      if (next.index === index - 1)
        lo = Math.max(lo, Math.min(next.top + H, Math.floor((h * index) / n)))
      if (next.index === index + 1)
        hi = Math.min(hi, Math.max(next.top, Math.ceil((h * (index + 1)) / n)))
    }
    if (join) pass.setScissorRect(0, 0, w, h)
    else pass.setScissorRect(0, lo, w, hi - lo)
    pass.setPipeline(pipe)
    pass.setBindGroup(0, group)
    pass.draw(3)
  }
  pass.end()
  d.queue.submit([enc.finish()])
  const children = this.scene.children,
    clear = r.autoClear
  this.scene.children = overlay
  r.autoClear = false
  r.setRenderTarget(this.layer)
  try {
    r.render(this.scene, c)
  } finally {
    this.scene.children = children
    r.autoClear = clear
    r.setRenderTarget(null)
  }
  // Sample the composite directly in the ordinary miniature pass.
  this.frameColour.value = this.layer.texture
}
