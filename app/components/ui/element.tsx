import { renderElement, type RenderProp } from '@ui-sdk/react/primitive'

function Element({
  tag,
  render,
  ...props
}: { tag: string; render?: RenderProp } & Record<string, unknown>) {
  return renderElement(tag, props, render)
}

export { Element }
