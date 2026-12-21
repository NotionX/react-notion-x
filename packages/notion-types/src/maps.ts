import type { Block } from './block'
import type { Collection } from './collection'
import type { CollectionView, CollectionViewType } from './collection-view'
import type { Decoration, ID, PropertyType, Role } from './core'
import type { User } from './user'

// Aggregate map types
// ----------------------------------------------------------------------------

export type NotionMapBox<T> =
  | {
      role: Role
      value: T
    }
  | {
      // some blocks are double-nested...
      role: Role
      value: {
        role: Role
        value: T
      }
    }

export interface NotionMap<T> {
  [key: string]: NotionMapBox<T>
}

export type BlockMap = NotionMap<Block>
export type UserMap = NotionMap<User>
export type CollectionMap = NotionMap<Collection>
export type CollectionViewMap = NotionMap<CollectionView>

export interface PropertyMap {
  [key: string]: Decoration[]
}

// Aggregate API types
// ----------------------------------------------------------------------------

export interface RecordMap {
  block: BlockMap
  collection?: CollectionMap
  collection_view?: CollectionViewMap
  notion_user?: UserMap
}

// NOTE: This is not a native Notion type, but rather a convenience type that
// extends Notion's native RecordMap with data for collection instances.
export interface ExtendedRecordMap extends RecordMap {
  collection: CollectionMap
  collection_view: CollectionViewMap
  notion_user: UserMap

  // added for convenience
  collection_query: {
    [collectionId: string]: {
      [collectionViewId: string]: CollectionQueryResult
    }
  }

  // added for convenience
  signed_urls: {
    // Entries are keyed by original asset URL. Primary block assets are also
    // keyed by block ID for backwards compatibility.
    [blockIdOrAssetUrl: string]: string
  }

  // optional map of preview images
  preview_images?: PreviewImageMap

  // custom emojis map
  custom_emojis?: CustomEmojiMap
}

export interface PageChunk {
  recordMap: RecordMap
  cursor: {
    // eslint-disable-next-line typescript/no-explicit-any -- Cursor entries are opaque API tokens; retain the public v8 caller contract.
    stack: any[]
  }
}

export interface CollectionInstance {
  recordMap: RecordMap
  result: CollectionQueryResult
}

export interface CollectionQueryResult {
  type: CollectionViewType
  total: number

  blockIds: ID[]
  aggregationResults: Array<AggregationResult>

  // only used for board collection views
  groupResults?: Array<{
    value: AggregationResult
    blockIds: ID[]
    total: number
    aggregationResult: AggregationResult
  }>

  collection_group_results?: {
    type: string
    blockIds: ID[]
    hasMore: boolean
  }

  reducerResults?: {
    collection_group_results: {
      type: string
      blockIds: ID[]
      hasMore: boolean
    }
  }

  collectionIds?: ID[]

  recordMap?: ExtendedRecordMap
}

export interface AggregationResult {
  type: PropertyType
  // eslint-disable-next-line typescript/no-explicit-any -- Aggregation values vary by property; retain the public v8 caller contract.
  value: any
}

// Misc
// ----------------------------------------------------------------------------

export interface PageMap {
  [pageId: string]: ExtendedRecordMap | null
}

export interface PreviewImage {
  originalWidth: number
  originalHeight: number
  dataURIBase64: string
}

export interface PreviewImageMap {
  [url: string]: PreviewImage | null
}

export interface CustomEmojiMap {
  [emojiId: string]: string | null
}
