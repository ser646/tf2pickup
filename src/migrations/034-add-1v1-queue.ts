import { ObjectId } from 'mongodb'
import { collections } from '../database/collections'
import { createQueueSchema, type QueueId, type QueueModel } from '../database/models/queue.model'
import { queuePresets } from '../queues/presets'

// Existing installations already ran migration 030 before the 1v1 preset existed.
// Add the new queue once, disabled, so admins can enable it from the Queues list.
export async function up() {
  const preset = queuePresets.find(({ slug }) => slug === 'auto-1v1')
  if (!preset || (await collections.queues.findOne({ slug: preset.slug }))) {
    return
  }

  const last = await collections.queues.findOne({}, { sort: { position: -1 } })
  const { maps, ...configuration } = preset
  const queue: QueueModel = {
    ...createQueueSchema.parse(configuration),
    _id: new ObjectId() as QueueId,
    position: (last?.position ?? -1) + 1,
    enabled: false,
    maps,
  }

  await collections.queues.insertOne(queue)
}
