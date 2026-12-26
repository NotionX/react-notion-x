import type * as types from 'notion-types'

import { getBlockIcon } from './get-block-icon'
import { getBlockParentPage } from './get-block-parent-page'
import { getBlockTitle } from './get-block-title'
import { getBlockValue } from './get-block-value'

interface Breadcrumb {
  block: types.Block
  active: boolean
  pageId: string
  title: string
  icon?: string | null
}

export const getPageBreadcrumbs = (
  recordMap: types.ExtendedRecordMap,
  activePageId: string
): Breadcrumb[] | null => {
  const blockMap = recordMap.block
  const breadcrumbs: Breadcrumb[] = []

  let currentPageId = activePageId

  do {
    const block = getBlockValue(blockMap[currentPageId])

    if (!block) {
      break
    }

    const title = getBlockTitle(block, recordMap)
    const icon = getBlockIcon(block, recordMap)

    if (!(title || icon)) {
      break
    }

    breadcrumbs.push({
      block,
      active: currentPageId === activePageId,
      pageId: currentPageId,
      title,
      icon
    })

    // A page inside a full-page database belongs to that database's
    // `collection_view_page`, which getBlockParentPage skips over.
    const parentCollection =
      block.parent_table === 'collection'
        ? getBlockValue(recordMap.collection[block.parent_id])
        : undefined

    const parentDatabase = parentCollection
      ? getBlockValue(blockMap[parentCollection.parent_id])
      : undefined

    const parentId =
      parentDatabase?.type === 'collection_view_page'
        ? parentDatabase.id
        : getBlockParentPage(block, recordMap)?.id

    if (!parentId) {
      break
    }

    currentPageId = parentId
  } while (true)

  breadcrumbs.reverse()

  return breadcrumbs
}
