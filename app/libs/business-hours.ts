import holidayJp from '@holiday-jp/holiday_jp'
import dayjs from '~/app/libs/dayjs'

const isWeekday = (year: number, month: number, date: number): boolean => {
  const day = new Date(year, month, date).getDay()
  return day !== 0 && day !== 6
}

const countWeekdays = (
  startDate: dayjs.Dayjs,
  endDate: dayjs.Dayjs,
): number => {
  const totalDays = endDate.startOf('day').diff(startDate.startOf('day'), 'day')
  if (totalDays <= 0) return 0

  const fullWeeks = Math.floor(totalDays / 7)
  const remainingDays = totalDays % 7

  let weekdays = fullWeeks * 5

  const startDay = startDate.day()
  for (let i = 0; i < remainingDays; i++) {
    const day = (startDay + i) % 7
    if (day !== 0 && day !== 6) {
      weekdays++
    }
  }

  return weekdays
}

const countWeekdayHolidays = (
  startDate: dayjs.Dayjs,
  endDate: dayjs.Dayjs,
): number => {
  const from = new Date(startDate.year(), startDate.month(), startDate.date())
  const to = new Date(endDate.year(), endDate.month(), endDate.date())

  // holiday_jp.between returns holidays in [from, to] inclusive
  const holidays = holidayJp.between(from, to)

  let count = 0
  for (const holiday of holidays) {
    const d = holiday.date
    if (isWeekday(d.getFullYear(), d.getMonth(), d.getDate())) {
      count++
    }
  }
  return count
}

export const calculateBusinessHours = (
  start: string,
  end: string,
  timezone = 'Asia/Tokyo',
): number => {
  const startDate = dayjs.utc(start).tz(timezone)
  const endDate = dayjs.utc(end).tz(timezone)

  if (!startDate.isBefore(endDate)) return 0

  const startOfFirstDay = startDate.startOf('day')
  const startOfLastDay = endDate.startOf('day')

  if (startOfFirstDay.isSame(startOfLastDay)) {
    const dayOfWeek = startDate.day()
    const isWeekend = dayOfWeek === 0 || dayOfWeek === 6
    const isHoliday = holidayJp.isHoliday(
      new Date(startDate.year(), startDate.month(), startDate.date()),
    )
    if (isWeekend || isHoliday) return 0
    return endDate.diff(startDate, 'hour', true)
  }

  let totalHours = 0

  // The next midnight, not endOf('day') (23:59:59.999), so a full day is
  // exactly 24 hours.
  const firstDayEnd = startOfFirstDay.add(1, 'day')
  const firstDayOfWeek = startDate.day()
  const firstDayIsWeekend = firstDayOfWeek === 0 || firstDayOfWeek === 6
  const firstDayIsHoliday = holidayJp.isHoliday(
    new Date(startDate.year(), startDate.month(), startDate.date()),
  )
  if (!firstDayIsWeekend && !firstDayIsHoliday) {
    totalHours += firstDayEnd.diff(startDate, 'hour', true)
  }

  const secondDay = startOfFirstDay.add(1, 'day')
  if (secondDay.isBefore(startOfLastDay)) {
    const fullWeekdays = countWeekdays(secondDay, startOfLastDay)
    const holidaysInRange = countWeekdayHolidays(
      secondDay,
      startOfLastDay.subtract(1, 'day'),
    )
    totalHours += (fullWeekdays - holidaysInRange) * 24
  }

  const lastDayOfWeek = endDate.day()
  const lastDayIsWeekend = lastDayOfWeek === 0 || lastDayOfWeek === 6
  const lastDayIsHoliday = holidayJp.isHoliday(
    new Date(endDate.year(), endDate.month(), endDate.date()),
  )
  if (!lastDayIsWeekend && !lastDayIsHoliday) {
    totalHours += endDate.diff(startOfLastDay, 'hour', true)
  }

  return totalHours
}

export const diffInDays = (
  start: string,
  end: string,
  businessDaysOnly: boolean,
  timezone = 'Asia/Tokyo',
): number => {
  const hours = businessDaysOnly
    ? calculateBusinessHours(start, end, timezone)
    : dayjs.utc(end).diff(dayjs.utc(start), 'hour', true)
  return hours / 24
}
