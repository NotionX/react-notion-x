import type * as notion from 'notion-types'
import {
  getBlockCollectionId,
  getBlockValue,
  getPageContentBlockIds,
  getStableNotionFileSource,
  parsePageId,
  uuidToId
} from 'notion-utils'
import {
  type FetchOptions as OfetchOptions,
  ofetch,
  type ResponseType
} from 'ofetch'
import pMap from 'p-map'

import type * as types from './types'
import {
  defaultMaxRetries,
  defaultRetryStatusCodes,
  getRetryDelay
} from './retry'

interface CollectionLoaderView {
  type?: notion.CollectionViewType
  format?: {
    board_columns_by?: unknown
    collection_group_by?: unknown
    property_filters?: Array<{
      filter?: { filter?: unknown; property?: string }
    }>
    board_columns?: CollectionLoaderGroup[]
    collection_groups?: CollectionLoaderGroup[]
  }
  query2?: {
    [key: string]: unknown
    filter?: { filters?: unknown[] }
  }
}

interface CollectionLoaderGroup {
  property: string
  value: {
    type: string
    value?: unknown
  }
}

function getProperty(value: unknown, key: string): unknown {
  if (typeof value === 'object' && value !== null) {
    return (value as Record<string, unknown>)[key]
  }
}

function arrayAt(value: unknown, index: number): unknown {
  return Array.isArray(value) ? (value as unknown[])[index] : undefined
}

const getNotionFileUrls = (
  value: unknown,
  urls = new Set<string>()
): Set<string> => {
  if (typeof value === 'string') {
    const notionFileUrl = getStableNotionFileSource(value)

    if (notionFileUrl) {
      urls.add(notionFileUrl)
    }

    return urls
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      getNotionFileUrls(item, urls)
    }

    return urls
  }

  if (value && typeof value === 'object') {
    for (const item of Object.values(value)) {
      getNotionFileUrls(item, urls)
    }
  }

  return urls
}

/**
 * Main Notion API client.
 */
export class NotionAPI {
  private readonly _apiBaseUrl: string
  private readonly _authToken?: string
  private readonly _activeUser?: string
  private readonly _userTimeZone: string
  private readonly _ofetchOptions?: OfetchOptions

  /**
   * Constructor for the NotionAPI class.
   * @param options - Configuration options.
   * @param options.apiBaseUrl - The base URL of the Notion API. Defaults to `https://app.notion.com/api/v3`.
   * @param options.authToken - The authentication token for the Notion API. Defaults to undefined.
   * @param options.activeUser - The active user for the Notion API. Defaults to undefined.
   * @param options.userTimeZone - The time zone for the Notion API. Defaults to `America/New_York`.
   * @param options.ofetchOptions - The HTTP options to use for the underlying `ofetch` requests. Defaults to undefined.
   */
  constructor({
    apiBaseUrl = 'https://app.notion.com/api/v3',
    authToken,
    activeUser,
    userTimeZone = 'America/New_York',
    ofetchOptions
  }: {
    apiBaseUrl?: string
    authToken?: string
    userLocale?: string
    userTimeZone?: string
    activeUser?: string
    ofetchOptions?: OfetchOptions
  } = {}) {
    this._apiBaseUrl = apiBaseUrl
    this._authToken = authToken
    this._activeUser = activeUser
    this._userTimeZone = userTimeZone
    this._ofetchOptions = ofetchOptions
  }

