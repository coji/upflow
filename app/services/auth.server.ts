import { betterAuth } from 'better-auth'
import { admin } from 'better-auth/plugins/admin'
import { organization } from 'better-auth/plugins/organization'
import type { GithubProfile } from 'better-auth/social-providers'
import { nanoid } from 'nanoid'
import { href, redirect } from 'react-router'
import { githubApiUrl } from '~/app/libs/github-api.server'
import { getGithubHandoffState } from '~/app/libs/github-handoff-auth.server'
import { canAdmitGithubLogin } from '~/app/libs/github-login-admission'
import { db, dialect } from '~/app/services/db.server'
import { claimInitialSuperAdmin } from '~/app/services/bootstrap-admin.server'
import { findActiveCompanyGithubUser } from '~/app/services/company-github-user-match.server'
import { linkGithubUserToCompanyUsers } from '~/app/services/github-linking.server'
import { getTenantDb } from '~/app/services/tenant-db.server'
import type { OrganizationId } from '~/app/types/organization'
import { isOrgAdmin, type MemberRole } from '~/app/libs/member-role'
import { requestUrl } from '~/app/libs/request-url.server'

export const auth = betterAuth({
  // Better Auth exposes these to any signed-in session. The app never calls
  // them, and they would turn a stolen session cookie into the user's GitHub
  // token, which can read private repositories.
  disabledPaths: ['/get-access-token', '/refresh-token', '/account-info'],
  baseURL: process.env.BETTER_AUTH_URL,
  secret: process.env.BETTER_AUTH_SECRET,
  database: { dialect: dialect, type: 'sqlite' },
  socialProviders: {
    github: {
      clientId: process.env.GITHUB_CLIENT_ID as string,
      clientSecret: process.env.GITHUB_CLIENT_SECRET as string,
      getUserInfo: async (token) => {
        if (!token.accessToken) {
          console.error('[GitHub OAuth] No access token')
          return null
        }
        const res = await fetch(githubApiUrl('/user'), {
          headers: {
            'User-Agent': 'upflow',
            Authorization: `Bearer ${token.accessToken}`,
          },
          signal: AbortSignal.timeout(5_000),
        })
        if (!res.ok) {
          console.error(
            '[GitHub OAuth] /user failed:',
            res.status,
            await res.text(),
          )
          return null
        }
        const profile = (await res.json()) as GithubProfile

        const orgs = await db.selectFrom('organizations').select('id').execute()
        let isAllowedMember = false
        for (const { id } of orgs) {
          try {
            const match = await findActiveCompanyGithubUser(
              getTenantDb(id as OrganizationId),
              { id: Number(profile.id), login: profile.login },
            )
            if (match) {
              isAllowedMember = true
              break
            }
          } catch (error) {
            console.error(
              `[GitHub OAuth] Failed to inspect company GitHub users for organization ${id}`,
              error,
            )
          }
        }

        const emailsRes = await fetch(githubApiUrl('/user/emails'), {
          headers: {
            'User-Agent': 'upflow',
            Authorization: `Bearer ${token.accessToken}`,
          },
          signal: AbortSignal.timeout(5_000),
        })
        let emailVerified = false
        if (emailsRes.ok) {
          const emails = (await emailsRes.json()) as {
            email: string
            primary: boolean
            verified: boolean
          }[]
          if (!profile.email && emails.length > 0) {
            profile.email =
              (emails.find((e) => e.primary) ?? emails[0])?.email ?? null
          }
          emailVerified =
            emails.find((e) => e.email === profile.email)?.verified ?? false
        } else {
          console.warn(
            '[GitHub OAuth] /user/emails failed:',
            emailsRes.status,
            await emailsRes.text(),
          )
        }

        if (!isAllowedMember) {
          // During a user's first GitHub sign-in Better Auth has not inserted
          // the provider account yet. Check both an existing provider account
          // and the email that Better Auth may use for account linking.
          let existingUser = await db
            .selectFrom('accounts')
            .innerJoin('users', 'users.id', 'accounts.userId')
            .select(['users.id', 'users.role'])
            .where('accounts.providerId', '=', 'github')
            .where('accounts.accountId', '=', String(profile.id))
            .executeTakeFirst()
          if (!existingUser && profile.email && emailVerified) {
            existingUser = await db
              .selectFrom('users')
              .select(['users.id', 'users.role'])
              .where((eb) =>
                eb(
                  eb.fn('lower', ['users.email']),
                  '=',
                  profile.email!.toLowerCase(),
                ),
              )
              .executeTakeFirst()
          }
          const existingMembership = existingUser
            ? await db
                .selectFrom('members')
                .select('id')
                .where('userId', '=', existingUser.id)
                .executeTakeFirst()
            : undefined
          const [bootstrapMarker, anyUser] = await Promise.all([
            db
              .selectFrom('bootstrapMarkers')
              .select('key')
              .where('key', '=', 'initial_super_admin')
              .executeTakeFirst(),
            db.selectFrom('users').select('id').limit(1).executeTakeFirst(),
          ])
          const isFirstUser = !bootstrapMarker && !anyUser
          const restrictedExistingUser = Boolean(
            existingMembership || existingUser?.role === 'admin',
          )
          const handoffNonce = getGithubHandoffState()
          const pendingHandoff =
            handoffNonce && !restrictedExistingUser && !isFirstUser
              ? await db
                  .selectFrom('githubAppInstallStates')
                  .select('id')
                  .where('nonce', '=', handoffNonce)
                  .where('intentKind', '=', 'handoff')
                  .where((eb) =>
                    eb.or([
                      eb('claimedAt', 'is', null),
                      ...(existingUser
                        ? [eb('claimedByUserId', '=', existingUser.id)]
                        : []),
                    ]),
                  )
                  .where('consumedAt', 'is', null)
                  .where('expiresAt', '>', new Date().toISOString())
                  .executeTakeFirst()
              : undefined
          if (
            !canAdmitGithubLogin({
              activeCompanyUser: isAllowedMember,
              firstUser: isFirstUser,
              existingMembership: Boolean(existingMembership),
              existingSuperAdmin: existingUser?.role === 'admin',
              pendingHandoff: Boolean(pendingHandoff),
            })
          ) {
            console.warn(
              `[GitHub OAuth] Login denied: ${profile.login} could not be admitted by active GitHub-user or delegated-install authorization`,
            )
            return null
          }
        }

        return {
          user: {
            name: profile.name || profile.login,
            email: profile.email,
            image: profile.avatar_url,
            emailVerified,
          },
          data: profile,
        }
      },
    },
  },
  advanced: {
    database: {
      generateId: () => nanoid(),
    },
    // Fly always appends the app's own IP to X-Forwarded-For, and Better Auth
    // >= 1.6.21 refuses multi-hop chains, so rate limiting would collapse into
    // one shared bucket. server/origin-guard.mjs sets x-upflow-client-ip to the
    // real client address behind Cloudflare (Fly-Client-IP is Cloudflare's own).
    ipAddress: {
      ipAddressHeaders: [
        'x-upflow-client-ip',
        'fly-client-ip',
        'x-forwarded-for',
      ],
    },
  },
  user: {
    modelName: 'users',
    fields: {
      createdAt: 'created_at',
      updatedAt: 'updated_at',
      emailVerified: 'email_verified',
    },
  },
  session: {
    modelName: 'sessions',
    fields: {
      createdAt: 'created_at',
      updatedAt: 'updated_at',
      expiresAt: 'expires_at',
      ipAddress: 'ip_address',
      userAgent: 'user_agent',
      userId: 'user_id',
    },
    // Do not add GitHub to accountLinking.trustedProviders. Better Auth would
    // then implicitly link an unverified GitHub email to an existing Upflow
    // account, allowing an admitted delegate to take over that account.
  },
  account: {
    modelName: 'accounts',
    // Read them back with decryptOauthToken (oauth-token.server.ts).
    encryptOAuthTokens: true,
    fields: {
      createdAt: 'created_at',
      updatedAt: 'updated_at',
      accessToken: 'access_token',
      accessTokenExpiresAt: 'access_token_expires_at',
      accountId: 'account_id',
      idToken: 'id_token',
      providerId: 'provider_id',
      refreshToken: 'refresh_token',
      refreshTokenExpiresAt: 'refresh_token_expires_at',
      userId: 'user_id',
    },
  },
  verification: {
    disableCleanup: true,
    modelName: 'verifications',
    fields: {
      createdAt: 'created_at',
      updatedAt: 'updated_at',
      expiresAt: 'expires_at',
    },
  },
  databaseHooks: {
    user: {
      create: {
        after: async (user) => {
          const promoted = await claimInitialSuperAdmin(db, user.id)
          if (promoted) {
            console.info(
              `[Bootstrap] First user ${user.id} promoted to super admin`,
            )
          }
        },
      },
    },
    session: {
      create: {
        after: async (session) => {
          await linkGithubUserToCompanyUsers(session.userId).catch((error) => {
            console.warn('[GitHub linking] post-session linking failed', {
              userId: session.userId,
              error,
            })
          })
        },
      },
    },
  },
  plugins: [
    admin({
      schema: {
        session: {
          modelName: 'sessions',
          fields: {
            banExpires: 'ban_expires',
            banReason: 'ban_reason',
            impersonatedBy: 'impersonated_by',
          },
        },
        user: {
          modelName: 'users',
          fields: {
            banExpires: 'ban_expires',
            banReason: 'ban_reason',
            impersonatedBy: 'impersonated_by',
          },
        },
      },
    }),
    organization({
      teams: { enabled: true },
      allowUserToCreateOrganization: async (user) => {
        const { role } = await db
          .selectFrom('users')
          .select(['role'])
          .where('id', '=', user.id)
          .executeTakeFirstOrThrow()
        return role === 'admin'
      },
      schema: {
        session: {
          fields: {
            activeOrganizationId: 'active_organization_id',
            activeTeamId: 'active_team_id',
          },
        },
        team: {
          modelName: 'teams',
          fields: {
            organizationId: 'organization_id',
            createdAt: 'created_at',
            updatedAt: 'updated_at',
            memberCount: 'member_count',
          },
        },
        teamMember: {
          modelName: 'team_members',
          fields: {
            teamId: 'team_id',
            userId: 'user_id',
            membershipKey: 'membership_key',
            createdAt: 'created_at',
          },
        },
        organization: {
          modelName: 'organizations',
          fields: {
            organizationId: 'organization_id',
            userId: 'user_id',
            createdAt: 'created_at',
          },
        },
        member: {
          modelName: 'members',
          fields: {
            organizationId: 'organization_id',
            userId: 'user_id',
            createdAt: 'created_at',
          },
        },
        invitation: {
          modelName: 'invitations',
          fields: {
            organizationId: 'organization_id',
            expiresAt: 'expires_at',
            createdAt: 'created_at',
            inviterId: 'inviter_id',
            teamId: 'team_id',
          },
        },
      },
    }),
  ],
})

