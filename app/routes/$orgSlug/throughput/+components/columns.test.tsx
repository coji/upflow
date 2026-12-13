/** @vitest-environment happy-dom */
import { renderToStaticMarkup } from 'react-dom/server'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { describe, expect, test } from 'vitest'
import { createColumns as deployedColumns } from '../deployed/+columns'
import { createColumns as mergedColumns } from '../merged/+columns'
import { createColumns as ongoingColumns } from '../ongoing/+columns'

// Pins each Throughput table's columns: their ids, labels, header text and
// what each cell shows for one PR.

const row = {
  author: 'alice',
  authorDisplayName: 'Alice Anderson',
  repo: 'app',
  number: 12,
  repositoryId: 'repo-a',
  title: 'Add export',
  url: 'https://github.com/acme/app/pull/12',
  firstCommittedAt: '2026-03-04T01:00:00Z',
  pullRequestCreatedAt: '2026-03-05T01:00:00Z',
  firstReviewedAt: '2026-03-06T01:00:00Z',
  mergedAt: '2026-03-10T01:00:00Z',
  releasedAt: '2026-03-12T01:00:00Z',
  complexity: 'M',
  complexityReason: 'reason',
  riskAreas: null,
  correctedComplexity: null,
  reason: null,
  feedbackBy: null,
  feedbackByLogin: null,
  feedbackAt: null,
  createAndMergeDiff: 2.5,
  createAndDeployDiff: 4.5,
  deployTime: 1.25,
  createAndNowDiff: 3.75,
  achievement: false,
}

const column = {
  getIsSorted: () => false,
  toggleSorting: () => {},
  clearSorting: () => {},
}

const markup = (node: unknown) => {
  if (typeof node !== 'object' || node === null) return node
  const router = createMemoryRouter([
    { path: '/', element: node as React.ReactElement },
  ])
  return renderToStaticMarkup(<RouterProvider router={router} />)
}

// oxlint-disable-next-line typescript/no-explicit-any
const describeColumns = (columns: any[]) =>
  columns.map((c) => ({
    id: c.id,
    accessorKey: c.accessorKey,
    label: c.meta?.label,
    enableHiding: c.enableHiding,
    enableSorting: c.enableSorting,
    sortFn: c.sortFn?.name,
    accessorFn: c.accessorFn?.(row),
    header:
      typeof c.header === 'function' ? markup(c.header({ column })) : c.header,
    cell: markup(
      c.cell({
        row: { original: row },
        cell: { getValue: () => row[c.accessorKey as keyof typeof row] },
      }),
    ),
  }))

describe('throughput columns', () => {
  test.each([
    ['merged', mergedColumns],
    ['deployed', deployedColumns],
    ['ongoing', ongoingColumns],
  ] as const)('%s', (_, create) => {
    expect({
      member: describeColumns(create('Asia/Tokyo', 'acme', false, 'd')),
      admin: describeColumns(create('Asia/Tokyo', 'acme', true, 'd')).map(
        (c) => c.id,
      ),
    }).toMatchSnapshot()
  })
})
