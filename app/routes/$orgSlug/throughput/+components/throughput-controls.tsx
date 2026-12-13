import { useSearchParams } from 'react-router'
import {
  DropdownMenuCheckboxItem,
  DropdownMenuLabel,
} from '~/app/components/ui/dropdown-menu'
import WeeklyCalendar from '~/app/components/week-calendar'
import { useTimezone } from '~/app/hooks/use-timezone'
import dayjs from '~/app/libs/dayjs'
import { m } from '~/app/paraglide/messages'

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

/** Table option that switches durations between business and calendar days. */
export function BusinessDaysOption({
  businessDaysOnly,
}: {
  businessDaysOnly: boolean
}) {
  const [, setSearchParams] = useSearchParams()
  return (
    <>
      <DropdownMenuLabel>{m.throughput_option_duration()}</DropdownMenuLabel>
      <DropdownMenuCheckboxItem
        checked={businessDaysOnly}
        onCheckedChange={(checked) => {
          setSearchParams((prev) => {
            if (checked) {
              prev.delete('businessDays')
            } else {
              prev.set('businessDays', '0')
            }
            return prev
          })
        }}
      >
        {m.throughput_option_business_days_only()}
      </DropdownMenuCheckboxItem>
    </>
  )
}
