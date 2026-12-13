import { Separator } from '~/app/components/ui/separator'

interface ContentSectionProps {
  title: string
  desc: string
  fullWidth?: boolean
  children: React.ReactNode
}

export default function ContentSection({
  title,
  desc,
  fullWidth,
  children,
}: ContentSectionProps) {
  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <div className="flex-none">
        <h3 className="text-lg font-medium">{title}</h3>
        <p className="text-muted-foreground text-sm">{desc}</p>
      </div>
      <Separator className="my-4 flex-none" />
      <div className={fullWidth ? 'min-w-0' : 'min-w-0 lg:max-w-xl'}>
        {children}
      </div>
    </div>
  )
}
