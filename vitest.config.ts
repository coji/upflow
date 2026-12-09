import { configDefaults, defineConfig, mergeConfig } from 'vitest/config'
import viteConfigFn from './vite.config.ts'

export default defineConfig(async (configEnv) =>
  mergeConfig(
    await viteConfigFn(configEnv),
    defineConfig({
      server: {
        watch: null,
      },
      test: {
        setupFiles: ['./tests/setup.ts'],
        watch: false,
        projects: [
          {
            extends: true,
            test: {
              name: 'unit',
              setupFiles: ['./tests/setup.ts'],
              exclude: [
                ...configDefaults.exclude,
                'opensrc/**',
                '.react-router/**',
                'tests/structural/**',
              ],
            },
          },
          {
            extends: true,
            test: {
              name: 'structural',
              setupFiles: ['./tests/setup.ts'],
              include: ['tests/structural/**/*.test.ts'],
              fileParallelism: false,
            },
          },
        ],
      },
    }),
  ),
)
