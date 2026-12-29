import { Model } from '@/lib/types/models'

// Scout runs on free tiers only. SCOUT_DEFAULT_MODEL ("provider:model") moves
// the default when one model's free daily quota runs dry.
const [providerId, id] = (
  process.env.SCOUT_DEFAULT_MODEL || 'google:gemini-2.5-flash'
).split(/:(.*)/)

export const DEFAULT_MODEL: Model = {
  id,
  name: id,
  provider: providerId === 'google' ? 'Google' : providerId,
  providerId
}
