import { ListFilterIcon, XIcon } from 'lucide-react'
import { Button } from '~/app/components/ui/button'
import { m } from '~/app/paraglide/messages'

export interface FilterChip {
  key: string
  /** 何で絞っているか (Week, Author など) */
  kind: string
  value: string
  onRemove: () => void
}

interface FilterBarProps {
  chips: FilterChip[]
  shownCount: number
  totalCount: number
  hint: string
  onClearAll: () => void
}

/**
 * クリックで付けた絞り込みを並べる。何も絞っていないときは、どこを
 * クリックすれば絞れるかを示す。
 */
export function FilterBar({
  chips,
  shownCount,
  totalCount,
  hint,
  onClearAll,
}: FilterBarProps) {
  return (
    <section
      aria-label={m.ct_filters()}
      className="flex min-h-8 flex-wrap items-center gap-2 text-sm"
    >
      {chips.length === 0 ? (
        // One text run, so on a phone the hint wraps under its icon instead of leaving the icon alone on a line
        <span className="text-muted-foreground">
          <ListFilterIcon
            className="mr-2 inline size-4 align-[-3px]"
            aria-hidden
          />
          {hint}
        </span>
      ) : (
        <>
          <ListFilterIcon
            className="text-muted-foreground size-4"
            aria-hidden
          />
          {chips.map((chip) => (
            <Button
              key={chip.key}
              variant="outline"
              size="sm"
              className="h-7 gap-1.5 px-2"
              onClick={chip.onRemove}
              aria-label={m.ct_remove_filter({
                kind: chip.kind.toLowerCase(),
                value: chip.value,
              })}
            >
              <span className="text-muted-foreground">{chip.kind}</span>
              <span className="font-medium">{chip.value}</span>
              <XIcon className="text-muted-foreground size-3" aria-hidden />
            </Button>
          ))}
          {chips.length > 1 && (
            <Button
              variant="ghost"
              size="sm"
              className="h-7 px-2"
              onClick={onClearAll}
            >
              {m.ct_clear_all()}
            </Button>
          )}
          <span
            className="text-muted-foreground ml-auto tabular-nums"
            aria-live="polite"
          >
            {m.ct_shown_of_total({ shown: shownCount, total: totalCount })}
          </span>
        </>
      )}
    </section>
  )
}
