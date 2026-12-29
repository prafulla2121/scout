#!/usr/bin/env bun
/**
 * Scout eval: answer 30 questions with live search, then measure
 * - the share of answer sentences their cited source supports (source check)
 * - time to first token (TTFT) of the answer stream
 *
 *   bun run eval:source-check
 *   bun run eval:source-check -- --model google:gemini-2.5-flash --limit 5
 *
 * Results are written after every question, and a rerun skips questions
 * already in the results file, so a run cut off by a free-tier daily quota
 * can be finished later with the same command.
 */
import { config as dotenvConfig } from 'dotenv'

dotenvConfig({ path: '.env.local' })

import { existsSync, readFileSync, writeFileSync } from 'node:fs'

import {
  searchSources,
  sourcesToCitationMaps,
  streamSinglePassAnswer
} from '@/lib/answer/single-pass'
import {
  claimsToInputs,
  extractClaims,
  judgeClaims,
  pickJudgeModel,
  summarizeVerdicts,
  type Verdict
} from '@/lib/source-check'
import { normalizeCiteTags } from '@/lib/utils/citation'

import calibration from './datasets/judge-calibration.json'
import questions from './datasets/scout-questions.json'

type Row = {
  id: string
  topic: string
  model: string
  judge: string
  ttftMs: number
  totalMs: number
  sources: number
  verdicts: Verdict[]
  answer: string
}

function arg(name: string, fallback?: string) {
  const i = process.argv.indexOf(`--${name}`)
  return i > -1 ? process.argv[i + 1] : fallback
}

const model = arg(
  'model',
  process.env.SCOUT_DEFAULT_MODEL || 'google:gemini-2.5-flash'
)!
const judge = arg('judge', pickJudgeModel() ?? undefined)
const limit = Number(arg('limit', String(questions.length)))
const out = arg('out', 'evals/results/source-check.json')!

if (!judge)
  throw new Error('No judge model: set a provider key or SOURCE_CHECK_MODEL')

const rows: Row[] = existsSync(out) ? JSON.parse(readFileSync(out, 'utf8')) : []
const done = new Set(rows.filter(r => r.model === model).map(r => r.id))

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2)
}
const p90 = (xs: number[]) =>
  [...xs].sort((a, b) => a - b)[Math.ceil(xs.length * 0.9) - 1]

async function runOne(q: (typeof questions)[number]): Promise<Row> {
  const sources = await searchSources(q.question)
  const started = performance.now()
  let ttftMs = 0
  let text = ''
  const result = streamSinglePassAnswer({
    model,
    question: q.question,
    sources
  })
  for await (const delta of result.textStream) {
    if (delta && !ttftMs) ttftMs = Math.round(performance.now() - started)
    text += delta
  }
  const totalMs = Math.round(performance.now() - started)
  if (!text.trim()) throw new Error('empty answer')

  const inputs = claimsToInputs(
    extractClaims(normalizeCiteTags(text)),
    sourcesToCitationMaps(sources)
  )
  const verdicts = inputs.length ? await judgeClaims(inputs, judge) : []
  return {
    id: q.id,
    topic: q.topic,
    model,
    judge: judge!,
    ttftMs,
    totalMs,
    sources: sources.length,
    verdicts,
    answer: text
  }
}

// Judge sanity check first: planted claims whose verdict is known. A judge
// that cannot flag a wrong year makes every rate below meaningless.
const calibrationVerdicts = await judgeClaims(
  calibration.map(c => ({
    text: c.text,
    sources: [
      { title: 'Source', url: 'https://example.test', content: c.source }
    ]
  })),
  judge
)
const calibrationHits = calibration.filter(
  (c, i) =>
    (c.expect === 'supported') === (calibrationVerdicts[i] === 'supported')
).length
console.log(
  `Judge calibration: ${calibrationHits}/${calibration.length} planted claims judged correctly`,
  calibrationVerdicts
)

for (const q of questions.slice(0, limit)) {
  if (done.has(q.id)) continue
  try {
    const row = await runOne(q)
    rows.push(row)
    writeFileSync(out, JSON.stringify(rows, null, 2))
    const s = summarizeVerdicts(row.verdicts)
    console.log(
      `${q.id}: ${s.supported}/${s.total} supported, TTFT ${row.ttftMs} ms`
    )
  } catch (error) {
    console.error(`${q.id}: failed -`, (error as Error).message.slice(0, 200))
  }
}

const mine = rows.filter(r => r.model === model)
const all = summarizeVerdicts(mine.flatMap(r => r.verdicts))
const checked = mine
  .flatMap(r => r.verdicts)
  .filter(v => v !== 'unchecked').length
const cited = mine
  .flatMap(r => r.verdicts)
  .filter(v => v !== 'uncited' && v !== 'unchecked')
const pct = (n: number, d: number) =>
  d ? ((100 * n) / d).toFixed(1) + '%' : 'n/a'
const ttfts = mine.map(r => r.ttftMs)

console.log(`
| Metric | Value |
| --- | --- |
| Answer model | \`${model}\` |
| Judge model | \`${judge}\` |
| Questions answered | ${mine.length} / ${questions.length} |
| Answer sentences checked | ${checked} (of ${all.total}) |
| Supported by cited source | ${pct(all.supported, checked)} |
| Partly supported | ${pct(all.partial, checked)} |
| Not supported | ${pct(all.unsupported, checked)} |
| No citation | ${pct(all.uncited, checked)} |
| Supported, among cited sentences | ${pct(all.supported, cited.length)} |
| TTFT median | ${mine.length ? median(ttfts) : 'n/a'} ms |
| TTFT p90 | ${mine.length ? p90(ttfts) : 'n/a'} ms |
`)
