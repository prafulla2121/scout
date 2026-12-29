import { describe, expect, it } from 'vitest'

import {
  claimsToInputs,
  extractClaims,
  parseVerdicts,
  summarizeVerdicts
} from '@/lib/source-check'
import { normalizeCiteTags } from '@/lib/utils/citation'

const answer = `## Overview

The Eiffel Tower is 330 metres tall. [1](#S1) It opened in 1889 for the World's Fair. [1](#S1) [1](#S2)
- Gustave Eiffel's company designed and built it. [1](#S2)
Paris has many other famous landmarks too.

\`\`\`js
const x = 'not a claim at all here'
\`\`\``

describe('extractClaims', () => {
  const claims = extractClaims(answer)

  it('pairs each sentence with the citations placed after it', () => {
    expect(claims.map(c => c.text)).toEqual([
      'The Eiffel Tower is 330 metres tall.',
      "It opened in 1889 for the World's Fair.",
      "Gustave Eiffel's company designed and built it.",
      'Paris has many other famous landmarks too.'
    ])
    expect(claims[0].citations).toEqual([{ id: 'S1', num: 1 }])
    expect(claims[1].citations.map(c => c.id)).toEqual(['S1', 'S2'])
    expect(claims[3].citations).toEqual([])
  })

  it('records the offset just past the last citation', () => {
    expect(answer.slice(0, claims[1].end).endsWith('[1](#S2)')).toBe(true)
    expect(answer.slice(0, claims[3].end).endsWith('too.')).toBe(true)
  })

  it('resolves cited source text and drops duplicate sources', () => {
    const maps = {
      S1: { 1: { title: 'A', url: 'https://a.test', content: '330 m' } },
      S2: { 1: { title: 'B', url: 'https://b.test', content: '1889' } }
    }
    const inputs = claimsToInputs(claims, maps)
    expect(inputs[1].sources.map(s => s.url)).toEqual([
      'https://a.test',
      'https://b.test'
    ])
    expect(inputs[3].sources).toEqual([])
  })

  it.each([
    ['[S1 S2]'],
    ['[label S1, label S2]'],
    ['[---](#S1) [---](#S2)'],
    ['[12](#S1, #2)']
  ])('reads drifted citation style %s', tag => {
    const [claim] = extractClaims(
      normalizeCiteTags(`Canberra is the capital city here. ${tag}`)
    )
    expect(claim.citations.map(c => c.id)).toEqual(['S1', 'S2'])
  })

  it('leaves ordinary brackets alone', () => {
    expect(normalizeCiteTags('see [note] and [S1](https://x.test)')).toBe(
      'see [note] and [S1](https://x.test)'
    )
  })

  it('reads Gemini-style [cite: S1, S2] tags', () => {
    const [claim] = extractClaims(
      normalizeCiteTags('Canberra is the capital city here [cite: S1, S2].')
    )
    expect(claim.citations.map(c => c.id)).toEqual(['S1', 'S2'])
  })
})

describe('parseVerdicts', () => {
  it('reads JSON wrapped in prose and pads missing verdicts', () => {
    expect(
      parseVerdicts('Sure: {"verdicts": ["supported", "nope"]}', 3)
    ).toEqual(['supported', 'unchecked', 'unchecked'])
  })

  it('marks everything unchecked on garbage', () => {
    expect(parseVerdicts('no json', 2)).toEqual(['unchecked', 'unchecked'])
  })
})

describe('summarizeVerdicts', () => {
  it('rates supported sentences over every checked sentence', () => {
    const s = summarizeVerdicts([
      'supported',
      'supported',
      'partial',
      'uncited',
      'unchecked'
    ])
    expect(s.supported).toBe(2)
    expect(s.supportedRate).toBe(0.5)
  })
})
