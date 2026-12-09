import type { JSX } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router'
import { buttonVariants } from '~/app/components/ui/button'
import { ScrollArea, ScrollBar } from '~/app/components/ui/scroll-area'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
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

  return (
    <>
      <div className="p-1 md:hidden">
        <Select value={activeHref} onValueChange={navigate}>
          <SelectTrigger className="h-12 sm:w-48">
            <SelectValue placeholder={m.settings_title()} />
          </SelectTrigger>
          <SelectContent>
            {items.map((item) => (
              <SelectItem key={item.href} value={item.href}>
                <div className="flex gap-x-4 px-2 py-1">
                  <span className="scale-125">{item.icon}</span>
                  <span className="text-md">{item.title}</span>
                </div>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <ScrollArea
        type="always"
        className="bg-background hidden w-full min-w-40 px-1 py-2 md:block"
      >
        <nav
          className={cn(
            'flex space-x-2 py-1 lg:flex-col lg:space-y-1 lg:space-x-0',
            className,
          )}
          {...props}
        >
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
              <span>{item.icon}</span>
              {item.title}
            </NavLink>
          ))}
        </nav>
        <ScrollBar orientation="horizontal" />
      </ScrollArea>
    </>
  )
}
