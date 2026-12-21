import type * as types from 'notion-types'
import type { PageBlock } from 'notion-types'
import { getBlockValue } from 'notion-utils'
import React from 'react'

import { useNotionContext } from '../context'
import { EmptyIcon } from '../icons/empty-icon'
import type { CollectionViewProps } from '../types'
import { cs } from '../utils'
import { CollectionCard } from './collection-card'
import { CollectionGroup } from './collection-group'
import {
  getCollectionGroups,
  stringifyCollectionGroup,
  type LegacyCollectionData,
  type LegacyCollectionGroup
} from './collection-utils'
import { Property } from './property'

interface BoardFormat {
  collection_group_by?: unknown
  board_cover?: types.CollectionCardCover
  board_cover_size?: types.CollectionCardCoverSize
  board_cover_aspect?: types.CollectionCardCoverAspect
  board_columns?: LegacyCollectionGroup[]
  board_groups2?: LegacyCollectionGroup[]
  board_columns_by?: { groupBy: string }
  board_properties?: { property: types.PropertyID; visible: boolean }[]
}

type BoardData = LegacyCollectionData & {
  board_columns?: {
    results?: {
      total: number
      value?: { value?: string | Record<string, string> }
    }[]
  }
}

export function CollectionViewBoard({
  collection,
  collectionView,
  collectionData,
  padding
}: CollectionViewProps) {
  const format = collectionView?.format as BoardFormat | undefined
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
        {...{ ...group, padding }}
        summaryProps={{
          style: {
            paddingLeft: padding
          }
        }}
        collectionViewComponent={(props) => (
          <Board padding={padding} {...props} />
        )}
      />
    ))
  }

  return (
    <Board
      padding={padding}
      collectionView={collectionView}
      collection={collection}
      collectionData={collectionData}
    />
  )
}

function Board({
  collectionView,
  collectionData,
  collection,
  padding
}: {
  collection: types.Collection
  collectionView: types.CollectionView
  collectionData: types.CollectionQueryResult
  padding?: number
}) {
  const { recordMap } = useNotionContext()
  const format = collectionView?.format as BoardFormat | undefined
  const boardData = collectionData as BoardData

  const {
    board_cover = { type: 'none' },
    board_cover_size = 'medium',
    board_cover_aspect = 'cover'
  } = format || {}

  const boardGroups = format?.board_columns || format?.board_groups2 || []

  const boardGroupBy = format?.board_columns_by?.groupBy

  const boardStyle = React.useMemo(
    () => ({
      paddingLeft: padding
    }),
    [padding]
  )

  return (
    <div className='notion-board'>
      <div
        className={cs(
          'notion-board-view',
          `notion-board-view-size-${board_cover_size}`
        )}
        style={boardStyle}
      >
        <div className='notion-board-header'>
          <div className='notion-board-header-inner'>
            {boardGroups.map((p, index) => {
              if (!boardData.board_columns?.results) {
                // no groupResults in the data when collection is in a toggle
                return null
              }

              const group = boardData.board_columns.results[index]

              const schema = collection.schema[p.property]

              if (!group || !schema || p.hidden) {
                return null
              }

              const value = group.value?.value

              const label =
                typeof value === 'object' && boardGroupBy
                  ? value[boardGroupBy] || value
                  : value

              return (
                <div className='notion-board-th' key={index}>
                  <div className='notion-board-th-body'>
                    {value ? (
                      <Property
                        schema={schema}
                        data={[[label as string]]}
                        collection={collection}
                      />
                    ) : (
                      <span>
                        <EmptyIcon className='notion-board-th-empty' />
                        {schema?.name ? `No ${schema.name}` : 'No Select'}
                      </span>
                    )}

                    <span className='notion-board-th-count'>{group.total}</span>
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        <div className='notion-board-header-placeholder' />

        <div className='notion-board-body'>
          {boardGroups.map((p, index) => {
            const boardResults = boardData.board_columns?.results
            if (!boardResults) return null
            if (!p?.value?.type) return null

            const schema = collection.schema[p.property]

            const group =
              boardData[
                `results:${p?.value?.type}:${stringifyCollectionGroup(p.value.value || 'uncategorized')}`
              ]

            if (!group || !schema || p.hidden) {
              return null
            }

            return (
              <div className='notion-board-group' key={index}>
                {group.blockIds?.map((blockId: string) => {
                  const block = getBlockValue(
                    recordMap.block[blockId]
                  ) as PageBlock

                  if (!block) return null

                  return (
                    <CollectionCard
                      className='notion-board-group-card'
                      collection={collection}
                      block={block}
                      cover={board_cover}
                      coverSize={board_cover_size}
                      coverAspect={board_cover_aspect}
                      properties={format?.board_properties}
                      key={blockId}
                    />
                  )
                })}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
