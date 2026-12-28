// Standalone dev server for the band redraw experiments. Run from the repository root.
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createRequire } from 'node:module'
const root = process.cwd()
const resolve = createRequire(path.join(root, 'package.json')).resolve
const { createServer } = await import(pathToFileURL(resolve('vite')).href)
const surface = fileURLToPath(new URL('./surface.mjs', import.meta.url))
function replaceOnce(src, part, insert) {
  const halves = src.split(part)
  if (halves.length !== 2) throw Error('Unexpected renderer source around ' + part)
  return halves.join(insert)
}
// These hooks apply only in this local server. Fail if the expected render path is absent.
const server = await createServer({
  root: path.join(root, 'apps/explorer'),
  configFile: path.join(root, 'apps/explorer/vite.config.ts'),
  server: { host: '127.0.0.1', port: 5326 },
  plugins: [
    {
      name: 'experimental-surface-renderer',
      enforce: 'pre',
      transform(src, id) {
        if (id.endsWith('/engine/src/RomeMap.ts')) {
          src = replaceOnce(
            src,
            'map.renderer.setAnimationLoop(() => map.tick())',
            `map.renderer.setAnimationLoop(()=>{
        const lab=window.cityLab
        if(!lab||!lab.enabled||lab.pending<4){
          const before=lab?.reused
          map.tick()
          if(lab && before!==lab.reused){
            lab.pending++
            map.renderer.backend.device.queue.onSubmittedWorkDone().finally(()=>lab.pending--)
          }
        }
     })`,
          )
          return replaceOnce(
            src,
            '    if (!this.dirty) {',
            '    if(this.miniature.finishMotion)this.dirty=true\n    if (!this.dirty) {',
          )
        }
        if (!id.endsWith('/engine/src/rome/miniature.ts')) return
        const moduleImport =
          'import { motion, release } from ' + JSON.stringify('/@fs/' + surface) + '\n'
        src = replaceOnce(
          src,
          'const colour = texture(this.target.texture)',
          'const colour = this.frameColour = texture(this.target.texture)',
        )
        src = replaceOnce(
          src,
          '    const before = renderer.getRenderTarget()\n    renderer.setRenderTarget(this.target)\n    renderer.render(this.scene, this.camera)\n    renderer.setRenderTarget(before)',
          `    this.frameColour.value=this.target.texture
    if(!motion(this,THREE)){
      const before=renderer.getRenderTarget()
      renderer.setRenderTarget(this.target)
      renderer.render(this.scene,this.camera)
      renderer.setRenderTarget(before)
    }`,
        )
        return (
          moduleImport +
          replaceOnce(
            src,
            '    this.target.dispose()',
            '    release(this)\n    this.target.dispose()',
          )
        )
      },
    },
  ],
})
await server.listen()
console.log(
  server.resolvedUrls.local[0] + '?at=12.4870,41.8930&km=5&pitch=45&heading=20&year=14CE',
)
export { server }
