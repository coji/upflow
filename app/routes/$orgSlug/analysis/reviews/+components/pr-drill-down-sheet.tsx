import { formatDuration, type DurationUnit } from '~/app/libs/format-duration'
import { ExternalLinkIcon } from 'lucide-react'
import { ExternalLink } from '~/app/components/external-link'
import { SizeBadge } from '~/app/components/size-badge'
import { Badge } from '~/app/components/ui'
import { Avatar, AvatarFallback, AvatarImage } from '~/app/components/ui/avatar'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '~/app/components/ui/sheet'
import { formatPrIdentifier } from '~/app/libs/format-pr'
import { parseRiskAreas } from '~/app/libs/pr-classify'
import { HidePRsByTitleMenu } from '~/app/routes/$orgSlug/+components/hide-prs-by-title-menu'
import { m } from '~/app/paraglide/messages'

export interface DrillDownPR {
  number: number
  title: string
  url: string
  repo: string
  author: string
  authorDisplayName?: string | null
  reviewTime?: number | null
  size?: string | null
  complexityReason?: string | null
  riskAreas?: string | null
}

interface PRDrillDownSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: React.ReactNode
  prs: DrillDownPR[]
  unit: DurationUnit
}

export function PRDrillDownSheet({
  open,
  onOpenChange,
  title,
  description,
  prs,
  unit,
}: PRDrillDownSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>{title}</SheetTitle>
          <SheetDescription>
            {description ??
              m.rv_drill_default_description({ count: prs.length })}
          </SheetDescription>
        </SheetHeader>
        <div className="flex-1 overflow-y-auto px-6">
          <div className="divide-y">
            {prs.map((pr) => (
              <div
                key={formatPrIdentifier(pr.repo, pr.number)}
                className="flex flex-col gap-1 py-3"
              >
                <div className="flex items-center gap-2">
                  <ExternalLink
                    href={pr.url}
                    className="text-muted-foreground shrink-0 text-xs hover:underline"
                  >
                    {formatPrIdentifier(pr.repo, pr.number)}
                    <ExternalLinkIcon className="ml-0.5 inline-block h-3 w-3" />
                  </ExternalLink>
                  <SizeBadge complexity={pr.size ?? null} />
                  <span className="text-muted-foreground flex items-center gap-1 text-xs">
                    <Avatar className="size-4">
                      <AvatarImage
                        src={`https://github.com/${pr.author}.png`}
                        alt={pr.author}
                      />
                      <AvatarFallback className="text-[8px]">
                        {pr.author.slice(0, 2)}
                      </AvatarFallback>
                    </Avatar>
                    {pr.authorDisplayName ?? pr.author}
                  </span>
                  <div className="ml-auto flex items-center gap-2">
                    {pr.reviewTime != null && pr.reviewTime > 0 && (
                      <span className="text-muted-foreground text-xs">
                        {formatDuration(pr.reviewTime, unit)}
                      </span>
                    )}
                    <HidePRsByTitleMenu title={pr.title} />
                  </div>
                </div>
                <ExternalLink
                  href={pr.url}
                  className="truncate text-sm hover:underline"
                >
                  {pr.title}
                </ExternalLink>
                {(pr.complexityReason || pr.riskAreas) && (
                  <div className="space-y-0.5 text-xs">
                    {pr.complexityReason && (
                      <p className="text-muted-foreground">
                        {pr.complexityReason}
                      </p>
                    )}
                    {pr.riskAreas && (
                      <div className="flex flex-wrap gap-1">
                        {parseRiskAreas(pr.riskAreas).map((area) => (
                          <Badge
                            key={area}
                            variant="outline"
                            className="text-[10px] font-normal"
                          >
                            {area}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  )
}
