import type * as types from 'notion-types'

/**
 * Attempts to find a valid date from a given property.
 */
export const getDateValue = (prop: unknown): types.FormattedDate | null => {
  if (Array.isArray(prop)) {
    const items: unknown[] = prop

    if (items[0] === 'd') {
      return items[1] as types.FormattedDate
    } else {
      for (const v of items) {
        const value = getDateValue(v)

        if (value) {
          return value
        }
      }
    }
  }

  return null
}
