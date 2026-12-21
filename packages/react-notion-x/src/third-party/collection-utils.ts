import { format } from 'date-fns/format'
import type {
  Collection,
  CollectionQueryResult,
  CollectionView,
  PropertyID
} from 'notion-types'

type GroupValue =
  | string
  | number
  | boolean
  | {
      value?: string | number | boolean
      range?: { start_date?: string; end_date?: string }
    }

export interface LegacyCollectionGroup {
  property: PropertyID
  hidden: boolean
  value: { type: string; value?: GroupValue }
}

export type LegacyCollectionData = CollectionQueryResult & {
  [key: `results:${string}:${string}`]:
    | { blockIds?: string[]; total: number }
    | undefined
}

export function getCollectionGroups(
  collection: Collection,
  collectionView: CollectionView,
  collectionData: CollectionQueryResult
) {
  const viewFormat = collectionView?.format as
    | { collection_groups?: LegacyCollectionGroup[] }
    | undefined

  const elems = viewFormat?.collection_groups || []
  const legacyData = collectionData as LegacyCollectionData

  return elems.map(({ property, hidden, value: { value, type } }) => {
    const isUncategorizedValue = value === undefined
    const entry = value && typeof value === 'object' ? value : undefined
    const isDateValue = entry?.range

    // TODO: review dates reducers
    const queryLabel = isUncategorizedValue
      ? 'uncategorized'
      : isDateValue
        ? isDateValue.start_date || isDateValue.end_date
        : entry?.value || value

    const collectionGroup =
      legacyData[`results:${type}:${stringifyCollectionGroup(queryLabel)}`]

    let queryValue =
      !isUncategorizedValue && (isDateValue || entry?.value || value)

    let schema = collection.schema[property]

    // Checkbox boolen value must be Yes||No
    if (type === 'checkbox' && value) {
      queryValue = 'Yes'
    }

    if (isDateValue) {
      schema = {
        type: 'text',
        name: 'text'
      }

      // TODO: review dates format based on value.type ('week'|'month'|'year')
      queryValue = format(
        new Date(queryLabel as string),
        'MMM d, yyyy hh:mm aa'
      )
    }

    return {
      summaryProps: undefined,
      detailsProps: undefined,
      collectionGroup,
      schema,
      value: queryValue || 'No description',
      hidden,
      collection,
      collectionView,
      collectionData,
      blockIds: collectionGroup?.blockIds
    }
  })
}

export function stringifyCollectionGroup(value: GroupValue | undefined) {
  // Notion's legacy results keys use the default coercion of JSON objects.
  return typeof value === 'object'
    ? Object.prototype.toString.call(value)
    : String(value)
}
