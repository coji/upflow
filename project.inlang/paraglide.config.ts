import { defineConfig } from '@inlang/paraglide-js'

export default defineConfig({
  outdir: './app/paraglide',
  strategy: ['baseLocale'],
  // 実ファイルに書き出す。Vite プラグインの build 既定の virtual-modules だと
  // app/paraglide/messages.js が Vite 専用の import になり、esbuild で
  // 束ねる job-scheduler / worker や tsx で動かす batch・seed が読めない
  outputStructure: 'locale-modules',
  emitTsDeclarations: false,
})
