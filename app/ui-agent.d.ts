import type { createAgent } from '@ui-sdk/react/agent'

declare global {
  interface Window {
    __uiAgent?: ReturnType<typeof createAgent>
  }
  interface ImportMetaEnv {
    readonly VITE_EXPOSE_UI_AGENT?: string
  }
}
