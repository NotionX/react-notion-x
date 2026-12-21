import type {
  Block,
  Collection,
  CollectionView,
  NotionMapBox,
  User
} from 'notion-types'

// This helper unboxes a block value in a generic way which became necessary
// after Notion changed their API for some blocks to be doubly-nested.
// https://github.com/NotionX/react-notion-x/issues/682

export function getBlockValue<
  T extends Block | Collection | CollectionView | User
>(block: T | NotionMapBox<T> | undefined): T | undefined {
  let value: unknown = block

  while (typeof value === 'object' && value !== null) {
    if ('value' in value && value.value) {
      value = value.value
      continue
    }

    if ('id' in value && value.id) {
      // Notion's outer boxes contain the same value T as a raw record.
      return value as T
    }

    break
  }

  return undefined
}
