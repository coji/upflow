import { CheckIcon, ChevronsUpDownIcon } from 'lucide-react'
import { useState } from 'react'
import {
  Button,
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '~/app/components/ui'
import { cn } from '~/app/libs/utils'
import { m } from '~/app/paraglide/messages'
import { timezoneKeywords } from './timezone-keywords'

const timezones = Intl.supportedValuesOf('timeZone')

/**
 * A searchable timezone list. 400-odd ids are too many for a select whose
 * type-ahead only matches the start, so "Tokyo" finds `Asia/Tokyo` here.
 */
export function TimezonePicker({
  id,
  name,
  defaultValue,
  invalid,
  describedBy,
}: {
  id: string
  name: string
  defaultValue: string
  invalid: boolean
  describedBy?: string
}) {
  const [open, setOpen] = useState(false)
  const [value, setValue] = useState(defaultValue)

  return (
    <>
      <input type="hidden" name={name} value={value} />
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          render={
            <Button
              id={id}
              type="button"
              variant="outline"
              role="combobox"
              aria-expanded={open}
              aria-invalid={invalid || undefined}
              aria-describedby={describedBy}
              className="w-full justify-between font-normal"
            />
          }
        >
          <span className={cn('truncate', !value && 'text-muted-foreground')}>
            {value || m.general_select_timezone()}
          </span>
          <ChevronsUpDownIcon className="opacity-50" />
        </PopoverTrigger>
        <PopoverContent className="w-(--anchor-width) p-0" align="start">
          <Command filter="contains">
            <CommandInput
              aria-label={m.general_timezone_search()}
              placeholder={m.general_timezone_search()}
            />
            <CommandEmpty>{m.general_timezone_no_results()}</CommandEmpty>
            <CommandList>
              <CommandGroup>
                {timezones.map((tz) => (
                  <CommandItem
                    key={tz}
                    value={tz}
                    label={tz}
                    keywords={timezoneKeywords(tz)}
                    onSelect={() => {
                      setValue(tz)
                      setOpen(false)
                    }}
                  >
                    <CheckIcon
                      className={cn(tz === value ? 'opacity-100' : 'opacity-0')}
                    />
                    <span className="truncate">{tz}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </>
  )
}
