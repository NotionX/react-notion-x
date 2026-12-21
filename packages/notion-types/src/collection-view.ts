import type { ID, PropertyID, PropertyType } from './core'

/** Types of collection views supported by Notion */
export type CollectionViewType =
  | 'table'
  | 'gallery'
  | 'list'
  | 'board'
  | 'calendar'
  | 'reducer'

export type CollectionCardCoverType =
  | 'page_cover'
  | 'page_content'
  | 'page_content_first'
  | 'property'
  | 'none'
  | 'file'

export type CollectionCardCoverSize = 'small' | 'medium' | 'large'
export type CollectionCardCoverAspect = 'cover' | 'contain'

export interface BaseCollectionView {
  id: ID
  type: CollectionViewType
  name: string
  // eslint-disable-next-line typescript/no-explicit-any -- Calendar and reducer formats are opaque in the public v8 contract.
  format: any

  version: number
  alive: boolean
  parent_id: ID
  parent_table: string

  // eslint-disable-next-line typescript/no-explicit-any -- Legacy Notion query shapes are intentionally opaque in the public v8 contract.
  query?: any

  query2: {
    // TODO
    // eslint-disable-next-line typescript/no-explicit-any -- Public callers may depend on unmodeled filter payloads; narrowing needs an API review.
    filter?: any
    aggregations?: object[]
    group_by: PropertyID
  }
}

export interface TableCollectionView extends BaseCollectionView {
  type: 'table'
  format: {
    table_wrap: boolean
    table_properties: Array<{
      property: PropertyID
      visible: boolean
      width: number
      wrap?: boolean
    }>
  }
  page_sort: ID[]
}

export interface GalleryCollectionView extends BaseCollectionView {
  type: 'gallery'
  format: {
    gallery_cover: CollectionCardCover
    gallery_cover_size: CollectionCardCoverSize
    gallery_cover_aspect: CollectionCardCoverAspect

    gallery_properties: Array<{
      property: PropertyID
      visible: boolean
    }>
  }
}

export interface ListCollectionView extends BaseCollectionView {
  type: 'list'
  format: {
    list_properties: Array<{
      property: PropertyID
      visible: boolean
    }>
  }
}

export interface CollectionCardCover {
  type: CollectionCardCoverType
  property?: PropertyID
}

export interface BoardCollectionView extends BaseCollectionView {
  type: 'board'
  format: {
    board_cover: CollectionCardCover
    board_cover_size: CollectionCardCoverSize
    board_cover_aspect: CollectionCardCoverAspect

    board_properties: Array<{
      property: PropertyID
      visible: boolean
    }>

    board_groups2: Array<{
      property: PropertyID
      hidden: boolean
      value: {
        type: PropertyType
        value: string

        // TODO: needs testing for more cases
      }
    }>

    board_columns: Array<{
      property: PropertyID
      hidden: boolean
      value: {
        type: PropertyType
        value: string

        // TODO: needs testing for more cases
      }
    }>
  }
}

export interface CalendarCollectionView extends BaseCollectionView {
  type: 'calendar'

  // TODO
}

export interface ReducerCollectionView extends BaseCollectionView {
  type: 'reducer'
  reducerResults: {
    collection_group_results: object
  }
  sizeHint: number
}

export type CollectionView =
  | TableCollectionView
  | GalleryCollectionView
  | ListCollectionView
  | BoardCollectionView
  | CalendarCollectionView
  | ReducerCollectionView