  /**
   * Fetch a Notion page's content, including all async blocks, collection queries, and signed urls.
   *
   * @param pageId - The ID of the Notion page to fetch. May be a page ID, UUID, or URL.
   * @param options - Optional configuration options.
   * @param options.concurrency - The max number of concurrent Notion API requests to make. Defaults to `3`.
   * @param options.fetchMissingBlocks - Whether to fetch additional missing blocks. Defaults to `true`.
   * @param options.fetchCollections - Whether to fetch collections and their associated views. Defaults to `true`.
   * @param options.signFileUrls - Whether to sign file URLs. Defaults to `true`.
   * @param options.chunkLimit - The number of chunks to fetch. Defaults to `100`.
   * @param options.chunkNumber - The number of the first chunk to fetch. Defaults to `0`.
   * @param options.throwOnCollectionErrors - Whether to throw on collection errors. Defaults to `false`.
   * @param options.collectionReducerLimit - The max number of collection reducers to fetch. Defaults to `999`.
   * @param options.fetchRelationPages - Whether to fetch relation pages. Defaults to `false`.
   * @param options.ofetchOptions - The HTTP options to use for the underlying `ofetch` requests. Defaults to `undefined`.
   *
   * @returns The content of the Notion page as an `ExtendedRecordMap`.
   */
  public async getPage(
    pageId: string,
    {
      concurrency = 3,
      fetchMissingBlocks = true,
      fetchCollections = true,
      fetchCustomEmojis = false,
      signFileUrls = true,
      chunkLimit = 100,
      chunkNumber = 0,
      throwOnCollectionErrors = false,
      collectionReducerLimit = 999,
      fetchRelationPages = false,
      ofetchOptions
    }: {
      concurrency?: number
      fetchMissingBlocks?: boolean
      fetchCollections?: boolean
      fetchCustomEmojis?: boolean
      signFileUrls?: boolean
      chunkLimit?: number
      chunkNumber?: number
      throwOnCollectionErrors?: boolean
      collectionReducerLimit?: number
      fetchRelationPages?: boolean
      ofetchOptions?: OfetchOptions
    } = {}
  ): Promise<notion.ExtendedRecordMap> {
    const page = await this.getPageRaw(pageId, {
      chunkLimit,
      chunkNumber,
      ofetchOptions
    })

    const recordMap = page?.recordMap as notion.ExtendedRecordMap

    if (!recordMap?.block) {
      throw new Error(`Notion page not found "${uuidToId(pageId)}"`)
    }

    // ensure that all top-level maps exist
    recordMap.collection = recordMap.collection ?? {}
    recordMap.collection_view = recordMap.collection_view ?? {}
    recordMap.notion_user = recordMap.notion_user ?? {}

    // additional mappings added for convenience
    // note: these are not native notion objects
    recordMap.collection_query = {}
    recordMap.signed_urls = {}

    if (fetchMissingBlocks) {
      while (true) {
        // fetch any missing content blocks
        const pendingBlockIds = getPageContentBlockIds(recordMap).filter(
          (id) => !recordMap.block[id]
        )

        if (!pendingBlockIds.length) {
          break
        }

        const newBlocks = await this.getBlocks(
          pendingBlockIds,
          ofetchOptions
        ).then((res) => res.recordMap.block)

        // Deleted or inaccessible children may be omitted by Notion.
        // Stop retrying the same batch when the server makes no progress.
        if (!pendingBlockIds.some((id) => newBlocks[id])) {
          break
        }

        recordMap.block = { ...recordMap.block, ...newBlocks }
      }
    }

    const contentBlockIds = getPageContentBlockIds(recordMap)

    // Optionally fetch all data for embedded collections and their associated views.
    // NOTE: We're eagerly fetching *all* data for each collection and all of its views.
    // This is really convenient in order to ensure that all data needed for a given
    // Notion page is readily available for use cases involving server-side rendering
    // and edge caching.
    if (fetchCollections) {
      const allCollectionInstances: Array<{
        collectionId: string
        collectionViewId: string
        spaceId?: string
      }> = contentBlockIds.flatMap((blockId) => {
        const block = getBlockValue(recordMap.block[blockId])

        const collectionId =
          block &&
          (block.type === 'collection_view' ||
            block.type === 'collection_view_page') &&
          getBlockCollectionId(block, recordMap)

        if (collectionId) {
          const spaceId = block?.space_id

          return block.view_ids?.map((collectionViewId) => ({
            collectionId,
            collectionViewId,
            spaceId
          }))
        } else {
          return []
        }
      })

      // fetch data for all collection view instances
      await pMap(
        allCollectionInstances,
        async (collectionInstance) => {
          const { collectionId, collectionViewId, spaceId } = collectionInstance

          const collectionView = getBlockValue(
            recordMap.collection_view[collectionViewId]
          )

          try {
            const collectionData = await this.getCollectionData(
              collectionId,
              collectionViewId,
              collectionView,
              {
                limit: collectionReducerLimit,
                spaceId,
                ofetchOptions
              }
            )

            // await fs.writeFile(
            //   `${collectionId}-${collectionViewId}.json`,
            //   JSON.stringify(collectionData.result, null, 2)
            // )

            recordMap.block = {
              ...recordMap.block,
              ...collectionData.recordMap.block
            }

            recordMap.collection = {
              ...recordMap.collection,
              ...collectionData.recordMap.collection
            }

            recordMap.collection_view = {
              ...recordMap.collection_view,
              ...collectionData.recordMap.collection_view
            }

            recordMap.notion_user = {
              ...recordMap.notion_user,
              ...collectionData.recordMap.notion_user
            }

            const { reducerResults } = (collectionData.result ??
              {}) as unknown as {
              reducerResults?: notion.CollectionQueryResult
            }

            if (reducerResults) {
              recordMap.collection_query[collectionId] = {
                ...recordMap.collection_query[collectionId],
                [collectionViewId]: reducerResults
              }
            }
          } catch (err) {
            // It's possible for public pages to link to private collections,
            // in which case Notion returns a 400 error. This may be that or it
            // may be something else.
            console.warn(
              'NotionAPI collectionQuery error',
              { pageId, collectionId, collectionViewId },
              err instanceof Error ? err.message : err
            )

            if (throwOnCollectionErrors) {
              throw err
              // throw new Error(
              //   `NotionAPI error fetching collectionQuery for page "${pageId}" collection "${collectionId}" view "${collectionViewId}": ${err.message}`,
              //   {
              //     cause: err
              //   }
              // )
            } else {
              console.error(err)
            }
          }
        },
        {
          concurrency
        }
      )

      // `queryCollection` with `loadContentCover` returns only the first few
      // content blocks of each row page (8 observed). A gallery or board
      // whose cover is `page_content` shows the row's first image block, so
      // a row whose first image sits past that prefix renders an empty cover
      // even though its id is in `content` (Notion's own client shows the
      // image). Fetch the next slice of each such row's unloaded content in
      // a single `syncRecordValuesMain` call, bounded per row so a large
      // gallery does not pull every block of every row page.
      const maxContentCoverBlocksPerRow = 32
      const pendingContentCoverBlockIds = new Set<string>()

      for (const { collectionId, collectionViewId } of allCollectionInstances) {
        const collectionView = getBlockValue(
          recordMap.collection_view[collectionViewId]
        )
        const cover =
          collectionView?.type === 'gallery'
            ? collectionView.format?.gallery_cover
            : collectionView?.type === 'board'
              ? collectionView.format?.board_cover
              : undefined

        if (
          cover?.type !== 'page_content' &&
          cover?.type !== 'page_content_first'
        ) {
          continue
        }

        const reducerResults: Record<string, any> =
          recordMap.collection_query[collectionId]?.[collectionViewId] ?? {}

        for (const reducerResult of Object.values(reducerResults)) {
          for (const rowId of reducerResult?.blockIds ?? []) {
            const content = getBlockValue(recordMap.block[rowId])?.content

            if (
              !content?.length ||
              content.some(
                (id) => getBlockValue(recordMap.block[id])?.type === 'image'
              )
            ) {
              continue
            }

            for (const id of content
              .filter((id) => !recordMap.block[id])
              .slice(0, maxContentCoverBlocksPerRow)) {
              pendingContentCoverBlockIds.add(id)
            }
          }
        }
      }

      if (pendingContentCoverBlockIds.size > 0) {
        const blockIds = [...pendingContentCoverBlockIds]

        try {
          const newBlocks = await this.getBlocks(blockIds, ofetchOptions).then(
            (res) => res.recordMap.block
          )

          recordMap.block = { ...recordMap.block, ...newBlocks }
        } catch (err: any) {
          console.warn(
            'NotionAPI page content cover sync error',
            { pageId, blockIds },
            err.message
          )
        }
      }
    }

    if (fetchRelationPages) {
      const newBlocks = await this.fetchRelationPages(recordMap, ofetchOptions)
      recordMap.block = { ...recordMap.block, ...newBlocks }
    }

    // Optionally fetch signed URLs for any embedded files.
    // NOTE: Similar to collection data, we default to eagerly fetching signed URL info
    // because it is preferable for many use cases as opposed to making these API calls
    // lazily from the client-side.
    if (signFileUrls) {
      await this.addSignedUrls({ recordMap, ofetchOptions })
    }

    if (fetchCustomEmojis) {
      const emojiMap: Record<string, string> = {}
      const CustomEmojis = await this.getCustomEmojis({ ofetchOptions })

      for (const emoji of CustomEmojis.results ?? []) {
        if (emoji?.id && emoji?.url) {
          emojiMap[emoji.id] = emoji.url
        }
      }

      recordMap.custom_emojis = emojiMap
    }

    return recordMap
  }

