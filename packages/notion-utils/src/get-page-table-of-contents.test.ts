import type { ExtendedRecordMap, PageBlock } from 'notion-types'
import { expect, test } from 'vitest'

import { getPageTableOfContents } from './get-page-table-of-contents'

const pageId = '11111111-1111-4111-8111-111111111111'
const calloutId = '22222222-2222-4222-8222-222222222222'
const outerHeaderId = '33333333-3333-4333-8333-333333333333'
const calloutHeaderId = '44444444-4444-4444-8444-444444444444'
const calloutTextId = '55555555-5555-4555-8555-555555555555'

const block = (value: Record<string, unknown>) => ({
  role: 'reader',
  value: { alive: true, parent_table: 'block', ...value }
})

test('includes headings nested inside callouts', () => {
  const recordMap = {
    block: {
      [pageId]: block({
        id: pageId,
        type: 'page',
        parent_id: 'space-id',
        parent_table: 'space',
        properties: { title: [['Page']] },
        content: [outerHeaderId, calloutId]
      }),
      [outerHeaderId]: block({
        id: outerHeaderId,
        type: 'header',
        parent_id: pageId,
        properties: { title: [['Outer heading']] }
      }),
      [calloutId]: block({
        id: calloutId,
        type: 'callout',
        parent_id: pageId,
        format: { page_icon: '💡', block_color: 'gray_background' },
        properties: { title: [['Callout']] },
        content: [calloutHeaderId, calloutTextId]
      }),
      [calloutHeaderId]: block({
        id: calloutHeaderId,
        type: 'sub_header',
        parent_id: calloutId,
        properties: { title: [['Callout heading']] }
      }),
      [calloutTextId]: block({
        id: calloutTextId,
        type: 'text',
        parent_id: calloutId,
        properties: { title: [['Some text']] }
      })
    },
    collection: {},
    collection_view: {},
    collection_query: {},
    notion_user: {},
    signed_urls: {}
  } as unknown as ExtendedRecordMap

  const page = recordMap.block[pageId]!.value as PageBlock

  expect(getPageTableOfContents(page, recordMap)).toEqual([
    {
      id: outerHeaderId,
      type: 'header',
      text: 'Outer heading',
      indentLevel: 0
    },
    {
      id: calloutHeaderId,
      type: 'sub_header',
      text: 'Callout heading',
      indentLevel: 1
    }
  ])
})
