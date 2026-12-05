import { collections } from '../database/collections'
import { queuePresets } from '../queues/presets'

// The initial 1v1 queue was created with an empty map pool. Seed existing
// installations with the same default pool as new installations.
export async function up() {
  const preset = queuePresets.find(({ slug }) => slug === 'auto-1v1')
  if (!preset) {
    return
  }

  await collections.queues.updateOne(
    { slug: preset.slug, 'maps.2': { $exists: false } },
    { $set: { maps: preset.maps } },
  )
}
