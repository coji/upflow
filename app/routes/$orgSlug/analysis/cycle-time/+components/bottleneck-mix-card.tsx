import { formatDuration } from '~/app/libs/format-duration'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '~/app/components/ui/card'
import type {
  BottleneckMix,
  CycleStage,
  MetricMode,
} from '../+functions/aggregate'
import { STAGE_COLOR_VAR, STAGE_LABEL } from './stage-config'
import { m } from '~/app/paraglide/messages'

interface BottleneckMixCardProps {
  mix: BottleneckMix
  mode: MetricMode
  /** The stage taking the most time, drawn in ink and named in the legend */
  focusStage: CycleStage | null
}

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
          <>
            <div
              className="flex h-7 w-full overflow-hidden rounded"
              role="img"
              aria-label={m.ct_mix_aria()}
            >
              {mix.slices.map((s) => (
                <div
                  key={s.stage}
                  className="h-full flex-shrink-0"
                  style={{
                    width: `${(s.ratio * 100).toFixed(2)}%`,
                    backgroundColor: STAGE_COLOR_VAR[s.stage],
                  }}
                  title={`${STAGE_LABEL[s.stage]} ${(s.ratio * 100).toFixed(0)}%`}
                />
              ))}
            </div>
            <ul className="mt-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4 lg:grid-cols-2">
              {mix.slices.map((s) => (
                <li key={s.stage} className="flex items-start gap-2">
                  <span
                    aria-hidden
                    className="mt-1 inline-block size-2.5 shrink-0 rounded-[2px]"
                    style={{ backgroundColor: STAGE_COLOR_VAR[s.stage] }}
                  />
                  <div className="flex flex-col leading-tight">
                    <span className="font-medium">
                      {(s.ratio * 100).toFixed(0)}%
                      {s.stage === focusStage && (
                        <span className="text-muted-foreground ml-1.5 text-xs font-normal">
                          {m.ct_mix_largest()}
                        </span>
                      )}
                    </span>
                    <span className="text-muted-foreground text-xs">
                      {STAGE_LABEL[s.stage]} · {formatDuration(s.value)}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="text-muted-foreground text-sm">{m.ct_mix_no_data()}</p>
        )}
      </CardContent>
    </Card>
  )
}
