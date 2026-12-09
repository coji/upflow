import { LightbulbIcon } from 'lucide-react'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '~/app/components/ui/card'
import { m } from '~/app/paraglide/messages'

interface InsightsCardProps {
  insights: string[]
}

export function InsightsCard({ insights }: InsightsCardProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{m.ct_insights_title()}</CardTitle>
        <CardDescription>{m.ct_insights_description()}</CardDescription>
      </CardHeader>
      <CardContent>
        {insights.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            {m.ct_insights_none()}
          </p>
        ) : (
          <ul className="space-y-3">
            {insights.map((text) => (
              <li key={text} className="flex items-start gap-2 text-sm">
                <LightbulbIcon className="text-muted-foreground mt-0.5 size-4 shrink-0" />
                <span className="leading-snug">{text}</span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
