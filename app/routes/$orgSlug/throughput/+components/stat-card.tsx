import type React from 'react'

/** 100.0% → 100%, 66.7% → 66.7%: drop a trailing ".0" so the value stays narrow */
export function formatRate(rate: number): string {
  const rounded = Math.round(rate * 10) / 10
  return `${Number.isInteger(rounded) ? rounded.toFixed(0) : rounded.toFixed(1)}%`
}

export function StatCard({
  value,
  label,
  children,
}: {
  value: string | number
  label: string
  children?: React.ReactNode
}) {
  // Three cards share one row even on a phone, so the number and label shrink below `sm`
  return (
    <div className="flex min-w-0 flex-col items-center gap-0.5 rounded-lg border px-2 py-3 text-center sm:p-4">
      <div className="text-2xl font-bold whitespace-nowrap tabular-nums sm:text-3xl">
        {value}
      </div>
      <div className="text-muted-foreground text-xs text-balance sm:text-sm">
        {label}
      </div>
      {children}
    </div>
  )
}