  /**
   * Fetches relation pages from the Notion API.
   *
   * @param recordMap - The record map to fetch relation pages from.
   * @param ofetchOptions - The HTTP options to use for the underlying `ofetch` requests.
   *
   * @returns The relation pages as a `BlockMap`.
   */
  fetchRelationPages = async (
    recordMap: notion.ExtendedRecordMap,
    ofetchOptions: OfetchOptions | undefined
  ): Promise<notion.BlockMap> => {
    const maxIterations = 10

    for (let i = 0; i < maxIterations; ++i) {
      const relationPageIdsThisIteration = new Set<string>()

      for (const blockId of Object.keys(recordMap.block)) {
        const blockValue = getBlockValue(recordMap.block[blockId])

        if (
          blockValue?.parent_table === 'collection' &&
          blockValue?.parent_id
        ) {
          const collection = getBlockValue(
            recordMap.collection[blockValue.parent_id]
          )

          if (collection?.schema) {
            const ids = this.extractRelationPageIdsFromBlock(
              blockValue,
              collection.schema
            )

            for (const id of ids) relationPageIdsThisIteration.add(id)
          }
        }
      }

      const missingRelationPageIds = Array.from(
        relationPageIdsThisIteration
      ).filter((id) => !recordMap.block[id])

      if (!missingRelationPageIds.length) break

      try {
        const newBlocks = await this.getBlocks(
          missingRelationPageIds,
          ofetchOptions
        ).then((res) => res.recordMap.block)

        recordMap.block = { ...recordMap.block, ...newBlocks }
      } catch (err) {
        console.warn(
          'NotionAPI getBlocks error during fetchRelationPages:',
          err
        )
        // consider break or delay/retry here
      }
    }

    return recordMap.block
  }