export const getSession = async (request: Request) => {
  return await auth.api.getSession({ headers: request.headers })
}

export const safeRedirectTo = (
  redirectTo: string | null | undefined,
  fallback = '/',
): string => {
  if (
    redirectTo?.startsWith('/') &&
    !redirectTo.startsWith('//') &&
    !redirectTo.startsWith('/\\')
  ) {
    return redirectTo
  }
  return fallback
}

const loginRedirect = (request: Request): never => {
  const url = requestUrl(request)
  const redirectTo = url.pathname + url.search
  throw redirect(`/login?redirectTo=${encodeURIComponent(redirectTo)}`)
}

export const requireUser = async (request: Request) => {
  const session = await getSession(request)
  if (!session) {
    throw loginRedirect(request)
  }
  return session
}

export const requireSuperAdmin = async (request: Request) => {
  const session = await getSession(request)
  if (!session) {
    throw loginRedirect(request)
  }
  if (session.user.role !== 'admin') {
    throw redirect(href('/'))
  }
  return session
}

export interface OrgContext {
  sessionId: string
  user: NonNullable<Awaited<ReturnType<typeof getSession>>>['user']
  organization: { id: OrganizationId; name: string; slug: string }
  membership: { id: string; role: MemberRole }
}

export const requireOrgMember = async (
  request: Request,
  orgSlug: string,
): Promise<OrgContext> => {
  const session = await getSession(request)
  if (!session) {
    throw loginRedirect(request)
  }

  const result = await db
    .selectFrom('members')
    .innerJoin('organizations', 'organizations.id', 'members.organizationId')
    .select([
      'organizations.id as orgId',
      'organizations.name as orgName',
      'organizations.slug as orgSlug',
      'members.id as memberId',
      'members.role',
    ])
    .where('organizations.slug', '=', orgSlug)
    .where('members.userId', '=', session.user.id)
    .executeTakeFirst()

  if (!result) {
    const firstOrg = await getFirstOrganization(session.user.id)
    throw redirect(firstOrg ? `/${firstOrg.slug}` : '/no-org')
  }

  return {
    sessionId: session.session.id,
    user: session.user,
    organization: {
      id: result.orgId as OrganizationId,
      name: result.orgName,
      slug: result.orgSlug,
    },
    membership: {
      id: result.memberId,
      role: result.role,
    },
  }
}

export const requireOrgAdmin = (
  membership: { role: MemberRole },
  orgSlug: string,
): void => {
  if (!isOrgAdmin(membership.role)) {
    throw redirect(href('/:orgSlug/settings/repositories', { orgSlug }))
  }
}

export const getUserOrganizations = async (userId: string) => {
  return await db
    .selectFrom('members')
    .innerJoin('organizations', 'organizations.id', 'members.organizationId')
    .select([
      'organizations.id',
      'organizations.name',
      'organizations.slug',
      'members.role',
    ])
    .where('members.userId', '=', userId)
    .orderBy('members.createdAt', 'asc')
    .execute()
}

export const getFirstOrganization = async (
  userId: string,
): Promise<{ id: string; slug: string } | null> => {
  const result = await db
    .selectFrom('members')
    .innerJoin('organizations', 'organizations.id', 'members.organizationId')
    .select(['organizations.id', 'organizations.slug'])
    .where('members.userId', '=', userId)
    .orderBy('members.createdAt', 'asc')
    .executeTakeFirst()
  return result ?? null
}
