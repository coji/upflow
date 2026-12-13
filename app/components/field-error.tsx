/**
 * A form field's error text, with the id Conform's `aria-describedby` points at,
 * so a screen reader reads the error when focus lands on the invalid input.
 */
export function FieldError({
  field,
}: {
  field: { errorId: string; errors?: string[] }
}) {
  return (
    <div id={field.errorId} className="text-destructive text-sm">
      {field.errors}
    </div>
  )
}
