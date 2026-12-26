import type { ExtendedRecordMap } from 'notion-types'
import { expect, test } from 'vitest'

import { getPageBreadcrumbs } from './get-page-breadcrumbs'

const spaceId = '00000000-0000-4000-8000-000000000000'
const rootPageId = '11111111-1111-4111-8111-111111111111'
const databaseId = '22222222-2222-4222-8222-222222222222'
const collectionId = '33333333-3333-4333-8333-333333333333'
const viewId = '44444444-4444-4444-8444-444444444444'
const rowPageId = '55555555-5555-4555-8555-555555555555'
const inlineDatabaseId = '66666666-6666-4666-8666-666666666666'
const inlineCollectionId = '77777777-7777-4777-8777-777777777777'
const inlineRowPageId = '88888888-8888-4888-8888-888888888888'

const record = (value: Record<string, unknown>) => ({
  role: 'reader',
  value: { alive: true, space_id: spaceId, ...value }
})

const recordMap = {
  block: {
    [rootPageId]: record({
      id: rootPageId,
      type: 'page',
      parent_id: spaceId,
      parent_table: 'space',
      properties: { title: [['Home']] },
      format: { page_icon: '🏠' },
      content: [databaseId, inlineDatabaseId]
    }),
    // Full-page database
    [databaseId]: record({
      id: databaseId,
      type: 'collection_view_page',
      parent_id: rootPageId,
      parent_table: 'block',
      collection_id: collectionId,
      view_ids: [viewId]
    }),
    [rowPageId]: record({
      id: rowPageId,
      type: 'page',
      parent_id: collectionId,
      parent_table: 'collection',
      properties: { title: [['Row page']] }
    }),
    // Inline database inside the root page
    [inlineDatabaseId]: record({
      id: inlineDatabaseId,
      type: 'collection_view',
      parent_id: rootPageId,
      parent_table: 'block',
      collection_id: inlineCollectionId,
      view_ids: [viewId]
    }),
    [inlineRowPageId]: record({
      id: inlineRowPageId,
      type: 'page',
      parent_id: inlineCollectionId,
      parent_table: 'collection',
      properties: { title: [['Inline row page']] }
    })
  },
  collection: {
    [collectionId]: record({
      id: collectionId,
      parent_id: databaseId,
      parent_table: 'block',
      name: [['Tasks']],
      icon: '✅',
      schema: { title: { name: 'Name', type: 'title' } }
    }),
    [inlineCollectionId]: record({
      id: inlineCollectionId,
      parent_id: inlineDatabaseId,
      parent_table: 'block',
      name: [['Inline tasks']],
      schema: { title: { name: 'Name', type: 'title' } }
    })
  },
  collection_view: {},
  collection_query: {},
  notion_user: {},
  signed_urls: {}
} as unknown as ExtendedRecordMap

const summarize = (breadcrumbs: ReturnType<typeof getPageBreadcrumbs>) =>
  breadcrumbs?.map(({ pageId, title, icon, active }) => ({
    pageId,
    title,
    icon,
    active
  }))

test('includes the parent database of a page inside a full-page database', () => {
  expect(summarize(getPageBreadcrumbs(recordMap, rowPageId))).toEqual([
    { pageId: rootPageId, title: 'Home', icon: '🏠', active: false },
    { pageId: databaseId, title: 'Tasks', icon: '✅', active: false },
    { pageId: rowPageId, title: 'Row page', icon: null, active: true }
  ])
})

test('starts from the database when it is the active page', () => {
  expect(summarize(getPageBreadcrumbs(recordMap, databaseId))).toEqual([
    { pageId: rootPageId, title: 'Home', icon: '🏠', active: false },
    { pageId: databaseId, title: 'Tasks', icon: '✅', active: true }
  ])
})

test('links a page inside an inline database to the page containing it', () => {
  expect(summarize(getPageBreadcrumbs(recordMap, inlineRowPageId))).toEqual([
    { pageId: rootPageId, title: 'Home', icon: '🏠', active: false },
    {
      pageId: inlineRowPageId,
      title: 'Inline row page',
      icon: null,
      active: true
    }
  ])
})
