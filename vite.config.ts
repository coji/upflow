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
      // Options must match the `i18n:compile` script in package.json
      paraglideVitePlugin({
        project: './project.inlang',
        outdir: './app/paraglide',
        strategy: ['baseLocale'],
        // build でも実ファイルに書き出す。既定の virtual-modules だと
        // app/paraglide/messages.js が Vite 専用の import になり、esbuild で
        // 束ねる job-scheduler / worker や tsx で動かす batch・seed が読めない
        outputStructure: 'locale-modules',
      }),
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
