import type { Metadata } from 'next'

import { fetchAvailableModels } from '@/lib/models/fetch-models'

import { CompareClient } from '@/components/compare-client'

export const metadata: Metadata = {
  title: 'Compare models - Scout',
  description: 'One question, one search, two models answering side by side.'
}

export default async function ComparePage() {
  const models = Object.values(await fetchAvailableModels())
    .flat()
    .map(m => ({
      value: `${m.providerId}:${m.id}`,
      label: `${m.provider}: ${m.name}`
    }))

  return <CompareClient models={models} />
}
