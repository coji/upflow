import { useSearchParams } from 'react-router'
import WeeklyCalendar from '~/app/components/week-calendar'
import { useTimezone } from '~/app/hooks/use-timezone'
import dayjs from '~/app/libs/dayjs'

/** Week picker that writes the chosen week to the `from` / `to` params. */
export function ThroughputWeekPicker({ weekStart }: { weekStart: string }) {
  const [, setSearchParams] = useSearchParams()
  const timezone = useTimezone()
  return (
    <WeeklyCalendar
      value={weekStart}
      onWeekChange={(start) => {
        setSearchParams((prev) => {
          prev.set('from', dayjs(start).tz(timezone).format('YYYY-MM-DD'))
          prev.set(
            'to',
            dayjs(start).tz(timezone).add(6, 'day').format('YYYY-MM-DD'),
          )
          return prev
        })
      }}
    />
  )
}
