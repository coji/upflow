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
