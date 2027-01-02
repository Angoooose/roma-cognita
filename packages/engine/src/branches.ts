import { ContextNode, type Node, type NodeBuilder } from 'three/webgpu'

/**
 * Keeps three from setting up the body of every `If` twice.
 *
 * A branch's body is kept to a cache of its own (`ConditionalNode`), inside a context.
 * three's context hands what it has just set up back to be set up again outside that
 * cache, where it counts as new: a second copy, which nothing reads. Each `If` within
 * another doubles it, so the ground over Rome, six deep in places, came to 750,000 nodes
 * and over two seconds of the page for a shader of 10,000. Setting up the body is all
 * there is to do; its code is made from the body itself.
 */
const context = ContextNode.prototype as unknown as {
  setup(this: Inside, builder: Building): Node | null
}

interface Inside {
  node: Node
  value: object
}
type Building = NodeBuilder & {
  addContext(value: object): object
  setContext(value: object): void
}

context.setup = function (builder) {
  const outside = builder.addContext(this.value)
  ;(this.node as unknown as { build(b: NodeBuilder): unknown }).build(builder)
  builder.setContext(outside)
  return null
}