  extractRelationPageIdsFromBlock = (
    blockValue: unknown,
    collectionSchema: unknown
  ): Set<string> => {
    const pageIds = new Set<string>()

    const properties = getProperty(blockValue, 'properties')
    if (!properties || typeof properties !== 'object') return pageIds

    for (const [propertyId, decorations] of Object.entries(properties) as Array<
      [string, unknown]
    >) {
      const schema = getProperty(collectionSchema, propertyId)

      if (getProperty(schema, 'type') === 'relation') {
        if (Array.isArray(decorations)) {
          for (const decoration of decorations as unknown[]) {
            if (
              Array.isArray(decoration) &&
              decoration.length > 1 &&
              decoration[0] === '‣'
            ) {
              const pagePointer = (decoration as string[][][])[1]?.[0]

              if (
                pagePointer &&
                Array.isArray(pagePointer) &&
                pagePointer.length > 1 &&
                pagePointer[0] === 'p' &&
                pagePointer[1]
              ) {
                pageIds.add(pagePointer[1])
              }
            }
          }
        }
      }
    }

    return pageIds
  }

  public async addSignedUrls({
    recordMap,
    contentBlockIds,
    ofetchOptions = {}
  }: {
    recordMap: notion.ExtendedRecordMap
    contentBlockIds?: string[]
    ofetchOptions?: OfetchOptions
  }) {
    recordMap.signed_urls = {}

    if (!contentBlockIds) {
      // Include collection rows and other fetched blocks which aren't descendants
      // of the root page but may still be rendered from this record map.
      contentBlockIds = Object.keys(recordMap.block)
    }

    const allFileInstances = contentBlockIds.flatMap((blockId) => {
      const block = getBlockValue(recordMap.block[blockId])

      if (!block) {
        return []
      }

      const primaryUrl =
        block.type === 'page'
          ? block.format?.page_cover
          : arrayAt(arrayAt(getProperty(block.properties, 'source'), 0), 0)

      const primaryNotionFileUrl =
        typeof primaryUrl === 'string'
          ? getStableNotionFileSource(primaryUrl)
          : undefined

      return Array.from(
        getNotionFileUrls([primaryUrl, block.format, block.properties])
      ).map((url) => ({
        permissionRecord: {
          table: 'block',
          id: block.id
        },
        url,
        isPrimary: url === primaryNotionFileUrl
      }))
    })

    if (allFileInstances.length > 0) {
      try {
        const { signedUrls } = await this.getSignedFileUrls(
          allFileInstances,
          ofetchOptions
        )

        for (const [i, file] of allFileInstances.entries()) {
          const signedUrl = signedUrls[i]
          if (!signedUrl) continue

          recordMap.signed_urls[file.url] = signedUrl

          if (file.isPrimary) {
            const blockId = file.permissionRecord.id
            recordMap.signed_urls[blockId] = signedUrl
          }
        }
      } catch (err) {
        console.warn('NotionAPI getSignedFileUrls error', err)
      }
    }
  }

