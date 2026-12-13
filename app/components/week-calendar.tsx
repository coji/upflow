import holiday_jp from '@holiday-jp/holiday_jp'
import { enUS, ja } from 'date-fns/locale'
import { CalendarIcon, ChevronLeftIcon, ChevronRightIcon } from 'lucide-react'
import * as React from 'react'
import { useMemo } from 'react'
import type { DayButton } from 'react-day-picker'
import {
  Button,
  Calendar,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '~/app/components/ui'
import { useTimezone } from '~/app/hooks/use-timezone'
import { formatDateRange } from '~/app/libs/date-format'
import dayjs from '~/app/libs/dayjs'
import { getLocale } from '~/app/libs/locale'
import { cn } from '~/app/libs/utils'
import { m } from '~/app/paraglide/messages'

interface WeekInterval {
  start: Date
  end: Date
}

export const getWeekInterval = (
  date: Date,
  startOfWeekDay: number,
  timeZone: string,
): WeekInterval => {
  const normalizedDate = dayjs(date).tz(timeZone).startOf('day')
  const dayOfWeek = normalizedDate.day()

  let diff = dayOfWeek - startOfWeekDay
  if (diff < 0) diff += 7

  const start = normalizedDate.subtract(diff, 'day')
  const end = start.add(6, 'day')

  return { start: start.toDate(), end: end.toDate() }
}

function WeekDayButton({
  className,
  day,
  modifiers,
  weekStart,
  weekEnd,
  timeZone,
  ...props
}: React.ComponentProps<typeof DayButton> & {
  weekStart: dayjs.Dayjs
  weekEnd: dayjs.Dayjs
  timeZone: string
}) {
  const targetDate = dayjs(day.date).tz(timeZone).startOf('day')
  const isSelected = targetDate.isBetween(weekStart, weekEnd, 'day', '[]')
  const isWeekStart = targetDate.isSame(weekStart, 'day')
  const isWeekEnd = targetDate.isSame(weekEnd, 'day')

  const dayOfWeek = targetDate.day()
  const isWeekend = dayOfWeek === 0 || dayOfWeek === 6
  const isHoliday = holiday_jp.isHoliday(
    new Date(targetDate.year(), targetDate.month(), targetDate.date()),
  )

  const ref = React.useRef<HTMLButtonElement>(null)
  React.useEffect(() => {
    if (modifiers.focused) ref.current?.focus()
  }, [modifiers.focused])

  return (
    <Button
      ref={ref}
      variant="ghost"
      size="icon"
      data-day={targetDate.format('YYYY-MM-DD')}
      data-selected={isSelected}
      className={cn(
        className,
        !isSelected && isHoliday && 'text-red-600 dark:text-red-400',
        !isSelected && isWeekend && !isHoliday && 'text-muted-foreground',
        isSelected &&
          'bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground rounded-none',
        isWeekStart && 'rounded-l-lg',
        isWeekEnd && 'rounded-r-lg',
      )}
      {...props}
    />
  )
}

interface WeeklyCalendarProps {
  value: Date | string
  onWeekChange: (start: Date) => void
  startDay?: 0 | 1 | 2 | 3 | 4 | 5 | 6
}

const WeeklyCalendar = ({
  value,
  onWeekChange,
  startDay = 1,
}: WeeklyCalendarProps) => {
  const [open, setOpen] = React.useState(false)
  const timeZone = useTimezone()

  const valueDate = value instanceof Date ? value : new Date(value)
  const valueMs = valueDate.getTime()
  const weekInterval = useMemo(
    () => getWeekInterval(new Date(valueMs), startDay, timeZone),
    [valueMs, startDay, timeZone],
  )

  const navigateTo = (date: Date) => {
    const { start } = getWeekInterval(date, startDay, timeZone)
    onWeekChange(start)
  }

  const handlePrevWeek = () => {
    navigateTo(dayjs(weekInterval.start).subtract(7, 'day').toDate())
  }

  const handleNextWeek = () => {
    navigateTo(dayjs(weekInterval.start).add(7, 'day').toDate())
  }

  const handleDateSelect = (date: Date | undefined) => {
    if (date) {
      navigateTo(date)
    }
    setOpen(false)
  }

  const weekStart = useMemo(
    () => dayjs(weekInterval.start).tz(timeZone),
    [weekInterval.start, timeZone],
  )
  const weekEnd = useMemo(
    () => dayjs(weekInterval.end).tz(timeZone),
    [weekInterval.end, timeZone],
  )

  const isCurrentWeek = dayjs()
    .tz(timeZone)
    .startOf('day')
    .isBetween(weekStart, weekEnd, 'day', '[]')

  const formatWeekLabel = () => {
    return formatDateRange(weekStart, weekEnd, getLocale())
  }

  const BoundWeekDayButton = useMemo(() => {
    return function WeekDayButtonInWeek(
      props: React.ComponentProps<typeof DayButton>,
    ) {
      return (
        <WeekDayButton
          {...props}
          weekStart={weekStart}
          weekEnd={weekEnd}
          timeZone={timeZone}
        />
      )
    }
  }, [weekStart, weekEnd, timeZone])

  const calendarComponents = useMemo(
    () => ({ DayButton: BoundWeekDayButton }),
    [BoundWeekDayButton],
  )

  return (
    <div className="flex items-center gap-1">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="h-8 w-8"
        onClick={handlePrevWeek}
        aria-label={m.week_calendar_previous()}
      >
        <ChevronLeftIcon className="h-4 w-4" />
      </Button>

      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          render={
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-w-[140px] justify-center gap-1.5"
            />
          }
        >
          <CalendarIcon className="h-3.5 w-3.5" />
          {formatWeekLabel()}
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0">
          <Calendar
            mode="single"
            selected={weekInterval.start}
            defaultMonth={weekInterval.start}
            onSelect={handleDateSelect}
            weekStartsOn={startDay}
            locale={getLocale() === 'ja' ? ja : enUS}
            components={calendarComponents}
            className="p-1"
          />
          {!isCurrentWeek && (
            <div className="border-t p-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="w-full text-xs"
                onClick={() => {
                  navigateTo(new Date())
                  setOpen(false)
                }}
              >
                {m.week_calendar_this_week()}
              </Button>
            </div>
          )}
        </PopoverContent>
      </Popover>

      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="h-8 w-8"
        onClick={handleNextWeek}
        aria-label={m.week_calendar_next()}
      >
        <ChevronRightIcon className="h-4 w-4" />
      </Button>
    </div>
  )
}

export default WeeklyCalendar
