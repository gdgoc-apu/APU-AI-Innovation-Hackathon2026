import { useEffect, useRef, useState } from 'react'
import {
  searchInstitutions,
  type InstitutionMatches,
} from '../../../../shared/portal/institutions.ts'
import { offerAddInstitution } from '../../../../shared/portal/field-rules.ts'
import { describeError } from '../http'
import {
  addInstitution,
  forgetInstitutions,
  readInstitutions,
} from '../institutionApi'
import { PortalButton, inputStyle } from './PortalUI'

const empty: InstitutionMatches = { total: 0, names: [] }

/**
 * Type-to-search field over the institution catalogue. The chosen name is the value; typing only
 * filters the suggestions.
 */
export function InstitutionPicker({
  id,
  label,
  value,
  onChange,
  token,
  hint,
  lockedReason,
}: {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  token: string
  hint?: string
  /** Why the control is read-only; the value still shows, it just cannot be searched or changed. */
  lockedReason?: string
}) {
  const [names, setNames] = useState<string[] | null>(null)
  const [failure, setFailure] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const [adding, setAdding] = useState(false)
  const [addFailure, setAddFailure] = useState('')
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (lockedReason !== undefined) return
    let cancelled = false
    readInstitutions(token).then(
      (list) => {
        if (cancelled) return
        setNames(list)
        setFailure('')
      },
      (error: unknown) => {
        if (!cancelled) setFailure(describeError(error))
      },
    )
    return () => {
      cancelled = true
    }
  }, [token, attempt, lockedReason])

  const locked = lockedReason !== undefined
  const matches = names ? searchInstitutions(names, query) : empty
  const listId = `${id}-suggestions`
  const hintId = `${id}-hint`
  const optionId = (index: number) => `${id}-suggestion-${index}`

  const typed = query.trim().replace(/\s+/g, ' ')
  const addable = offerAddInstitution(query, matches)

  function choose(name: string) {
    onChange(name)
    setQuery('')
    setOpen(false)
    setActive(0)
    setAddFailure('')
  }

  async function addTyped() {
    if (adding) return
    setAdding(true)
    setAddFailure('')
    try {
      const name = await addInstitution(token, typed)
      setNames((current) =>
        current === null || current.includes(name)
          ? current
          : [...current, name].sort((left, right) =>
              left.localeCompare(right, 'en'),
            ),
      )
      choose(name)
    } catch (error) {
      setAddFailure(describeError(error))
    } finally {
      setAdding(false)
    }
  }

  function retry() {
    forgetInstitutions()
    setFailure('')
    setNames(null)
    setAttempt((current) => current + 1)
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (!open) {
        setOpen(true)
        return
      }
      const step = event.key === 'ArrowDown' ? 1 : -1
      const count = matches.names.length
      if (count > 0) setActive((current) => (current + step + count) % count)
      return
    }
    if (event.key === 'Enter' && open && addable) {
      event.preventDefault()
      void addTyped()
      return
    }
    if (event.key === 'Enter' && open && matches.names[active]) {
      event.preventDefault()
      choose(matches.names[active])
      return
    }
    if (event.key === 'Escape' && open) {
      event.preventDefault()
      setOpen(false)
      setQuery('')
    }
  }

  if (locked)
    return (
      <div className="space-y-1">
        <label className="block text-sm font-medium" htmlFor={id}>
          {label}
        </label>
        <input
          id={id}
          name={id}
          className={`${inputStyle} opacity-70`}
          value={value}
          readOnly
          disabled
          aria-describedby={`${id}-locked`}
        />
        <span id={`${id}-locked`} className="block text-sm text-ink/60">
          {lockedReason}
        </span>
      </div>
    )

  if (failure)
    return (
      <div className="space-y-2">
        <p className="text-sm font-medium">{label}</p>
        <p className="rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-800">
          {failure}
        </p>
        <PortalButton type="button" variant="secondary" onClick={retry}>
          Try again
        </PortalButton>
      </div>
    )

  const loading = names === null

  return (
    <div className="relative space-y-1">
      <label className="block text-sm font-medium" htmlFor={id}>
        {label}
      </label>
      <input
        ref={input}
        id={id}
        name={id}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={
          open && matches.names[active] ? optionId(active) : undefined
        }
        aria-describedby={hint ? hintId : undefined}
        autoComplete="off"
        className={inputStyle}
        placeholder={loading ? 'Loading institutions…' : 'Start typing…'}
        disabled={loading}
        value={open ? query : value}
        onChange={(event) => {
          setQuery(event.target.value)
          setOpen(true)
          setActive(0)
        }}
        onFocus={(event) => {
          setQuery(value)
          setOpen(true)
          setActive(0)
          event.target.select()
        }}
        onBlur={() => setOpen(false)}
        onKeyDown={handleKeyDown}
      />
      {addFailure !== '' && !open && (
        <p role="alert" className="text-sm text-red-700">
          {addFailure}
        </p>
      )}
      {hint && (
        <span id={hintId} className="block text-sm text-ink/60">
          {hint}
        </span>
      )}
      {open && !loading && (
        <div className="absolute z-20 mt-1 w-full overflow-hidden rounded-xl border border-ink/15 bg-canvas shadow-lg">
          <p className="border-b border-ink/10 px-3 py-2 text-xs text-ink/60">
            {matches.names.length < matches.total
              ? `Showing ${matches.names.length} of ${matches.total} matches`
              : `${matches.total} ${matches.total === 1 ? 'institution' : 'institutions'}`}
          </p>
          <ul
            id={listId}
            role="listbox"
            aria-label={label}
            className="max-h-64 overflow-y-auto"
          >
            {matches.names.map((name, index) => (
              <li
                key={name}
                id={optionId(index)}
                role="option"
                aria-selected={name === value}
                className={`cursor-pointer px-3 py-2 text-sm ${
                  index === active ? 'bg-ink/10' : ''
                }`}
                onMouseDown={(event) => event.preventDefault()}
                onMouseEnter={() => setActive(index)}
                onClick={() => choose(name)}
              >
                {name}
              </li>
            ))}
          </ul>
          {matches.names.length === 0 && (
            <div className="space-y-2 px-3 py-3">
              <p className="text-sm text-ink/60">
                No institution matches “{query}”.
              </p>
              {addable && (
                <button
                  type="button"
                  className="rounded-lg border border-ink/20 px-3 py-1.5 text-sm font-medium disabled:opacity-60"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => void addTyped()}
                  disabled={adding}
                >
                  {adding ? 'Adding…' : `Add “${typed}” to the list`}
                </button>
              )}
              {addFailure !== '' && (
                <p role="alert" className="text-sm text-red-700">
                  {addFailure}
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