  public async getPageRaw(
    pageId: string,
    {
      ofetchOptions,
      chunkLimit = 100,
      chunkNumber = 0
    }: {
      chunkLimit?: number
      chunkNumber?: number
      ofetchOptions?: OfetchOptions
    } = {}
  ) {
    const parsedPageId = parsePageId(pageId)

    if (!parsedPageId) {
      throw new Error(`invalid notion pageId "${pageId}"`)
    }

    const body = {
      pageId: parsedPageId,
      limit: chunkLimit,
      chunkNumber,
      cursor: { stack: [] },
      verticalColumns: false
    }

    return this.fetch<notion.PageChunk>({
      endpoint: 'loadPageChunk',
      body,
      ofetchOptions
    })
  }

  public async getCollectionData(
    collectionId: string,
    collectionViewId: string,
    collectionViewInput?: unknown,
    {
      limit = 999,
      searchQuery = '',
      userTimeZone = this._userTimeZone,
      loadContentCover = true,
      spaceId,
      ofetchOptions
    }: {
      type?: notion.CollectionViewType
      limit?: number
      searchQuery?: string
      userTimeZone?: string
      userLocale?: string
      loadContentCover?: boolean
      spaceId?: string
      ofetchOptions?: OfetchOptions
    } = {}
  ) {
    const collectionView = collectionViewInput as
      | CollectionLoaderView
      | undefined

    const type = collectionView?.type
    const isBoardType = type === 'board'

    const groupBy = isBoardType
      ? collectionView?.format?.board_columns_by
      : collectionView?.format?.collection_group_by

    let filters: unknown[] = []

    if (collectionView?.format?.property_filters) {
      filters = collectionView.format?.property_filters.map((filterObj) => {
        //get the inner filter
        return {
          filter: filterObj?.filter?.filter,
          property: filterObj?.filter?.property
        }
      })
    }

    // Fixes formula filters from not working
    if (collectionView?.query2?.filter?.filters) {
      filters.push(...collectionView.query2.filter.filters)
    }

    let loader: Record<string, unknown> = {
      type: 'reducer',
      reducers: {
        collection_group_results: {
          type: 'results',
          limit,
          loadContentCover
        }
      },
      sort: [],
      ...collectionView?.query2,
      filter: {
        filters,
        operator: 'and'
      },
      searchQuery,
      userTimeZone
    }

    if (groupBy) {
      const groups =
        collectionView?.format?.board_columns ||
        collectionView?.format?.collection_groups ||
        []

      const iterators = [isBoardType ? 'board' : 'group_aggregation', 'results']

      const operators = {
        checkbox: 'checkbox_is',
        url: 'string_starts_with',
        text: 'string_starts_with',
        select: 'enum_is',
        multi_select: 'enum_contains',
        created_time: 'date_is_within',
        undefined: 'is_empty'
      }

      const reducersQuery: Record<string, unknown> = {}

      for (const group of groups) {
        const {
          property,
          value: { value, type }
        } = group

        for (const iterator of iterators) {
          const iteratorProps =
            iterator === 'results'
              ? {
                  type: iterator,
                  limit
                }
              : {
                  type: 'aggregation',
                  aggregation: {
                    aggregator: 'count'
                  }
                }

          const isUncategorizedValue = value === undefined
          const range = getProperty(value, 'range')
          const innerValue = getProperty(value, 'value')

          // TODO: review dates reducers
          const queryLabel = isUncategorizedValue
            ? 'uncategorized'
            : range
              ? getProperty(range, 'start_date') ||
                getProperty(range, 'end_date')
              : innerValue || value

          const queryValue =
            !isUncategorizedValue && (range || innerValue || value)

          reducersQuery[`${iterator}:${type}:${String(queryLabel)}`] = {
            ...iteratorProps,
            filter: {
              operator: 'and',
              filters: [
                {
                  property,
                  filter: {
                    operator: !isUncategorizedValue
                      ? operators[type as keyof typeof operators]
                      : 'is_empty',
                    ...(!isUncategorizedValue && {
                      value: {
                        type: 'exact',
                        value: queryValue
                      }
                    })
                  }
                }
              ]
            }
          }
        }
      }

      const reducerLabel = isBoardType ? 'board_columns' : `${type}_groups`

      loader = {
        type: 'reducer',
        reducers: {
          [reducerLabel]: {
            type: 'groups',
            version: 'v2',
            groupBy,
            ...(collectionView?.query2?.filter && {
              filter: collectionView?.query2?.filter
            }),
            groupSortPreference: groups.map((group) => ({
              property: group?.property,
              value: {
                type: group?.value?.type,
                value: group?.value?.value
              }
            })),
            limit
          },
          ...reducersQuery
        },
        ...collectionView?.query2,
        searchQuery,
        userTimeZone,
        //TODO: add filters here
        filter: {
          filters,
          operator: 'and'
        }
      }
    }

    // if (isBoardType) {
    //   console.log(
    //     JSON.stringify(
    //       {
    //         collectionId,
    //         collectionViewId,
    //         loader,
    //         groupBy: groupBy || 'NONE',
    //         collectionViewQuery: collectionView.query2 || 'NONE'
    //       },
    //       null,
    //       2
    //     )
    //   )
    // }

    const headers: Record<string, string> = {}

    if (spaceId) {
      headers['x-notion-space-id'] = spaceId
    }

    return this.fetch<notion.CollectionInstance>({
      endpoint: 'queryCollection',
      body: {
        collection: {
          id: collectionId
        },
        collectionView: {
          id: collectionViewId
        },
        source: {
          type: 'collection',
          id: collectionId
        },
        loader
      },
      headers,
      ofetchOptions: {
        timeout: 60_000,
        ...ofetchOptions,
        params: {
          // TODO: spread ofetchOptions?.searchParams
          src: 'initial_load'
        }
      }
    })
  }

