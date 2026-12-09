import type {
  ShapedGitHubCommit,
  ShapedGitHubReview,
  ShapedGitHubReviewComment,
  ShapedGitHubTag,
  ShapedTimelineItem,
} from './model'

export interface PullRequestLoaders {
  commits: (number: number) => Promise<ShapedGitHubCommit[]>
  reviews: (number: number) => Promise<ShapedGitHubReview[]>
  discussions: (number: number) => Promise<ShapedGitHubReviewComment[]>
  tags: () => Promise<ShapedGitHubTag[]>
  timelineItems: (number: number) => Promise<ShapedTimelineItem[]>
}

export interface AnalyzedReview {
  id: string
  pullRequestNumber: number
  repositoryId: string
  reviewer: string
  state: 'APPROVED' | 'CHANGES_REQUESTED' | 'COMMENTED' | 'DISMISSED'
  submittedAt: string
  url: string
}

export interface AnalyzedReviewer {
  pullRequestNumber: number
  repositoryId: string
  reviewers: { login: string; requestedAt: string | null }[]
}

export interface AnalyzedPullRequestReleaseStreams {
  repositoryId: string
  pullRequestNumber: number
  streams: { releaseStreamId: string; releasedAt: string | null }[]
}
