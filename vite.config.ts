import { paraglideVitePlugin } from '@inlang/paraglide-js'
import { reactRouter } from '@react-router/dev/vite'
import { sentryReactRouter } from '@sentry/react-router/vite'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import devtoolsJson from 'vite-plugin-devtools-json'

export default defineConfig(async (configEnv) => {
  const { mode } = configEnv
  const isTest = mode === 'test'
  const publishRelease = !isTest && process.env.SENTRY_PUBLISH_RELEASE === '1'

  return {
    build: {
      sourcemap: 'hidden' as const,
    },

    resolve: {
      tsconfigPaths: true,
    },

    plugins: [
      tailwindcss(),
      !isTest && reactRouter(),
      paraglideVitePlugin({ project: './project.inlang' }),
      !isTest && mode !== 'production' && devtoolsJson(),
      ...(publishRelease
        ? await sentryReactRouter(
            {
              org: 'techtalkjp',
              project: 'upflow',
              authToken: process.env.SENTRY_AUTH_TOKEN,
            },
            configEnv,
          )
        : []),
    ],

    server: {
      allowedHosts: ['.ngrok-free.app'],
    },

    optimizeDeps: {
      exclude: ['@sentry/react-router'],
    },
  }
})
