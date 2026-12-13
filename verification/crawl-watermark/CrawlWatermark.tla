---------------------------- MODULE CrawlWatermark ----------------------------
(***************************************************************************)
(* A model of how the crawl job keeps githubRawData in step with GitHub    *)
(* for one repository, and of the scan watermark that bounds full sweeps.  *)
(*                                                                         *)
(* Promise checked (Converged): once PRs stop changing, webhooks are       *)
(* delivered and one hourly sweep has finished after that, every PR's row  *)
(* in githubRawData holds GitHub's latest version of that PR.              *)
(*                                                                         *)
(* Every action names the code it stands for.  See .agents/skills/       *)
(* verify-crawl-watermark/SKILL.md for the coverage table and the commit *)
(* at which this was last confirmed.                                      *)
(***************************************************************************)
EXTENDS Integers, FiniteSets

CONSTANTS
    PRs,                  \* PR numbers in the one repository
    MaxTime,              \* last GitHub second the model reaches
    MaxUpdates,           \* PR updates on GitHub before things go quiet
    MaxFails,             \* fetch-pr steps that fail (network, 5xx)
    MaxHourly,            \* hourly triggers before things go quiet
    Workers,              \* durably worker processes on data/durably.db (each runs one run)
    \* --- switches that mirror a choice in the code (see check.sh) ---
    StopInclusive,        \* fetcher.ts pullrequestList: stop when node.updatedAt <= stopBefore
    AdvanceNeedsAllSaved, \* scan-watermark.ts: no advance unless every listed PR was saved
    AdvanceNeedsFullList, \* scan-watermark.ts: no advance when the PR list had gaps
    TargetedNeverAdvances,\* scan-watermark.ts: a targeted (webhook) fetch never advances
    SaveRule,             \* store.server.ts savePrData: when a save lands.  "unchanged": only if
                          \* the row's fetchedAt is still the one read before the GitHub
                          \* reads.  "fetchedAt": only if the fetchedAt taken before the
                          \* reads is not older than the row's (the rule before this one).
                          \* "none": always.
    CapAtListTime,        \* scan-watermark.ts: watermark stays before the second of the list read
    \* --- switches for conditions outside the code ---
    SameSecondUpdates,    \* a PR can change in the same GitHub second as a PR list read
    ClockAhead,           \* the server clock runs ahead of GitHub's by more than
                          \* SCAN_WATERMARK_CLOCK_MARGIN_MS
    WithRepoAdd,          \* the repository is added while things run (repositories.add crawl)
    WithPageRefresh,      \* someone presses refresh on a PR page ($pull/index.tsx), once
    PartialListing        \* GitHub returns a list page with null nodes (GraphQL partial error)

None == -1                \* repositories.scanWatermark IS NULL -> FETCH_ALL_SENTINEL
\* "org": crawlConcurrencyKey(org), "repo": crawlRepoConcurrencyKey(org, repo).
\* "page": the PR page refresh action, which runs in the request, outside durably.
Keys == {"org", "repo", "page"}
CrawlKeys == {"org", "repo"}
NoPend == [kind |-> "none", tgt |-> 0]
NoRun == [kind |-> "none", tgt |-> 0, phase |-> "none", inc |-> FALSE, wm |-> None,
          listed |-> {}, todo |-> {}, cur |-> 0, fa |-> 0, rv |-> 0,
          saved |-> {}, q |-> FALSE, full |-> TRUE, ls |-> 0, tok |-> 0]

VARIABLES
    now,        \* GitHub clock, whole seconds (updatedAt has second resolution)
    ghVer,      \* GitHub: current version of each PR
    ghUpd,      \* GitHub: updatedAt of each PR
    raw,        \* githubRawData row: [ver, fa] (ver 0 = no row, fa = fetchedAt; 0 = no row)
    seen,       \* highest version ever written to each row (for RawNeverGoesBack)
    watermark,  \* repositories.scanWatermark
    fclock,     \* new Date() taken before the reads, for the "fetchedAt" rule only
    listSec,    \* GitHub second of the latest PR list read (for SameSecondUpdates)
    hooks,      \* pull_request webhooks sent by GitHub, not yet handled
    pend,       \* durably: the one pending crawl run per concurrency key
    lease,      \* durably: the running crawl run per concurrency key
    repoAdded,  \* the repository row exists in the tenant DB
    quiet,      \* no more PR updates will happen
    finalDone,  \* an org sweep that started after quiet finished with no failed
                \* fetch and a complete PR list from GitHub
    updates, fails, hourly, pages

vars == <<now, ghVer, ghUpd, raw, seen, watermark, fclock, listSec, hooks, pend, lease,
          repoAdded, quiet, finalDone, updates, fails, hourly, pages>>

Max(S) == CHOOSE x \in S : \A y \in S : y <= x

Init ==
    /\ now = 0
    /\ ghVer = [p \in PRs |-> 1]
    /\ ghUpd = [p \in PRs |-> 0]
    /\ raw = [p \in PRs |-> [ver |-> 0, fa |-> 0]]
    /\ seen = [p \in PRs |-> 0]
    /\ watermark = None
    /\ fclock = 0
    /\ listSec = -1
    /\ hooks = {}
    /\ pend = [k \in Keys |-> NoPend]
    /\ lease = [k \in Keys |-> NoRun]
    /\ repoAdded = ~WithRepoAdd
    /\ quiet = FALSE
    /\ finalDone = FALSE
    /\ updates = 0 /\ fails = 0 /\ hourly = 0 /\ pages = 0

(* durably trigger with a concurrencyKey (node_modules/@coji/durably 0.16.1,  *)
(* docs/llms.md "With coalesce"): when a pending run exists for the key, a    *)
(* trigger with coalesce returns it and drops its own input; one without      *)
(* coalesce throws ConflictError, which the caller logs.  Either way nothing  *)
(* new is queued.  Otherwise a new pending run is created, even while a run   *)
(* with the key is leased.                                                    *)
Trigger(k, kind, tgt) ==
    IF pend[k].kind # "none"
    THEN UNCHANGED pend
    ELSE pend' = [pend EXCEPT ![k] = [kind |-> kind, tgt |-> tgt]]

Run(k) == lease[k]
Set(k, r) == lease' = [lease EXCEPT ![k] = r]

---------------------------------------------------------------------------
(* The world *)

Tick == now < MaxTime /\ now' = now + 1
        /\ UNCHANGED <<ghVer, ghUpd, raw, seen, watermark, fclock, listSec, hooks, pend, lease,
                       repoAdded, quiet, finalDone, updates, fails, hourly, pages>>

\* Someone pushes, reviews or comments: GitHub bumps updatedAt and sends a webhook.
PrUpdated(p) ==
    /\ ~quiet /\ updates < MaxUpdates
    /\ SameSecondUpdates \/ now > listSec
    /\ ghVer' = [ghVer EXCEPT ![p] = @ + 1]
    /\ ghUpd' = [ghUpd EXCEPT ![p] = now]
    /\ hooks' = hooks \cup {p}
    /\ updates' = updates + 1
    /\ UNCHANGED <<now, raw, seen, watermark, fclock, listSec, pend, lease, repoAdded, quiet,
                   finalDone, fails, hourly, pages>>

GoQuiet == ~quiet /\ quiet' = TRUE
        /\ UNCHANGED <<now, ghVer, ghUpd, raw, seen, watermark, fclock, listSec, hooks, pend, lease,
                       repoAdded, finalDone, updates, fails, hourly, pages>>

---------------------------------------------------------------------------
(* Triggers *)

\* github-webhook/pull.server.ts: crawl {repositoryId, prNumbers:[p]} on
\* crawlConcurrencyKey, coalesce 'skip'.  No tenant repository -> dropped.
WebhookHandled(p) ==
    /\ p \in hooks
    /\ hooks' = hooks \ {p}
    /\ IF repoAdded THEN Trigger("org", "target", p) ELSE UNCHANGED pend
    /\ UNCHANGED <<now, ghVer, ghUpd, raw, seen, watermark, fclock, listSec, lease, repoAdded,
                   quiet, finalDone, updates, fails, hourly, pages>>

\* job-scheduler.ts: crawl {refresh:false} on crawlConcurrencyKey, no coalesce.
HourlyTrigger ==
    /\ \/ ~quiet /\ hourly < MaxHourly /\ hourly' = hourly + 1
       \/ quiet /\ ~finalDone /\ UNCHANGED hourly
    /\ Trigger("org", "sweep", 0)
    /\ UNCHANGED <<now, ghVer, ghUpd, raw, seen, watermark, fclock, listSec, hooks, lease,
                   repoAdded, quiet, finalDone, updates, fails, pages>>

\* repositories.add/index.tsx: insert the repository, then crawl {repositoryId}
\* on crawlRepoConcurrencyKey, coalesce 'skip'.  A sweep, not a targeted fetch.
RepoAdded ==
    /\ WithRepoAdd /\ ~repoAdded
    /\ repoAdded' = TRUE
    /\ Trigger("repo", "sweep", 0)
    /\ UNCHANGED <<now, ghVer, ghUpd, raw, seen, watermark, fclock, listSec, hooks, lease,
                   quiet, finalDone, updates, fails, hourly, pages>>

\* $pull/index.tsx 'refresh': fetchAndSavePr in the request handler, the same
\* steps as a crawl's fetch-pr.  A refused save shows a message and saves
\* nothing.  The process trigger after it is outside this model.  Never
\* touches the watermark.
PageRefresh(p) ==
    /\ WithPageRefresh /\ repoAdded /\ pages < 1
    /\ lease["page"].phase = "none"
    /\ pages' = pages + 1
    /\ Set("page", [NoRun EXCEPT !.kind = "page", !.tgt = p, !.inc = TRUE, !.todo = {p},
                                 !.phase = "pick"])
    /\ UNCHANGED <<now, ghVer, ghUpd, raw, seen, watermark, fclock, listSec, hooks, pend,
                   repoAdded, quiet, finalDone, updates, fails, hourly>>

---------------------------------------------------------------------------
(* One crawl run, crawl.server.ts createCrawlJob, with the per-repository *)
(* steps in crawl-repository.server.ts.  The "page" lane reuses         *)
(* fetch steps PrFetchBegins .. PrSaved and ends with no watermark write. *)

Others == <<now, ghVer, ghUpd, hooks, repoAdded, quiet, updates, hourly, pages>>

\* A durably worker leases the pending run.  Each worker runs one run at a time
\* (maxConcurrentRuns defaults to 1; durably.server.ts does not set it), and
\* durably.init() starts one worker in every process that imports durably.server.ts.
\* getOrganization() runs first and reads organization.repositories and
\* repo.scanWatermark.
CrawlStarts(k) ==
    /\ k \in CrawlKeys
    /\ Run(k).phase = "none" /\ pend[k].kind # "none"
    /\ Cardinality({j \in CrawlKeys : lease[j].phase # "none"}) < Workers
    /\ LET inc == (k = "repo") \/ repoAdded
       IN Set(k, [NoRun EXCEPT !.kind = pend[k].kind, !.tgt = pend[k].tgt, !.ls = now,
                     !.inc = inc, !.wm = watermark, !.q = quiet,
                     !.todo = IF pend[k].kind = "target" THEN {pend[k].tgt} ELSE {},
                     !.listed = IF pend[k].kind = "target" /\ ~TargetedNeverAdvances
                                THEN {<<pend[k].tgt, ghUpd[pend[k].tgt]>>} ELSE {},
                     !.phase = IF ~inc THEN "done"
                               ELSE IF pend[k].kind = "sweep" THEN "list" ELSE "pick"])
    /\ pend' = [pend EXCEPT ![k] = NoPend]
    /\ UNCHANGED <<raw, seen, watermark, fclock, listSec, finalDone, fails>> /\ UNCHANGED Others

\* step fetch-prs: fetcher.pullrequestList(stopBefore), UPDATED_AT DESC,
\* paging stops at the first node with updatedAt <= stopBefore.
\* With PartialListing, GitHub can leave PRs out of the list (a GraphQL partial
\* error with null nodes, after paginateGraphQLWithStatus has read the page
\* again); full records whether the list came back whole (listComplete).
\* Gaps happen only before things go quiet: GitHub returns the whole list
\* again at some point.  Without that bound the sweeps after quiet could go on
\* forever, and so could the model.
Listed(w, p) == w = None \/ (IF StopInclusive THEN ghUpd[p] > w ELSE ghUpd[p] >= w)
PrListFetched(k) ==
    /\ Run(k).phase = "list"
    /\ LET L == {p \in PRs : Listed(Run(k).wm, p)}
       IN \E S \in (IF PartialListing /\ ~quiet THEN SUBSET L ELSE {L}) :
            Set(k, [Run(k) EXCEPT !.listed = {<<p, ghUpd[p]>> : p \in S},
                                  !.todo = S, !.full = (S = L), !.ls = now,
                                  !.phase = "pick"])
    /\ listSec' = now
    /\ UNCHANGED <<raw, seen, watermark, fclock, pend, finalDone, fails>> /\ UNCHANGED Others

\* step fetch-pr:<repo>:#<n> begins.  fetch-and-save-pr.ts fetchAndSavePr:
\* store.getFetchedAt(n) before the first GitHub request (tok).  fa is the
\* fetchedAt the "fetchedAt" rule took at this point (new Date()); the other
\* rules take no time here, and fclock stays put to keep the state space small.
PrFetchBegins(k) ==
    /\ Run(k).phase = "pick" /\ Run(k).todo # {}
    /\ LET old == SaveRule = "fetchedAt" IN
       /\ \E p \in Run(k).todo :
            Set(k, [Run(k) EXCEPT !.cur = p, !.todo = @ \ {p},
                                  !.fa = IF old THEN fclock + 1 ELSE 0,
                                  !.tok = raw[p].fa, !.phase = "read"])
       /\ fclock' = IF old THEN fclock + 1 ELSE fclock
    /\ UNCHANGED <<raw, seen, watermark, listSec, pend, finalDone, fails>> /\ UNCHANGED Others

\* the Promise.all of pullrequest/commits/comments/reviews/timelineItems/files.
\* One step: the model does not split the six requests.  Under "unchanged"
\* that is safe, because every request starts after tok was read; the
\* "fetchedAt" rule would need the split to show all its failures.
PrDetailsRead(k) ==
    /\ Run(k).phase = "read"
    /\ Set(k, [Run(k) EXCEPT !.rv = ghVer[Run(k).cur], !.phase = "save"])
    /\ UNCHANGED <<raw, seen, watermark, fclock, listSec, pend, finalDone, fails>> /\ UNCHANGED Others

\* a read throws: the step returns {saved:false}
PrDetailsFail(k) ==
    /\ Run(k).phase = "read" /\ fails < MaxFails
    /\ fails' = fails + 1
    /\ Set(k, [Run(k) EXCEPT !.phase = "pick"])
    /\ UNCHANGED <<raw, seen, watermark, fclock, listSec, pend, finalDone>> /\ UNCHANGED Others

\* store.savePrData.  "unchanged": INSERT ... ON CONFLICT DO UPDATE WHERE
\* githubRawData.fetchedAt = tok (DO NOTHING when tok is "no row"), with a new
\* fetchedAt later than tok (nextFetchedAt).  Only equality with tok matters
\* under this rule, so the model counts writes per row instead of keeping a
\* clock.  A refused save makes the step return
\* {saved:false}.  "fetchedAt": the old WHERE excluded.fetchedAt >=
\* githubRawData.fetchedAt, and the step returned {saved:true} either way.
PrSaved(k) ==
    /\ Run(k).phase = "save"
    /\ LET r == Run(k)
           ok == CASE SaveRule = "unchanged" -> raw[r.cur].fa = r.tok
                   [] SaveRule = "fetchedAt" -> r.fa >= raw[r.cur].fa
                   [] OTHER -> TRUE
           fa == IF SaveRule = "unchanged" THEN raw[r.cur].fa + 1 ELSE r.fa
       IN /\ IF ok
             THEN /\ raw' = [raw EXCEPT ![r.cur] = [ver |-> r.rv, fa |-> fa]]
                  /\ seen' = [seen EXCEPT ![r.cur] = IF r.rv > @ THEN r.rv ELSE @]
             ELSE UNCHANGED <<raw, seen>>
          /\ Set(k, [r EXCEPT !.saved = IF ok \/ SaveRule # "unchanged"
                                         THEN @ \cup {r.cur} ELSE @,
                              !.phase = "pick"])
    /\ UNCHANGED <<watermark, fclock, listSec, pend, finalDone, fails>> /\ UNCHANGED Others

\* computeAdvancedScanWatermark + step advance-scan-watermark (store.setScanWatermark,
\* an unconditional UPDATE).  Targeted fetches have no updatedAt, so never advance.
\* The cap is listStartedAt - SCAN_WATERMARK_CLOCK_MARGIN_MS.  One model second
\* stands for the margin: the cap is the second before the list read, or the
\* second of the read itself when the server clock runs ahead (ClockAhead).
\* A cap of -1 equals None: the next sweep lists every PR.
Cap(r) == IF ClockAhead THEN r.ls ELSE r.ls - 1
NewWatermark(r) ==
    LET m == Max({e[2] : e \in r.listed})
    IN IF CapAtListTime /\ m > Cap(r) THEN Cap(r) ELSE m
AllSaved(r) == \A e \in r.listed : e[1] \in r.saved
WatermarkStep(k) ==
    /\ Run(k).phase = "pick" /\ Run(k).todo = {}
    /\ LET r == Run(k) IN
       /\ IF (r.kind = "sweep" \/ (r.kind = "target" /\ ~TargetedNeverAdvances))
             /\ r.listed # {} /\ (AdvanceNeedsAllSaved => AllSaved(r))
             /\ (AdvanceNeedsFullList => r.full)
          THEN watermark' = NewWatermark(r)
          ELSE UNCHANGED watermark
       /\ Set(k, [r EXCEPT !.phase = "done"])
    /\ UNCHANGED <<raw, seen, fclock, listSec, pend, finalDone, fails>> /\ UNCHANGED Others

\* the run completes (trigger-process is outside this model) and releases the key
CrawlEnds(k) ==
    /\ Run(k).phase = "done"
    /\ LET r == Run(k) IN
       finalDone' = (finalDone \/ (k = "org" /\ r.kind = "sweep" /\ r.q /\ r.inc
                                    /\ r.full /\ AllSaved(r)))
    /\ Set(k, NoRun)
    /\ UNCHANGED <<raw, seen, watermark, fclock, listSec, pend, fails>> /\ UNCHANGED Others

---------------------------------------------------------------------------

Settled ==
    /\ quiet /\ finalDone /\ repoAdded /\ hooks = {}
    /\ \A k \in Keys : pend[k].kind = "none" /\ lease[k].phase = "none"

\* End state: nothing left to happen.
AllQuiet == Settled /\ UNCHANGED vars

Next ==
    \/ Tick \/ GoQuiet \/ HourlyTrigger \/ RepoAdded
    \/ \E p \in PRs : PrUpdated(p) \/ WebhookHandled(p) \/ PageRefresh(p)
    \/ \E k \in Keys : \/ CrawlStarts(k) \/ PrListFetched(k) \/ PrFetchBegins(k)
                       \/ PrDetailsRead(k) \/ PrDetailsFail(k) \/ PrSaved(k)
                       \/ WatermarkStep(k) \/ CrawlEnds(k)
    \/ AllQuiet

Spec == Init /\ [][Next]_vars

---------------------------------------------------------------------------
(* Rules *)

\* Harm if broken: the dashboard keeps an old version of a PR until someone
\* touches that PR again, because no later sweep lists it.
Converged == Settled => \A p \in PRs : raw[p].ver = ghVer[p]

\* Harm if broken: a newer copy of a PR is replaced by an older one.
RawNeverGoesBack == \A p \in PRs : raw[p].ver >= seen[p]

TypeOK ==
    /\ watermark \in {None} \cup (0..MaxTime)
    /\ \A k \in Keys : lease[k].phase \in {"none", "list", "pick", "read", "save", "done"}
=============================================================================
