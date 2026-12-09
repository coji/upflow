import { useSearchParams } from 'react-router'
import {
  PageHeader,
  PageHeaderActions,
  PageHeaderDescription,
  PageHeaderHeading,
  PageHeaderTitle,
} from '~/app/components/layout/page-header'
import { HStack, Label, Stack } from '~/app/components/ui'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '~/app/components/ui/select'
import { Switch } from '~/app/components/ui/switch'
import { calcSinceDate } from '~/app/libs/date-utils'
import dayjs from '~/app/libs/dayjs'
import { isOrgAdmin } from '~/app/libs/member-role'
import {
  loadHiddenPrSummary,
  filterCacheKeySuffix,
  loadPrFilterState,
} from '~/app/services/pr-title-filter.server'
import {
  orgContext,
  teamContext,
  timezoneContext,
} from '~/app/middleware/context'
import { HiddenPrsMenu } from '~/app/routes/$orgSlug/+components/hidden-prs-menu'
import { getOrgCachedData } from '~/app/services/cache.server'
import { OpenPRInventoryChart } from './+components/open-pr-inventory-chart'
import { aggregateWeeklyOpenPRInventory } from './+functions/aggregate'
import {
  countOpenPRInventory,
  getOpenPRInventoryRawData,
} from './+functions/queries.server'
import type { Route } from './+types/index'
import { m } from '~/app/paraglide/messages'
import { periodLabel } from '~/app/libs/period-label'

export const handle = {
  breadcrumb: () => ({ label: 'Inventory' }),
}

const PERIOD_OPTIONS = [
  { value: '1', months: 1 },
  { value: '3', months: 3 },
  { value: '6', months: 6 },
  { value: '12', months: 12 },
] as const

const VALID_PERIODS = [1, 3, 6, 12] as const

export const loader = async ({ context, url }: Route.LoaderArgs) => {
  const { organization, membership } = context.get(orgContext)
  const timezone = context.get(timezoneContext)

  const teamParam = context.get(teamContext)
  const periodParam = url.searchParams.get('period') || null
  const periodMonths = VALID_PERIODS.includes(
    Number(periodParam) as (typeof VALID_PERIODS)[number],
  )
    ? Number(periodParam)
    : 6

  const excludeBots = url.searchParams.get('excludeBots') !== '0'
  const unreviewedOnly = url.searchParams.get('unreviewedOnly') === '1'

  const sinceDate = calcSinceDate(periodMonths, timezone)

  const now = dayjs.utc().toISOString()

  const filter = await loadPrFilterState(url, organization.id)

  const cacheKey = `inventory:${teamParam ?? 'all'}:${periodMonths}:${excludeBots ? 'exclude-bots' : 'include-bots'}:${filterCacheKeySuffix(filter)}`

  const FIVE_MINUTES = 5 * 60 * 1000

  const [rawRows, hiddenPrs] = await Promise.all([
    getOrgCachedData(
      organization.id,
      cacheKey,
      () =>
        getOpenPRInventoryRawData(
          organization.id,
          sinceDate,
          now,
          teamParam,
          excludeBots,
          filter.normalizedPatterns,
          filter.prTypes,
        ),
      FIVE_MINUTES,
    ),
    loadHiddenPrSummary(filter, (breakdown) =>
      countOpenPRInventory(
        organization.id,
        sinceDate,
        now,
        teamParam,
        excludeBots,
        breakdown,
      ),
    ),
  ])

  return {
    rawRows,
    sinceDate,
    now,
    timezone,
    periodMonths,
    excludeBots,
    unreviewedOnly,
    hiddenPrs,
    isAdmin: isOrgAdmin(membership.role),
  }
}

export const clientLoader = async ({
  serverLoader,
}: Route.ClientLoaderArgs) => {
  const {
    rawRows,
    sinceDate,
    now,
    timezone,
    periodMonths,
    excludeBots,
    unreviewedOnly,
    hiddenPrs,
    isAdmin,
  } = await serverLoader()

  return {
    inventory: aggregateWeeklyOpenPRInventory(
      rawRows,
      sinceDate,
      now,
      timezone,
      unreviewedOnly,
    ),
    periodMonths,
    excludeBots,
    unreviewedOnly,
    hiddenPrs,
    isAdmin,
  }
}
clientLoader.hydrate = true as const

export function HydrateFallback() {
  return (
    <Stack>
      <PageHeader>
        <PageHeaderHeading>
          <PageHeaderTitle>Open PR Inventory</PageHeaderTitle>
          <PageHeaderDescription>{m.loading()}</PageHeaderDescription>
        </PageHeaderHeading>
      </PageHeader>
    </Stack>
  )
}

export default function InventoryPage({
  loaderData: {
    inventory,
    periodMonths,
    excludeBots,
    unreviewedOnly,
    hiddenPrs,
    isAdmin,
  },
}: Route.ComponentProps) {
  const [, setSearchParams] = useSearchParams()

  return (
    <Stack>
      <PageHeader>
        <PageHeaderHeading>
          <PageHeaderTitle>Open PR Inventory</PageHeaderTitle>
          <PageHeaderDescription>{m.inv_description()}</PageHeaderDescription>
        </PageHeaderHeading>
        <PageHeaderActions className="flex flex-wrap">
          <HiddenPrsMenu summary={hiddenPrs} isAdmin={isAdmin} />
          <Select
            value={String(periodMonths)}
            onValueChange={(value) => {
              setSearchParams((prev) => {
                if (value === '6') {
                  prev.delete('period')
                } else {
                  prev.set('period', value)
                }
                return prev
              })
            }}
          >
            <SelectTrigger className="w-[130px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PERIOD_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {periodLabel(opt.months)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <HStack className="rounded-md border px-3 py-2">
            <Label htmlFor="exclude-bots">{m.inv_exclude_bots()}</Label>
            <Switch
              id="exclude-bots"
              checked={excludeBots}
              onCheckedChange={(checked) => {
                setSearchParams((prev) => {
                  if (checked) {
                    prev.delete('excludeBots')
                  } else {
                    prev.set('excludeBots', '0')
                  }
                  return prev
                })
              }}
            />
          </HStack>
          <HStack className="rounded-md border px-3 py-2">
            <Label htmlFor="unreviewed-only">{m.inv_unreviewed_only()}</Label>
            <Switch
              id="unreviewed-only"
              checked={unreviewedOnly}
              onCheckedChange={(checked) => {
                setSearchParams((prev) => {
                  if (checked) {
                    prev.set('unreviewedOnly', '1')
                  } else {
                    prev.delete('unreviewedOnly')
                  }
                  return prev
                })
              }}
            />
          </HStack>
        </PageHeaderActions>
      </PageHeader>

      <OpenPRInventoryChart data={inventory} />
    </Stack>
  )
}
