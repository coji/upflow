import type { JSX } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router'
import { buttonVariants } from '~/app/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SelectValueIcon,
} from '~/app/components/ui/select'
import { cn } from '~/app/libs/utils'
import { m } from '~/app/paraglide/messages'

interface SidebarNavProps extends React.HTMLAttributes<HTMLElement> {
  items: {
    href: string
    title: string
    icon: JSX.Element
  }[]
}

export default function SidebarNav({
  className,
  items,
  ...props
}: SidebarNavProps) {
  const { pathname } = useLocation()
  const navigate = useNavigate()

  const isEndHref = (href: string) => href === items[0]?.href

  const activeHref =
    [...items]
      .sort((a, b) => b.href.length - a.href.length)
      .find(
        (item) =>
          pathname === item.href ||
          (!isEndHref(item.href) && pathname.startsWith(`${item.href}/`)),
      )?.href ??
    items[0]?.href ??
    ''

  // Below lg the 11 items don't fit in a row, so they collapse into one select; from lg they are a vertical list
  return (
    <nav aria-label={m.settings_title()} className={className} {...props}>
      <div className="lg:hidden">
        <Select value={activeHref} onValueChange={navigate}>
          <SelectTrigger
            aria-label={m.settings_title()}
            className="h-10 w-full sm:w-64"
          >
            <span className="flex min-w-0 items-center gap-2">
              <SelectValueIcon />
              <SelectValue placeholder={m.settings_title()} />
            </span>
          </SelectTrigger>
          <SelectContent>
            {items.map((item) => (
              <SelectItem key={item.href} value={item.href} icon={item.icon}>
                {item.title}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="hidden flex-col gap-1 lg:flex">
        {items.map((item) => (
          <NavLink
            key={item.href}
            to={item.href}
            end={isEndHref(item.href)}
            className={({ isActive }) =>
              cn(
                buttonVariants({ variant: 'ghost' }),
                isActive
                  ? 'bg-muted hover:bg-muted'
                  : 'hover:bg-transparent hover:underline',
                'justify-start',
              )
            }
          >
            {item.icon}
            {item.title}
          </NavLink>
        ))}
      </div>
    </nav>
  )
}
