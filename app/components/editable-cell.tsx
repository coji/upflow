import { LoaderIcon, PencilIcon } from 'lucide-react'
import { useRef, useState } from 'react'
import { Input } from '~/app/components/ui/input'
import { m } from '~/app/paraglide/messages'

interface EditableCellProps {
  value: string
  /** What the value is, for the button's accessible name ("Edit Order: 2") */
  label: string
  onSave: (newValue: string) => void
  pending?: boolean
  error?: boolean
  type?: 'text' | 'number'
  className?: string
}

export function EditableCell({
  value,
  label,
  onSave,
  pending = false,
  error = false,
  type = 'text',
  className,
}: EditableCellProps) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(value)
  const pendingValue = useRef<string | null>(null)

  if (pendingValue.current !== null && value === pendingValue.current) {
    pendingValue.current = null
  }

  if (error && !pending && pendingValue.current !== null) {
    pendingValue.current = null
  }

  const displayValue = pendingValue.current ?? value
  const isSaving = pending && pendingValue.current !== null

  const submit = () => {
    const trimmed = draft.trim()
    if (trimmed && trimmed !== displayValue) {
      pendingValue.current = trimmed
      onSave(trimmed)
    } else {
      setDraft(displayValue)
    }
    setEditing(false)
  }

  if (editing) {
    return (
      <Input
        type={type}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={submit}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return
          if (e.key === 'Enter') submit()
          if (e.key === 'Escape') {
            setDraft(displayValue)
            setEditing(false)
          }
        }}
        className={`h-7 ${className ?? ''}`}
        aria-label={label}
        autoFocus
      />
    )
  }

  return (
    <button
      type="button"
      onClick={() => {
        setDraft(displayValue)
        setEditing(true)
      }}
      className="group/editable hover:bg-muted hover:border-input focus-visible:border-input flex h-7 cursor-pointer items-center gap-1.5 rounded border border-dashed border-transparent px-2 text-left"
      title={m.editable_cell_click_to_edit()}
      aria-label={m.editable_cell_edit({ label, value: displayValue })}
    >
      <span
        className={`decoration-muted-foreground/50 underline decoration-dashed underline-offset-4 ${isSaving ? 'text-muted-foreground' : ''}`}
      >
        {displayValue}
      </span>
      {isSaving ? (
        <LoaderIcon className="text-muted-foreground size-3 animate-spin" />
      ) : (
        <PencilIcon
          aria-hidden
          className="text-muted-foreground size-3 opacity-60 group-hover/editable:opacity-100 group-focus-visible/editable:opacity-100"
        />
      )}
    </button>
  )
}
