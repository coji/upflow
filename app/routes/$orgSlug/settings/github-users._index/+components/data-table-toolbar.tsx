import type { RowData, Table } from '@tanstack/react-table'
import { ExternalLinkIcon, LoaderIcon, PlusIcon, XIcon } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useFetcher, useSearchParams } from 'react-router'
import { ExternalLink } from '~/app/components/external-link'
import { SearchInput } from '~/app/components/search-input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '~/app/components/ui'
import { Avatar, AvatarFallback, AvatarImage } from '~/app/components/ui/avatar'
import { Button } from '~/app/components/ui/button'
import {
  Combobox,
  ComboboxCollection,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxTrigger,
} from '~/app/components/ui/combobox'
import type { AppTableFeatures } from '~/app/components/table-features'
import { useDataTableState } from '../+hooks/use-data-table-state'
import { m } from '~/app/paraglide/messages'

type GithubUserCandidate = { login: string; avatarUrl: string }
const EMPTY_CANDIDATES: GithubUserCandidate[] = []

interface DataTableToolbarProps<TData extends RowData> {
  table: Table<AppTableFeatures, TData>
}

export function DataTableToolbar<TData extends RowData>({
  table,
}: DataTableToolbarProps<TData>) {
  const [searchParams, setSearchParams] = useSearchParams()
  const { queries, updateQueries, isFiltered, resetFilters } =
    useDataTableState()
  const currentLoginStatus = searchParams.get('loginStatus') ?? '__all__'
  const searchFetcher = useFetcher<{
    candidates: GithubUserCandidate[]
  }>()
  const addFetcher = useFetcher()
  const [open, setOpen] = useState(false)
  const [searchValue, setSearchValue] = useState('')
  const debounceRef = useRef<ReturnType<typeof setTimeout>>(null)
  const isComposingRef = useRef(false)
  const loadRef = useRef(searchFetcher.load)
  loadRef.current = searchFetcher.load

  const debouncedSearch = useCallback((value: string) => {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    if (!value.trim()) return
    debounceRef.current = setTimeout(() => {
      loadRef.current(`?q=${encodeURIComponent(value.trim())}`)
    }, 300)
  }, [])

  useEffect(() => {
    if (!isComposingRef.current) {
      debouncedSearch(searchValue)
    }
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
  }, [searchValue, debouncedSearch])

  const existingLogins = new Set(
    table.getCoreRowModel().rows.map((row) => row.id),
  )
  const candidates = searchFetcher.data?.candidates ?? []
  const isSearching = searchFetcher.state === 'loading'
  const hasQuery = Boolean(searchValue.trim())

  const listItems = useMemo(() => {
    if (!hasQuery || isSearching) return EMPTY_CANDIDATES
    return candidates
  }, [hasQuery, isSearching, candidates])

  const handleSelect = (login: string) => {
    if (existingLogins.has(login)) return
    addFetcher.submit(
      { intent: 'add', login, displayName: login },
      { method: 'POST' },
    )
    setOpen(false)
    setSearchValue('')
  }

  return (
    <div className="flex items-center justify-between">
      <div className="flex flex-1 flex-col-reverse items-start gap-y-2 sm:flex-row sm:items-center sm:space-x-2">
        <SearchInput
          value={queries.search}
          onChange={(value) => {
            updateQueries({ search: value })
          }}
          placeholder={m.gh_users_filter_placeholder()}
          className="w-48 lg:w-64"
        />
        <Select
          value={currentLoginStatus}
          onValueChange={(value) => {
            setSearchParams(
              (prev) => {
                if (value === '__all__') {
                  prev.delete('loginStatus')
                } else {
                  prev.set('loginStatus', value)
                }
                prev.delete('page')
                return prev
              },
              { preventScrollReset: true },
            )
          }}
        >
          <SelectTrigger className="h-8 w-32">
            <SelectValue placeholder={m.gh_users_col_login_status()} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__all__">{m.common_all()}</SelectItem>
            <SelectItem value="allowed">{m.gh_users_allowed()}</SelectItem>
            <SelectItem value="denied">{m.gh_users_denied()}</SelectItem>
          </SelectContent>
        </Select>
        {isFiltered && (
          <Button
            variant="ghost"
            onClick={() => resetFilters()}
            className="h-8 px-2 lg:px-3"
          >
            {m.common_reset()}
            <XIcon className="ml-2 h-4 w-4" />
          </Button>
        )}
      </div>

      <div className="flex items-center gap-2">
        <Combobox<GithubUserCandidate>
          open={open}
          onOpenChange={setOpen}
          value={null}
          onValueChange={(user) => {
            if (user) handleSelect(user.login)
          }}
          items={listItems}
          itemToStringValue={(user) => user.login}
          itemToStringLabel={(user) => user.login}
          filter={null}
          inputValue={searchValue}
          onInputValueChange={setSearchValue}
        >
          <ComboboxTrigger
            className="[&_[data-slot=combobox-trigger-icon]]:hidden"
            render={<Button size="sm" type="button" />}
          >
            <PlusIcon className="mr-1 h-4 w-4" />
            {m.common_add()}
          </ComboboxTrigger>
          <ComboboxContent className="w-72 min-w-[18rem] p-0" align="end">
            <ComboboxInput
              placeholder={m.gh_users_search_placeholder()}
              showTrigger={false}
              className="w-full min-w-0"
              onCompositionStart={() => {
                isComposingRef.current = true
              }}
              onCompositionEnd={(event) => {
                isComposingRef.current = false
                debouncedSearch(event.currentTarget.value)
              }}
            />
            <ComboboxList>
              {isSearching ? (
                <div className="flex items-center justify-center py-6">
                  <LoaderIcon className="text-muted-foreground h-4 w-4 animate-spin" />
                </div>
              ) : !hasQuery ? (
                <div className="text-muted-foreground py-6 text-center text-sm">
                  {m.gh_users_enter_login()}
                </div>
              ) : (
                <>
                  <ComboboxEmpty>{m.gh_users_no_results()}</ComboboxEmpty>
                  <ComboboxCollection>
                    {(user) => (
                      <ComboboxItem
                        key={user.login}
                        value={user}
                        disabled={existingLogins.has(user.login)}
                        className="flex items-center justify-between"
                      >
                        <div className="flex items-center">
                          <Avatar className="mr-2 h-6 w-6">
                            <AvatarImage
                              src={user.avatarUrl}
                              alt={user.login}
                            />
                            <AvatarFallback>
                              {user.login.slice(0, 2)}
                            </AvatarFallback>
                          </Avatar>
                          <span>{user.login}</span>
                          {existingLogins.has(user.login) && (
                            <span className="text-muted-foreground ml-2 text-xs">
                              {m.gh_users_registered()}
                            </span>
                          )}
                        </div>
                        <ExternalLink
                          href={`https://github.com/${user.login}`}
                          className="text-muted-foreground hover:text-foreground ml-2 shrink-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <ExternalLinkIcon className="h-3.5 w-3.5" />
                        </ExternalLink>
                      </ComboboxItem>
                    )}
                  </ComboboxCollection>
                </>
              )}
            </ComboboxList>
          </ComboboxContent>
        </Combobox>
      </div>
    </div>
  )
}
