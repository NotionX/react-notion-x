import type * as types from 'notion-types'
import type { PageBlock } from 'notion-types'
import { getBlockValue } from 'notion-utils'
import React from 'react'

import { useNotionContext } from '../context'
import type { CollectionViewProps } from '../types'
import { cs } from '../utils'
import { CollectionCard } from './collection-card'
import { CollectionGroup } from './collection-group'
import {
  getCollectionGroups,
  type LegacyCollectionData
} from './collection-utils'

const defaultBlockIds: string[] = []

interface GalleryFormat {
  collection_group_by?: unknown
  inline_collection_first_load_limit?: { limit?: number }
  gallery_cover?: types.CollectionCardCover
  gallery_cover_size?: types.CollectionCardCoverSize
  gallery_cover_aspect?: types.CollectionCardCoverAspect
  gallery_properties?: { property: types.PropertyID; visible: boolean }[]
}

export function CollectionViewGallery({
  collection,
  collectionView,
  collectionData
}: CollectionViewProps) {
  const format = collectionView?.format as GalleryFormat | undefined
  const isGroupedCollection = format?.collection_group_by

  if (isGroupedCollection) {
    const collectionGroups = getCollectionGroups(
      collection,
      collectionView,
      collectionData
    )

    return collectionGroups.map((group, index) => (
      <CollectionGroup
        key={index}
        {...group}
        collectionViewComponent={Gallery}
      />
    ))
  }

  const blockIds: string[] =
    (collectionData.collection_group_results?.blockIds ??
      (collectionData as LegacyCollectionData)['results:relation:uncategorized']
        ?.blockIds ??
      collectionData.blockIds) ||
    defaultBlockIds

  return (
    <Gallery
      collectionView={collectionView}
      collection={collection}
      blockIds={blockIds}
    />
  )
}

function Gallery({
  blockIds,
  collectionView,
  collection
}: {
  blockIds?: string[]
  collection: types.Collection
  collectionView: types.CollectionView
}) {
  const { recordMap } = useNotionContext()
  const format = collectionView.format as GalleryFormat | undefined

  const {
    gallery_cover = { type: 'none' },
    gallery_cover_size = 'medium',
    gallery_cover_aspect = 'cover',
    inline_collection_first_load_limit
  } = format || {}

  const [isExpanded, setIsExpanded] = React.useState(false)

  const loadLimit = inline_collection_first_load_limit?.limit
  const shouldLimit = typeof loadLimit === 'number'

  const showLoadMore =
    shouldLimit && !isExpanded && (blockIds?.length || 0) > loadLimit

  const visibleBlockIds = showLoadMore
    ? blockIds?.slice(0, loadLimit)
    : blockIds

  return (
    <div className='notion-gallery'>
      <div className='notion-gallery-view'>
        <div
          className={cs(
            'notion-gallery-grid',
            `notion-gallery-grid-size-${gallery_cover_size}`
          )}
        >
          {visibleBlockIds?.map((blockId) => {
            const block = getBlockValue(recordMap.block[blockId]) as PageBlock
            if (!block) return null

            return (
              <CollectionCard
                collection={collection}
                block={block}
                cover={gallery_cover}
                coverSize={gallery_cover_size}
                coverAspect={gallery_cover_aspect}
                properties={format?.gallery_properties}
                key={blockId}
              />
            )
          })}
        </div>
      </div>

      {showLoadMore && (
        <div
          className='notion-collection-load-more'
          role='button'
          tabIndex={0}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault()
              setIsExpanded(true)
            }
          }}
          onClick={() => setIsExpanded(true)}
        >
          <svg
            viewBox='0 0 24 24'
            height='16'
            width='16'
            fill='none'
            stroke='currentColor'
            strokeWidth='2'
            strokeLinecap='round'
            strokeLinejoin='round'
          >
            <path d='M12 5v14' />
            <path d='m19 12-7 7-7-7' />
          </svg>
          Load more
        </div>
      )}
    </div>
  )
}