  public async getUsers(userIds: string[], ofetchOptions?: OfetchOptions) {
    return this.fetch<notion.RecordValues<notion.User>>({
      endpoint: 'getRecordValues',
      body: {
        requests: userIds.map((id) => ({ id, table: 'notion_user' }))
      },
      ofetchOptions
    })
  }

  public async getCustomEmojis({
    apiBaseUrl = 'https://api.notion.com/v1',
    notionVersion = '2026-03-11',
    ofetchOptions
  }: {
    apiBaseUrl?: string
    notionVersion?: string
    ofetchOptions?: OfetchOptions
  } = {}): Promise<types.ListCustomEmojisResponse> {
    if (!this._authToken) {
      throw new Error(
        'NotionAPI.getCustomEmojis requires authToken (or process.env.NOTION_TOKEN)'
      )
    }

    return this.fetch<types.ListCustomEmojisResponse>({
      apiBaseUrl: apiBaseUrl.replace(/\/+$/, ''), // remove trailing slash if present
      headers: {
        Authorization: `Bearer ${this._authToken}`,
        'Notion-Version': notionVersion
      },
      endpoint: 'custom_emojis',
      method: 'GET',
      ofetchOptions
    })
  }

  public async getBlocks(blockIds: string[], ofetchOptions?: OfetchOptions) {
    return this.fetch<notion.PageChunk>({
      endpoint: 'syncRecordValuesMain',
      body: {
        requests: blockIds.map((blockId) => ({
          // TODO: when to use table 'space' vs 'block'?
          table: 'block',
          id: blockId,
          version: -1
        }))
      },
      ofetchOptions
    })
  }

