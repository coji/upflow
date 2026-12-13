import { ArrowDownIcon, ArrowRightIcon } from 'lucide-react'
import { Fragment } from 'react'
import { Badge } from '~/app/components/ui/badge'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '~/app/components/ui/card'
import { formatDuration } from '~/app/libs/format-duration'
import { cn } from '~/app/libs/utils'
import type {
  BottleneckMix,
  CycleStage,
  MetricMode,
} from '../+functions/aggregate'
import { STAGE_COLOR_VAR, STAGE_LABEL } from './stage-config'
import { m } from '~/app/paraglide/messages'

/** What starts and ends each stage, so the steps read as one process */
const STAGE_SPAN: Record<CycleStage, () => string> = {
  coding: m.ct_stage_span_coding,
  pickup: m.ct_stage_span_pickup,
  review: m.ct_stage_span_review,
  deploy: m.ct_stage_span_deploy,
}

interface BottleneckMixCardProps {
  mix: BottleneckMix
  mode: MetricMode
  /** The stage taking the most time: marked as the bottleneck */
  focusStage: CycleStage | null
}

/**
 * The PR's path as a row of steps in order (Coding → Pickup → Review →
 * Deploy), each with its time and share, and the bottleneck marked in
 * place. The order is the mental model; the bottleneck is read inside it.
 */
export function BottleneckMixCard({
  mix,
  mode,
  focusStage,
}: BottleneckMixCardProps) {
  const hasData = mix.sum > 0
  return (
    <Card>
      <CardHeader>
        <CardTitle>{m.ct_mix_title()}</CardTitle>
        <CardDescription>
          {mode === 'median'
            ? m.ct_mix_description_median()
            : m.ct_mix_description_average()}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {hasData ? (
          <ol
            className="flex flex-col items-stretch gap-1 md:flex-row md:items-stretch md:gap-2"
            aria-label={m.ct_mix_aria()}
          >
            {mix.slices.map((s, i) => {
              const isBottleneck = s.stage === focusStage
              return (
                <Fragment key={s.stage}>
                  {i > 0 && (
                    <li
                      aria-hidden
                      className="text-muted-foreground flex items-center justify-center"
                    >
                      <ArrowDownIcon className="size-4 md:hidden" />
                      <ArrowRightIcon className="hidden size-4 md:block" />
                    </li>
                  )}
                  <li
                    className={cn(
                      'flex min-w-0 flex-1 flex-col gap-1 rounded-md border p-3',
                      isBottleneck && 'border-foreground border-2 p-[11px]',
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium">
                        {STAGE_LABEL[s.stage]}
                      </span>
                      {isBottleneck && (
                        <Badge className="shrink-0">
                          {m.ct_mix_bottleneck()}
                        </Badge>
                      )}
                    </div>
                    <p className="text-muted-foreground text-xs text-pretty">
                      {STAGE_SPAN[s.stage]()}
                    </p>
                    <div className="mt-auto flex items-baseline gap-2 pt-1">
                      <span className="text-xl font-semibold tabular-nums">
                        {formatDuration(s.value)}
                      </span>
                      <span className="text-muted-foreground text-sm tabular-nums">
                        {(s.ratio * 100).toFixed(0)}%
                      </span>
                    </div>
                    <div className="bg-muted h-1.5 overflow-hidden rounded-full">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${(s.ratio * 100).toFixed(2)}%`,
                          backgroundColor: STAGE_COLOR_VAR[s.stage],
                        }}
                      />
                    </div>
                  </li>
                </Fragment>
              )
            })}
          </ol>
        ) : (
          <p className="text-muted-foreground text-sm">{m.ct_mix_no_data()}</p>
        )}
      </CardContent>
    </Card>
  )
}
