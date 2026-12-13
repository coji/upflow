import { renderElement, type RenderProp } from '@ui-sdk/react/primitive'

/** A plain element that a `render` prop can swap, like a link in place of a button. */
function Element({
  tag,
  render,
  ...props
}: { tag: string; render?: RenderProp } & Record<string, unknown>) {
  return renderElement(tag, props, render)
}

export { Element }