  public async getSignedFileUrls(
    urls: types.SignedUrlRequest[],
    ofetchOptions?: OfetchOptions
  ) {
    return this.fetch<types.SignedUrlResponse>({
      endpoint: 'getSignedFileUrls',
      body: {
        urls
      },
      ofetchOptions
    })
  }

  public async search(
    params: notion.SearchParams,
    ofetchOptions?: OfetchOptions
  ) {
    const body = {
      type: 'BlocksInAncestor',
      source: 'quick_find_public',
      ancestorId: parsePageId(params.ancestorId),
      sort: {
        field: 'relevance'
      },
      limit: params.limit || 20,
      query: params.query,
      filters: {
        isDeletedOnly: false,
        isNavigableOnly: false,
        excludeTemplates: true,
        requireEditPermissions: false,
        includePublicPagesWithoutExplicitAccess: true,
        ancestors: [],
        createdBy: [],
        editedBy: [],
        lastEditedTime: {},
        createdTime: {},
        ...params.filters
      }
    }

    return this.fetch<notion.SearchResults>({
      endpoint: 'search',
      body,
      ofetchOptions
    })
  }

  public async fetch<T>({
    endpoint,
    body,
    method = 'POST',
    apiBaseUrl = this._apiBaseUrl,
    ofetchOptions,
    headers: clientHeaders
  }: {
    endpoint: string
    body?: object
    method?: 'GET' | 'POST'
    apiBaseUrl?: string
    ofetchOptions?: OfetchOptions
    headers?: HeadersInit
  }): Promise<T> {
    const headers = new Headers({
      'User-Agent': 'notion-client (+https://github.com/NotionX/react-notion-x)'
    })

    for (const source of [
      clientHeaders,
      this._ofetchOptions?.headers,
      ofetchOptions?.headers
    ]) {
      new Headers(source).forEach((value, name) => {
        headers.set(name, value)
      })
    }

    headers.set('Content-Type', 'application/json')

    if (this._authToken) {
      headers.set('cookie', `token_v2=${this._authToken}`)
    }

    if (this._activeUser) {
      headers.set('x-notion-active-user-header', this._activeUser)
    }

    const url = `${apiBaseUrl}/${endpoint}`

    /*     const res = await ky.post(url, {
      mode: 'no-cors',
      ...this._ofetchOptions,
      ...ofetchOptions,
      json: body,
      headers
    }) */

    // TODO: we're awaiting the first fetch and then separately awaiting
    // `res.json()` because there seems to be some weird error which repros
    // sporadically when loading collections where the body is already used.
    // No idea why, but from my testing, separating these into two separate
    // steps seems to fix the issue locally for me...
    // console.log(endpoint, { bodyUsed: res.bodyUsed })

    /* return res.json<T>() */

    // Notion rate-limits aggressively, and `ofetch` doesn't retry payload
    // methods by default, so retry with exponential backoff unless the caller
    // has opted out.
    const retry =
      ofetchOptions?.retry ?? this._ofetchOptions?.retry ?? defaultMaxRetries

    const maxRetries = typeof retry === 'number' ? retry : defaultMaxRetries

    const res = ofetch<T, ResponseType>(url, {
      method,
      mode: 'no-cors',
      retryStatusCodes: defaultRetryStatusCodes,
      retryDelay: (context) => getRetryDelay(context, maxRetries),
      ...this._ofetchOptions,
      ...ofetchOptions,
      body,
      headers,
      retry
    })

    return (await res) as T
  }
}
