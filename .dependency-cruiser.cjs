// dependency-cruiser config — mechanizes (a) machine-checkable rules from
// docs/rdd/issue-336-rule-inventory.md that are best expressed as import
// constraints. Add new forbidden / allowed rules here as more inventory items
// get mechanized.

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'no-server-from-client-module',
      severity: 'error',
      comment:
        '`.server.ts` modules must not be imported from client-loaded code. ' +
        'Client modules live under app/components, app/hooks, app/types, ' +
        'or are non-server files in app/libs / app/services. Routes, ' +
        'middleware, and other `.server.ts` files are free to import them. ' +
        'The worker entrypoint analyze-worker.ts runs only in a Node worker ' +
        'thread, never in the client bundle. ' +
        'Inventory: Medium #6.',
      from: {
        path: '^app/(components|hooks|types|libs|services)/',
        pathNot:
          '\\.server\\.tsx?$|\\.test\\.tsx?$|\\.spec\\.tsx?$|^app/services/jobs/analyze-worker\\.ts$',
      },
      to: {
        path: '\\.server\\.tsx?$',
        // Type-only imports are erased at compile time and never reach the
        // client bundle, so they're safe. Cover both forms:
        //   - `import type { X } from 'mod'`            -> `type-only`
        //   - `const x: import('mod').T` (annotation)   -> `type-import`
        dependencyTypesNot: ['type-only', 'type-import'],
      },
    },
    {
      name: 'no-direct-octokit-construction',
      severity: 'error',
      comment:
        'Only the Octokit gatekeeper module may import `Octokit` as a value ' +
        'from the `octokit` package. Every other call site must go through ' +
        '`resolveOctokitForRepository` / `resolveOctokitForInstallation` / ' +
        '`createOctokit` from `app/services/github-octokit.server.ts`. ' +
        'This is what makes the "repository に紐づく GitHub API 呼び出しは ' +
        '`githubInstallationId` を select 済みでなければ作れない" invariant ' +
        'load-bearing — `resolveOctokitForRepository` requires a row that ' +
        'already has `githubInstallationId` in its type, so direct ' +
        '`new Octokit()` is the only way to bypass that check. Type-only ' +
        'imports (`import type { Octokit }`) are fine — the type is erased ' +
        'at compile time and constructs nothing. Inventory: Medium #11.',
      from: {
        path: '^(app|batch)/',
        pathNot: '^app/services/github-octokit\\.server\\.ts$',
      },
      to: {
        // `to.path` matches against the resolved path, not the import
        // specifier. With pnpm the resolved path looks like
        // `node_modules/.pnpm/octokit@5.0.5/node_modules/octokit/dist-types/...`.
        // Both pnpm and a flat `node_modules/` layout share the
        // `/node_modules/octokit/` segment, so anchor on that.
        path: '/node_modules/octokit/',
        dependencyTypesNot: ['type-only', 'type-import'],
      },
    },
    {
      name: 'no-circular',
      severity: 'error',
      comment:
        'import の循環を禁止する。循環があると、どちらか一方だけを読んでも ' +
        '意味が閉じず、変更の影響範囲も読めなくなる。型だけの import ' +
        '(フォームが同じページの `typeof action` を参照する React Router の定石など) ' +
        'は実行時に消えるので対象外。',
      from: {},
      to: {
        circular: true,
        viaOnly: {
          dependencyTypesNot: ['type-only', 'type-import'],
        },
      },
    },
    {
      name: 'no-app-to-batch',
      severity: 'error',
      comment:
        'batch/ は CLI の薄い殻 (cli.ts / commands / config / job-scheduler.ts) で、' +
        'app/ の処理を呼ぶ側。app/ と server/ から batch/ を import しない。' +
        'GitHub 取り込みや分析など複数の入口から使う処理は app/services に置く。',
      from: { path: '^(app|server)/' },
      to: { path: '^batch/' },
    },
    {
      name: 'no-libs-to-services',
      severity: 'error',
      comment:
        'app/libs と app/types は DB や外部 API に依存しない土台の層。' +
        'DB や外部に触る処理は app/services に置き、libs からは呼ばない。' +
        '生成された DB の型 (type.ts / tenant-type.ts) を型だけ import するのは対象外。',
      from: { path: '^app/(libs|types)/' },
      to: {
        path: '^app/services/',
        dependencyTypesNot: ['type-only', 'type-import'],
      },
    },
    {
      name: 'no-query-builder-in-libs',
      severity: 'error',
      comment:
        'SQL の条件式やクエリの部品は app/services/pr-query などに置く。' +
        'app/libs と app/types は DB に依存しない土台の層なので、kysely を import しない。',
      from: { path: '^app/(libs|types)/' },
      to: { path: '/node_modules/kysely/' },
    },
    {
      name: 'no-shared-to-routes',
      severity: 'error',
      comment:
        '共有層 (components / hooks / libs / middleware / services / types) は ' +
        'routes に依存しない。複数画面で使うものは共有層に置き、routes から使う。' +
        '型だけの import (useRouteLoaderData<typeof loader> など) は対象外。' +
        'ローダーと UI を 1 ファイルにまとめた resource route の部品 ' +
        '(ログアウトメニュー、組織スイッチャー) は例外。',
      from: { path: '^app/(components|hooks|libs|middleware|services|types)/' },
      to: {
        path: '^app/routes/',
        pathNot: '^app/routes/(_auth/logout|resources/organization)\\.tsx$',
        dependencyTypesNot: ['type-only', 'type-import'],
      },
    },
    {
      name: 'no-cross-feature-route-import',
      severity: 'error',
      comment:
        '$orgSlug 直下の機能 (workload, analysis, settings など) は、他の機能の ' +
        'ディレクトリを import しない。共有するものは $orgSlug/+components か ' +
        'services / libs に上げる。',
      from: { path: '^app/routes/[$]orgSlug/([^/+_][^/]*)/' },
      to: {
        path: '^app/routes/[$]orgSlug/[^/+_][^/]*/',
        pathNot: '^app/routes/[$]orgSlug/$1/',
      },
    },
    {
      name: 'no-cross-page-settings-import',
      severity: 'error',
      comment:
        '設定画面の各ページ (settings/danger, settings/export など) は、他の ' +
        'ページのディレクトリを import しない。設定画面内で共有するものは ' +
        'settings/+components か settings/+functions に置く。',
      from: { path: '^app/routes/[$]orgSlug/settings/([^/+]+)/' },
      to: {
        path: '^app/routes/[$]orgSlug/settings/[^/+]+/',
        pathNot: '^app/routes/[$]orgSlug/settings/$1/',
      },
    },
  ],
  options: {
    tsConfig: { fileName: 'tsconfig.json' },
    tsPreCompilationDeps: true,
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default', 'types'],
    },
    doNotFollow: {
      path: 'node_modules',
    },
    exclude: {
      // Skip generated / vendored code and test files. Note we *don't*
      // exclude `node_modules` here — `doNotFollow` already stops the crawl
      // from descending into them, but we still need the import edges to
      // external packages to appear in the graph so rules like
      // `no-direct-octokit-construction` (which check `to.path: '^octokit$'`)
      // can fire.
      path: '(^|/)\\.(react-router|takt|takt-worktrees)|^opensrc/|^build/|\\.test\\.|\\.spec\\.',
    },
  },
}
