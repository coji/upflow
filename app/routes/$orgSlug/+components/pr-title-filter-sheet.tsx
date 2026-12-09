import { AlertCircleIcon } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { href, useFetcher, useParams } from 'react-router'
import { Badge, Button, Input, Label, Stack } from '~/app/components/ui'
import { Alert, AlertDescription } from '~/app/components/ui/alert'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '~/app/components/ui/sheet'
import { extractFormError } from '~/app/libs/form-error'
import {
  extractPatternCandidates,
  matchesPattern,
  normalizePattern,
  PR_TITLE_FILTER_PATTERN_MAX_LENGTH,
  PR_TITLE_FILTER_PATTERN_MIN_LENGTH,
} from '~/app/libs/pr-title-filter'
import { m } from '~/app/paraglide/messages'

interface RecentTitleRow {
  repositoryId: string
  number: number
  title: string
}

interface PrTitleFilterSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  pullRequestTitle: string | null
}

export function PrTitleFilterSheet({
  open,
  onOpenChange,
  pullRequestTitle,
}: PrTitleFilterSheetProps) {
  const { orgSlug } = useParams<{ orgSlug: string }>()
  const titlesFetcher = useFetcher<{ titles: RecentTitleRow[]; days: number }>()
  const submitFetcher = useFetcher<{
    ok?: boolean
    lastResult?: { error?: Record<string, string[] | undefined> | null } | null
  }>()

  const [pattern, setPattern] = useState('')

  useEffect(() => {
    if (!open || !orgSlug) return
    if (titlesFetcher.state === 'idle' && titlesFetcher.data == null) {
      titlesFetcher.load(
        href('/:orgSlug/resources/pr-titles-recent', { orgSlug }),
      )
    }
  }, [open, orgSlug, titlesFetcher])

  useEffect(() => {
    if (submitFetcher.state === 'idle' && submitFetcher.data?.ok === true) {
      onOpenChange(false)
    }
  }, [submitFetcher.state, submitFetcher.data, onOpenChange])

  useEffect(() => {
    if (!open) {
      setPattern('')
    }
  }, [open])

  const candidates = useMemo(
    () => (pullRequestTitle ? extractPatternCandidates(pullRequestTitle) : []),
    [pullRequestTitle],
  )

  const titles = titlesFetcher.data?.titles ?? []
  const days = titlesFetcher.data?.days ?? 90

  const countMatches = useCallback(
    (p: string) => {
      const normalized = normalizePattern(p)
      if (normalized.length < PR_TITLE_FILTER_PATTERN_MIN_LENGTH) return 0
      let count = 0
      for (const t of titles) {
        if (matchesPattern(t.title, normalized)) count++
      }
      return count
    },
    [titles],
  )

  const trimmedPattern = pattern.trim()
  const normalized = normalizePattern(pattern)
  const canSubmit =
    normalized.length >= PR_TITLE_FILTER_PATTERN_MIN_LENGTH &&
    normalized.length <= PR_TITLE_FILTER_PATTERN_MAX_LENGTH &&
    submitFetcher.state === 'idle'

  const previewMatches = useMemo(() => {
    if (normalized.length < PR_TITLE_FILTER_PATTERN_MIN_LENGTH) return []
    const out: RecentTitleRow[] = []
    for (const t of titles) {
      if (matchesPattern(t.title, normalized)) {
        out.push(t)
        if (out.length >= 20) break
      }
    }
    return out
  }, [titles, normalized])

  const matchCount = useMemo(
    () => countMatches(trimmedPattern),
    [countMatches, trimmedPattern],
  )

  const submitError =
    submitFetcher.data?.ok === false
      ? extractFormError(submitFetcher.data)
      : undefined

  const handleSubmit = () => {
    if (!orgSlug || !canSubmit) return
    const formData = new FormData()
    formData.set('intent', 'create')
    formData.set('pattern', trimmedPattern)
    submitFetcher.submit(formData, {
      method: 'post',
      action: href('/:orgSlug/settings/pr-filters', { orgSlug }),
    })
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>{m.pr_filter_sheet_title()}</SheetTitle>
          <SheetDescription>{m.pr_filter_sheet_description()}</SheetDescription>
        </SheetHeader>

        <Stack gap="4" className="p-4">
          {candidates.length > 0 && (
            <Stack gap="2">
              <Label>{m.pr_filter_sheet_suggested()}</Label>
              <div className="flex flex-wrap gap-2">
                {candidates.map((c) => {
                  const cnt = countMatches(c.value)
                  return (
                    <button
                      key={c.value}
                      type="button"
                      onClick={() => setPattern(c.value)}
                      className="group"
                    >
                      <Badge variant="outline" className="font-mono">
                        {c.label}
                        <span className="text-muted-foreground ml-2 text-xs">
                          {cnt}
                        </span>
                      </Badge>
                    </button>
                  )
                })}
              </div>
            </Stack>
          )}

          <Stack gap="1">
            <Label htmlFor="pr-filter-pattern">
              {m.pr_filter_sheet_pattern()}
            </Label>
            <Input
              id="pr-filter-pattern"
              value={pattern}
              onChange={(e) => setPattern(e.target.value)}
              placeholder={m.pr_filter_sheet_pattern_placeholder()}
              maxLength={PR_TITLE_FILTER_PATTERN_MAX_LENGTH}
              className="font-mono"
            />
            <p className="text-muted-foreground text-xs">
              {m.pr_filter_sheet_match_count({ count: matchCount, days })}
            </p>
          </Stack>

          {previewMatches.length > 0 && (
            <Stack gap="1">
              <Label>{m.pr_filter_sheet_preview()}</Label>
              <ul className="max-h-64 overflow-auto rounded-md border">
                {previewMatches.map((p) => (
                  <li
                    key={`${p.repositoryId}:${p.number}`}
                    className="border-b px-3 py-1.5 text-sm last:border-0"
                  >
                    {p.title}
                  </li>
                ))}
              </ul>
            </Stack>
          )}

          {submitError && (
            <Alert variant="destructive">
              <AlertCircleIcon />
              <AlertDescription>{submitError}</AlertDescription>
            </Alert>
          )}
        </Stack>

        <SheetFooter>
          <Button
            type="button"
            onClick={handleSubmit}
            loading={submitFetcher.state !== 'idle'}
            disabled={!canSubmit}
          >
            {m.pr_filter_sheet_add()}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            {m.confirm_cancel()}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}
