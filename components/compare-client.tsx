'use client'

import { useMemo, useState } from 'react'

import type { LabeledSource } from '@/lib/answer/single-pass'
import type { SearchResultItem } from '@/lib/types'
import { normalizeCiteTags } from '@/lib/utils/citation'

import type { CompareEvent } from '@/app/api/compare/route'

import { Button } from './ui/button'
import { MarkdownMessage } from './message'
import {
  citedSources,
  SourceCheckSummary,
  useSourceCheck,
  withBadges
} from './source-check'
import { SourceOrbit } from './source-orbit'

type Option = { value: string; label: string }
type Side = {
  text: string
  ttftMs?: number | null
  totalMs?: number
  error?: string
}

const EMPTY: [Side, Side] = [{ text: '' }, { text: '' }]

function pickDefaults(models: Option[]): [string, string] {
  const first =
    models.find(m => m.value === 'google:gemini-2.5-flash')?.value ??
    models[0]?.value ??
    ''
  const second =
    models.find(m => m.value === 'google:gemini-3.1-flash-lite')?.value ??
    models.find(m => m.value !== first && m.value.includes('lite'))?.value ??
    models.find(m => m.value !== first)?.value ??
    first
  return [first, second]
}

export function CompareClient({ models }: { models: Option[] }) {
  const [question, setQuestion] = useState('')
  const [picked, setPicked] = useState<[string, string]>(() =>
    pickDefaults(models)
  )
  const [sources, setSources] = useState<LabeledSource[]>([])
  const [sides, setSides] = useState<[Side, Side]>(EMPTY)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const citationMaps = useMemo<
    Record<string, Record<number, SearchResultItem>>
  >(() => Object.fromEntries(sources.map(s => [s.label, { 1: s }])), [sources])

  async function run(event: React.FormEvent) {
    event.preventDefault()
    if (running || question.trim().length < 3) return
    setRunning(true)
    setError(null)
    setSources([])
    setSides([{ text: '' }, { text: '' }])

    const update = (side: 0 | 1, patch: (s: Side) => Side) =>
      setSides(prev => {
        const next: [Side, Side] = [...prev]
        next[side] = patch(prev[side])
        return next
      })

    try {
      const res = await fetch('/api/compare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question, models: picked })
      })
      if (!res.ok || !res.body) {
        const body = await res.json().catch(() => null)
        throw new Error(body?.error ?? `Request failed (${res.status})`)
      }
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
      let buffer = ''
      while (true) {
        const { value, done } = await reader.read()
        if (done) break
        buffer += value
        const lines = buffer.split('\n')
        buffer = lines.pop() ?? ''
        for (const line of lines) {
          if (!line.trim()) continue
          const e = JSON.parse(line) as CompareEvent
          if (e.type === 'sources') setSources(e.sources)
          else if (e.type === 'delta')
            update(e.side, s => ({ ...s, text: s.text + e.text }))
          else if (e.type === 'done')
            update(e.side, s => ({
              ...s,
              ttftMs: e.ttftMs,
              totalMs: e.totalMs
            }))
          else if (e.side === null) setError(e.message)
          else update(e.side, s => ({ ...s, error: e.message }))
        }
      }
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setRunning(false)
    }
  }

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto w-full max-w-5xl px-4 pt-16 pb-12 md:px-6">
        <h1 className="font-display text-2xl md:text-4xl font-bold leading-tight">
          Two models, one search.
        </h1>
        <p className="mt-2 max-w-[60ch] text-sm md:text-base text-muted-foreground">
          Both models read the same search results, so any difference comes from
          the model. Each answer is timed and source-checked.
        </p>

        <form
          onSubmit={run}
          className="mt-6 grid gap-3 rounded-xl border bg-card p-3 md:p-4"
        >
          <label className="grid gap-1 text-sm">
            <span className="font-medium">Question</span>
            <input
              value={question}
              onChange={e => setQuestion(e.target.value)}
              placeholder="e.g. How does UPI settle payments between banks?"
              maxLength={500}
              required
              minLength={3}
              className="h-10 rounded-md border bg-background px-3 text-base md:text-sm"
            />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            {([0, 1] as const).map(i => (
              <label key={i} className="grid gap-1 text-sm">
                <span className="font-medium">Model {i ? 'B' : 'A'}</span>
                <select
                  value={picked[i]}
                  onChange={e =>
                    setPicked(p => {
                      const next: [string, string] = [...p]
                      next[i] = e.target.value
                      return next
                    })
                  }
                  className="h-10 rounded-md border bg-background px-2 text-sm"
                >
                  {models.map(m => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          <Button
            type="submit"
            disabled={running || models.length === 0}
            className="w-full sm:w-fit bg-signal text-background hover:bg-signal/90"
          >
            {running ? 'Comparing…' : 'Compare answers'}
          </Button>
          {models.length === 0 && (
            <p className="text-sm text-verdict-bad">
              No models are configured on this server.
            </p>
          )}
        </form>

        {error && (
          <p role="alert" className="mt-4 text-sm text-verdict-bad">
            {error}
          </p>
        )}

        {sources.length > 0 && (
          <div className="mt-8 grid gap-6 md:grid-cols-2">
            {([0, 1] as const).map(i => (
              <AnswerColumn
                key={i}
                label={
                  models.find(m => m.value === picked[i])?.label ?? picked[i]
                }
                side={sides[i]}
                citationMaps={citationMaps}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

function AnswerColumn({
  label,
  side,
  citationMaps
}: {
  label: string
  side: Side
  citationMaps: Record<string, Record<number, SearchResultItem>>
}) {
  const content = normalizeCiteTags(side.text)
  const done = side.totalMs !== undefined
  const check = useSourceCheck(content, citationMaps, done)
  const orbit = useMemo(
    () => citedSources(check.claims, citationMaps, check.verdicts),
    [check.claims, citationMaps, check.verdicts]
  )
  const rendered =
    check.status === 'done'
      ? withBadges(content, check.claims, check.verdicts)
      : content

  return (
    <section
      aria-label={label}
      className="min-w-0 rounded-xl border bg-card p-4 flex flex-col gap-3"
    >
      <header className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 className="font-display text-base font-bold">{label}</h2>
        <p className="text-xs text-muted-foreground tabular-nums">
          {done
            ? `First token ${side.ttftMs ?? 'n/a'} ms, finished in ${((side.totalMs ?? 0) / 1000).toFixed(1)} s`
            : side.error
              ? ''
              : 'Answering…'}
        </p>
      </header>
      {orbit.length > 0 && (
        <SourceOrbit
          sources={orbit}
          className="max-w-[240px] mx-auto w-full"
          caption={`${orbit.length} cited ${orbit.length === 1 ? 'source' : 'sources'}`}
        />
      )}
      {side.error ? (
        <p role="alert" className="text-sm text-verdict-bad">
          {side.error}
        </p>
      ) : (
        <MarkdownMessage message={rendered} citationMaps={citationMaps} />
      )}
      <SourceCheckSummary status={check.status} verdicts={check.verdicts} />
    </section>
  )
}
