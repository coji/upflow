import dayjs from '~/app/libs/dayjs'
/** @vitest-environment happy-dom */
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, describe, expect, test, vi } from 'vitest'
import type { TeamStacksData } from '../+functions/aggregate-stacks'
import { TeamStacksChart } from './team-stacks-chart'

vi.mock('react-router', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-router')>()
  return {
    ...actual,
    useFetcher: () => ({
      state: 'idle' as const,
      data: undefined,
      load: vi.fn(),
      Form: () => null,
      submit: vi.fn(),
    }),
  }
})

function makeData(): TeamStacksData {
  const pr = {
    number: 1,
    repositoryId: 'repo-1',
    repo: 'acme/widget',
    title: 'Example',
    url: 'https://github.com/acme/widget/pull/1',
    author: 'alice',
    createdAt: '2026-03-01T00:00:00Z',
    complexity: 'S' as string | null,
    reviewStatus: 'in-review' as const,
    isDraft: false,
  }
  return {
    authorStacks: [{ login: 'alice', displayName: 'Alice', prs: [{ ...pr }] }],
    reviewerStacks: [{ login: 'bob', displayName: 'Bob', prs: [{ ...pr }] }],
    outsideReviewerStacks: [],
    unassignedPRs: [],
    approvedAwaitingMergePRs: [],
    changesPendingPRs: [],
    personalLimit: 2,
  }
}

function renderChart(data: TeamStacksData) {
  return render(
    <MemoryRouter initialEntries={['/acme/workload']}>
      <Routes>
        <Route
          path="/:orgSlug/workload"
          element={<TeamStacksChart data={data} />}
        />
      </Routes>
    </MemoryRouter>,
  )
}

afterEach(() => {
  cleanup()
})

