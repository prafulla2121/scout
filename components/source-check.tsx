'use client'

import { useEffect, useMemo, useState } from 'react'

import {
  IconAlertTriangle,
  IconCircleCheck,
  IconCircleDashed,
  IconCircleHalf2
} from '@tabler/icons-react'

import {
  type Claim,
  claimsToInputs,
  extractClaims,
  type Verdict
} from '@/lib/source-check/claims'
import type { SearchResultItem } from '@/lib/types'
import { resolveCitation } from '@/lib/utils/citation'

import type { OrbitSource } from './source-orbit'

type CitationMaps = Record<string, Record<number, SearchResultItem>>

export const BADGE_PREFIX = '#sc-'

const LABELS: Record<Verdict, string> = {
  supported: 'Backed by its source',
  partial: 'Partly backed by its source',
  unsupported: 'Not backed by its source',
  uncited: 'No source cited',
  unchecked: 'Not checked'
}

/** Check an answer's sentences once streaming has finished. */
export function useSourceCheck(
  content: string,
  citationMaps: CitationMaps | undefined,
  enabled: boolean
) {
  const claims = useMemo(() => extractClaims(content), [content])
  const [state, setState] = useState<{
    key: string
    status: 'idle' | 'checking' | 'done' | 'error'
    verdicts: Verdict[]
  }>({ key: '', status: 'idle', verdicts: [] })

  const inputs = useMemo(
    () => claimsToInputs(claims, citationMaps ?? {}),
    [claims, citationMaps]
  )
  const hasCited = inputs.some(i => i.sources.length > 0)

  useEffect(() => {
    if (!enabled || !hasCited || state.key === content) return
    const controller = new AbortController()
    setState({ key: content, status: 'checking', verdicts: [] })
    fetch('/api/source-check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        claims: inputs.map(i => ({
          text: i.text,
          sources: i.sources.map(s => ({
            ...s,
            content: s.content.slice(0, 8000)
          }))
        }))
      }),
      signal: controller.signal
    })
      .then(async res => {
        if (!res.ok) throw new Error(String(res.status))
        const body = (await res.json()) as { verdicts: Verdict[] }
        setState({ key: content, status: 'done', verdicts: body.verdicts })
      })
      .catch(error => {
        if (controller.signal.aborted) return
        console.warn('[source-check]', error)
        setState({ key: content, status: 'error', verdicts: [] })
      })
    return () => controller.abort()
    // state.key guards the re-run; inputs follow content.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, hasCited, content])

  return { claims, ...state, hasCited }
}

/** Insert a badge link after every checked sentence. */
export function withBadges(
  content: string,
  claims: Claim[],
  verdicts: Verdict[]
): string {
  if (verdicts.length !== claims.length) return content
  let out = content
  for (let i = claims.length - 1; i >= 0; i--) {
    const v = verdicts[i]
    if (v === 'unchecked') continue
    out = `${out.slice(0, claims[i].end)} [${v}](${BADGE_PREFIX}${v})${out.slice(claims[i].end)}`
  }
  return out
}

/** Cited sources, each marked with how the sentences citing it fared. */
export function citedSources(
  claims: Claim[],
  citationMaps: CitationMaps | undefined,
  verdicts: Verdict[]
): OrbitSource[] {
  const byUrl = new Map<string, OrbitSource & { seen: Verdict[] }>()
  claims.forEach((claim, i) => {
    for (const ref of claim.citations) {
      const source = resolveCitation(citationMaps ?? {}, ref.id, ref.num)
      if (!source) continue
      const entry = byUrl.get(source.url) ?? {
        url: source.url,
        title: source.title,
        seen: []
      }
      if (verdicts[i]) entry.seen.push(verdicts[i])
      byUrl.set(source.url, entry)
    }
  })
  return [...byUrl.values()].map(({ seen, ...source }) => ({
    ...source,
    verdict: !seen.length
      ? undefined
      : seen.includes('unsupported')
        ? 'unsupported'
        : seen.every(v => v === 'supported')
          ? 'supported'
          : seen.some(v => v === 'supported' || v === 'partial')
            ? 'partial'
            : undefined
  }))
}

export function SourceCheckBadge({ verdict }: { verdict: Verdict }) {
  const Icon =
    verdict === 'supported'
      ? IconCircleCheck
      : verdict === 'partial'
        ? IconCircleHalf2
        : verdict === 'unsupported'
          ? IconAlertTriangle
          : IconCircleDashed
  return (
    <span
      role="img"
      aria-label={`Source check: ${LABELS[verdict]}`}
      title={`Source check: ${LABELS[verdict]}`}
      className={
        'inline-flex align-[-0.15em] mx-0.5 ' +
        (verdict === 'supported' || verdict === 'partial'
          ? 'text-signal'
          : verdict === 'unsupported'
            ? 'text-verdict-bad'
            : 'text-muted-foreground/70')
      }
    >
      <Icon className="size-[1em]" stroke={2} />
    </span>
  )
}

export function SourceCheckSummary({
  status,
  verdicts
}: {
  status: 'idle' | 'checking' | 'done' | 'error'
  verdicts: Verdict[]
}) {
  if (status === 'idle') return null
  if (status === 'checking') {
    return (
      <p className="text-xs text-muted-foreground" aria-live="polite">
        Checking each sentence against its source…
      </p>
    )
  }
  if (status === 'error') {
    return (
      <p className="text-xs text-muted-foreground" aria-live="polite">
        Source check is unavailable right now (free judge quota may be used up).
      </p>
    )
  }
  const checked = verdicts.filter(v => v !== 'unchecked')
  const supported = checked.filter(v => v === 'supported').length
  return (
    <p
      className="text-xs text-muted-foreground flex items-center gap-2"
      aria-live="polite"
    >
      <span
        className="h-1.5 w-20 rounded-full bg-muted overflow-hidden"
        aria-hidden
      >
        <span
          className="block h-full bg-signal"
          style={{
            width: `${checked.length ? (100 * supported) / checked.length : 0}%`
          }}
        />
      </span>
      Source check: {supported} of {checked.length} sentences are backed by the
      source they cite.
    </p>
  )
}
