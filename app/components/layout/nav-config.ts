import {
  ChartAreaIcon,
  CircleDotIcon,
  HourglassIcon,
  GitMergeIcon,
  LayersIcon,
  NotebookPenIcon,
  RocketIcon,
  SettingsIcon,
  TagIcon,
  TimerIcon,
} from 'lucide-react'
import { href } from 'react-router'
import type { NavGroupProps } from './types'
import { m } from '~/app/paraglide/messages'

export function getNavConfig(orgSlug: string): NavGroupProps[] {
  return [
    {
      title: m.nav_group_workload(),
      items: [
        {
          title: 'Review Stacks',
          url: href('/:orgSlug/workload', { orgSlug }),
          icon: LayersIcon,
        },
      ],
    },
    {
      title: 'Throughput',
      items: [
        {
          title: 'Ongoing',
          url: href('/:orgSlug/throughput/ongoing', { orgSlug }),
          icon: CircleDotIcon,
        },
        {
          title: 'Merged',
          url: href('/:orgSlug/throughput/merged', { orgSlug }),
          icon: GitMergeIcon,
        },
        {
          title: 'Deployed',
          url: href('/:orgSlug/throughput/deployed', { orgSlug }),
          icon: RocketIcon,
        },
      ],
    },
    {
      title: m.nav_group_analysis(),
      items: [
        {
          title: 'Cycle Time',
          url: href('/:orgSlug/analysis/cycle-time', { orgSlug }),
          icon: TimerIcon,
        },
        {
          title: 'Release Cycle Time',
          url: `${href('/:orgSlug/analysis/cycle-time', { orgSlug })}?basis=release`,
          icon: TagIcon,
        },
        {
          title: 'Review Bottleneck',
          url: href('/:orgSlug/analysis/reviews', { orgSlug }),
          icon: HourglassIcon,
        },
        {
          title: 'Inventory',
          url: href('/:orgSlug/analysis/inventory', { orgSlug }),
          icon: ChartAreaIcon,
        },
        {
          title: 'Feedbacks',
          url: href('/:orgSlug/analysis/feedbacks', { orgSlug }),
          icon: NotebookPenIcon,
        },
      ],
    },
    {
      title: m.nav_group_management(),
      adminOnly: true,
      items: [
        {
          title: m.nav_settings(),
          url: href('/:orgSlug/settings', { orgSlug }),
          icon: SettingsIcon,
        },
      ],
    },
  ]
}