describe('TeamStacksChart', () => {
  test('hover highlights both columns for the same PR via author / prKey', async () => {
    const user = userEvent.setup()
    renderChart(makeData())
    const buttons = screen.getAllByRole('button', {
      name: /acme\/widget#1/,
    })
    expect(buttons).toHaveLength(2)
    const authoredRow = buttons[0].closest('.flex.items-center.gap-3')
    const reviewRow = buttons[1].closest('.flex.items-center.gap-3')
    expect(authoredRow).toBeTruthy()
    expect(reviewRow).toBeTruthy()
    expect(authoredRow?.className.includes('bg-accent')).toBe(false)
    await user.hover(buttons[0])
    expect(authoredRow?.className.includes('bg-accent')).toBe(true)
    expect(reviewRow?.className.includes('bg-accent')).toBe(true)
    await user.unhover(buttons[0])
    expect(authoredRow?.className.includes('bg-accent')).toBe(false)
  })

  test('selecting PR in authored column scrolls the review column container', async () => {
    const user = userEvent.setup()
    const rafSpy = vi
      .spyOn(window, 'requestAnimationFrame')
      .mockImplementation((cb: FrameRequestCallback) => {
        cb(0)
        return 0
      })
    const rectSpy = vi
      .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockImplementation(function (this: HTMLElement) {
        if (this.classList.contains('overflow-y-auto')) {
          return new DOMRect(0, 0, 100, 100)
        }
        if (this.querySelector('[aria-label^="acme/widget#1 (In review) "]')) {
          return new DOMRect(0, 150, 100, 40)
        }
        return new DOMRect(0, 0, 0, 0)
      })

    renderChart(makeData())
    const buttons = screen.getAllByRole('button', {
      name: /acme\/widget#1/,
    })
    const reviewSection = screen.getByText(
      'Review Queue (pending)',
    ).parentElement
    const scrollContainer = reviewSection?.querySelector(
      '.overflow-y-auto',
    ) as HTMLElement
    expect(scrollContainer).toBeTruthy()
    const scrollBySpy = vi
      .spyOn(scrollContainer, 'scrollBy')
      .mockImplementation(() => {})

    await user.click(buttons[0])
    expect(scrollBySpy).toHaveBeenCalled()
    scrollBySpy.mockRestore()
    rectSpy.mockRestore()
    rafSpy.mockRestore()
  })

  test("draws the limit line against a team person's total, other teams' PRs included, and none for outside reviewers", () => {
    const base = makeData()
    const pr = base.authorStacks[0].prs[0]
    const otherTeamPR = (number: number) => ({
      ...pr,
      number,
      otherTeamNames: ['Team B'],
    })
    renderChart({
      ...base,
      authorStacks: [],
      reviewerStacks: [
        {
          login: 'carol',
          displayName: 'Carol',
          role: 'leader',
          prs: [{ ...pr }, otherTeamPR(2), otherTeamPR(3)],
        },
      ],
      outsideReviewerStacks: [
        {
          login: 'dave',
          displayName: 'Dave',
          otherTeamCount: 4,
          prs: [
            { ...pr, number: 4 },
            { ...pr, number: 5 },
            { ...pr, number: 6 },
          ],
        },
      ],
      personalLimit: 2,
    })

    const limitLines = screen.getAllByRole('separator', { name: 'Limit' })
    expect(limitLines).toHaveLength(1)
    const carolRow = screen.getByRole('link', { name: /Carol/ }).parentElement
    expect(carolRow?.contains(limitLines[0])).toBe(true)
    expect(screen.getByText('Leader')).toBeTruthy()
  })

  test("marks a team person's PR from another team and lists outside reviewers with their other-team count", () => {
    const base = makeData()
    const pr = base.authorStacks[0].prs[0]
    renderChart({
      ...base,
      reviewerStacks: [
        {
          login: 'bob',
          displayName: 'Bob',
          prs: [
            { ...pr, number: 2, otherTeamNames: ['Team B', 'Team C'] },
            { ...pr, number: 3, otherTeamNames: [] },
          ],
        },
      ],
      outsideReviewerStacks: [
        { login: 'dave', displayName: 'Dave', otherTeamCount: 3, prs: [pr] },
      ],
    })

    expect(
      screen.getByRole('button', {
        name: /^acme\/widget#2 \(In review\), Other team's PR \(Team B, Team C\) /,
      }),
    ).toBeTruthy()
    expect(
      screen.getByRole('button', {
        name: /^acme\/widget#3 \(In review\), Other team's PR /,
      }),
    ).toBeTruthy()
    expect(
      screen.getByRole('heading', { name: 'Outside reviewers' }),
    ).toBeTruthy()
    const daveRow = screen.getByRole('link', { name: /Dave/ }).parentElement
    expect(daveRow?.textContent).toContain('+3 on other teams')
  })

  test("puts a team person's own-team PRs before other teams' PRs, and names the team group", () => {
    const base = makeData()
    const pr = base.authorStacks[0].prs[0]
    const older = dayjs().subtract(20, 'day').toISOString()
    renderChart({
      ...base,
      authorStacks: [],
      reviewerStacks: [
        {
          login: 'bob',
          displayName: 'Bob',
          prs: [
            // Older, so it would sort first by age alone
            { ...pr, number: 2, createdAt: older, otherTeamNames: ['Team B'] },
            { ...pr, number: 3 },
          ],
        },
      ],
      outsideReviewerStacks: [
        { login: 'dave', displayName: 'Dave', otherTeamCount: 0, prs: [pr] },
      ],
    })

    const bobRow = screen.getByRole('link', { name: /Bob/ }).parentElement
    const labels = Array.from(bobRow?.querySelectorAll('button') ?? []).map(
      (b) => b.getAttribute('aria-label'),
    )
    // Names carry title, age and size after the status; the order is what matters here
    expect(labels).toEqual([
      expect.stringMatching(/^acme\/widget#3 \(In review\) /),
      expect.stringMatching(
        /^acme\/widget#2 \(In review\), Other team's PR \(Team B\) /,
      ),
    ])
    expect(screen.getByRole('heading', { name: 'Team members' })).toBeTruthy()
  })
})
