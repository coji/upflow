import * as CollapsiblePrimitive from '@ui-sdk/react/collapsible'
import type * as React from 'react'

function Collapsible(
  props: React.ComponentProps<typeof CollapsiblePrimitive.Collapsible>,
) {
  return <CollapsiblePrimitive.Collapsible {...props} />
}

function CollapsibleTrigger(
  props: React.ComponentProps<typeof CollapsiblePrimitive.CollapsibleTrigger>,
) {
  return <CollapsiblePrimitive.CollapsibleTrigger {...props} />
}

function CollapsibleContent(
  props: React.ComponentProps<typeof CollapsiblePrimitive.CollapsiblePanel>,
) {
  return <CollapsiblePrimitive.CollapsiblePanel {...props} />
}

export { Collapsible, CollapsibleContent, CollapsibleTrigger }
