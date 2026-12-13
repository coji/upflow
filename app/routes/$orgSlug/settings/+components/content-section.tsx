import { Separator } from '~/app/components/ui/separator'
import { cn } from '~/app/libs/utils'

interface ContentSectionProps {
  title: string
  desc: string
  /** 1: the page's own heading. 2: a section under a page heading (e.g. a repository tab) */
  level?: 1 | 2
  fullWidth?: boolean
  children: React.ReactNode
}

export default function ContentSection({
  title,
  desc,
  level = 1,
  fullWidth,
  children,
}: ContentSectionProps) {
  const Heading = level === 1 ? 'h1' : 'h2'
  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <div className="flex-none space-y-1">
        <Heading
          className={cn(
            level === 1
              ? 'text-2xl font-bold tracking-tight'
              : 'text-lg font-semibold',
          )}
        >
          {title}
        </Heading>
        <p className="text-muted-foreground text-sm">{desc}</p>
      </div>
      <Separator className="my-4 flex-none" />
      <div className={fullWidth ? 'min-w-0' : 'min-w-0 lg:max-w-xl'}>
        {children}
      </div>
    </div>
  )
}
