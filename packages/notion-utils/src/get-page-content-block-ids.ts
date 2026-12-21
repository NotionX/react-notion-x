import type * as types from 'notion-types'

import { getBlockValue } from './get-block-value'

function isArray(value: unknown): value is unknown[] {
  return Array.isArray(value)
}

function readPageReference(value: unknown): string | undefined {
  if (!isArray(value)) return undefined
  const decorations = value[1]
  if (!isArray(decorations)) return undefined
  const reference = decorations[0]

  if (
    isArray(reference) &&
    reference[0] === 'p' &&
    typeof reference[1] === 'string'
  ) {
    return reference[1]
  }
}

/**
 * Gets the IDs of all blocks contained on a page starting from a root block ID.
 */
export const getPageContentBlockIds = (
  recordMap: types.ExtendedRecordMap,
  blockId?: string
): string[] => {
  const rootBlockId = blockId || Object.keys(recordMap.block)[0]!
  const contentBlockIds = new Set<string>()

  function addContentBlocks(blockId: string) {
    if (contentBlockIds.has(blockId)) return
    contentBlockIds.add(blockId)

    const block = getBlockValue(recordMap.block[blockId])
    if (!block) return

    const { content, type } = block
    const format: unknown = block.format
    const properties: unknown = block.properties

    if (properties && typeof properties === 'object') {
      for (const property of Object.values(properties) as unknown[]) {
        if (!isArray(property)) continue

        for (const decoration of property) {
          const reference = readPageReference(
            isArray(decoration) ? decoration[0] : undefined
          )

          if (reference) addContentBlocks(reference)
        }

        // Direct page mentions also appear as a decoration in a property.
        const reference = readPageReference(property[0])
        if (reference) addContentBlocks(reference)
      }
    }

    if (format && typeof format === 'object') {
      for (const key of [
        'transclusion_reference_pointer',
        'alias_pointer'
      ] as const) {
        if (!(key in format)) continue

        const pointer: unknown = (format as Record<string, unknown>)[key]

        if (
          pointer &&
          typeof pointer === 'object' &&
          'id' in pointer &&
          typeof pointer.id === 'string' &&
          pointer.id
        ) {
          addContentBlocks(pointer.id)
        }
      }
    }

    if (!content || !Array.isArray(content)) {
      // no child content blocks to recurse on
      return
    }

    if (blockId !== rootBlockId) {
      if (type === 'page' || type === 'collection_view_page') {
        // ignore the content of other pages and collections
        return
      }
    }

    for (const blockId of content) {
      addContentBlocks(blockId)
    }
  }

  addContentBlocks(rootBlockId)
  return Array.from(contentBlockIds)
}
