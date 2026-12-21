import type { Block, ExtendedRecordMap } from 'notion-types'

import { getBlockValue } from './get-block-value'

function readCollectionPointer(format: unknown): string | undefined {
  if (format && typeof format === 'object' && 'collection_pointer' in format) {
    const pointer = format.collection_pointer

    if (
      pointer &&
      typeof pointer === 'object' &&
      'id' in pointer &&
      typeof pointer.id === 'string'
    ) {
      return pointer.id
    }
  }
}

export function getBlockCollectionId(
  block: Block,
  recordMap: ExtendedRecordMap
): string | null {
  const collectionId =
    ('collection_id' in block &&
      typeof block.collection_id === 'string' &&
      block.collection_id) ||
    readCollectionPointer(block.format)

  if (collectionId) return collectionId

  const viewIds: unknown = 'view_ids' in block ? block.view_ids : undefined

  const collectionViewId: unknown = Array.isArray(viewIds)
    ? viewIds[0]
    : undefined

  if (typeof collectionViewId !== 'string' || !collectionViewId) return null

  const collectionView = getBlockValue(
    recordMap.collection_view?.[collectionViewId]
  )

  return readCollectionPointer(collectionView?.format) ?? null
}
