import type { ExtendedRecordMap } from 'notion-types'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'

import { NotionRenderer } from './renderer'

const pageId = '9f7259c2-c03f-44e9-b03b-02a9847cf0bf'
const defaultPageCover = 'https://example.com/default-cover.jpg'
const ownPageCover = 'https://example.com/own-cover.jpg'

function renderPageCover(format: Record<string, unknown>) {
  const recordMap = {
    block: {
      [pageId]: {
        role: 'reader',
        value: {
          id: pageId,
          type: 'page',
          parent_table: 'space',
          properties: { title: [['Page cover']] },
          format
        }
      }
    },
    collection: {},
    collection_view: {},
    collection_query: {},
    notion_user: {},
    signed_urls: {}
  } as unknown as ExtendedRecordMap

  const html = renderToStaticMarkup(
    <NotionRenderer
      recordMap={recordMap}
      fullPage
      disableHeader
      defaultPageCover={defaultPageCover}
      defaultPageCoverPosition={0.25}
    />
  )

  const image = html.match(/<img[^>]*notion-page-cover[^>]*>/)?.[0]

  return {
    src: image?.match(/src="([^"]*)"/)?.[1],
    objectPosition: image?.match(/object-position:([^;"]*)/)?.[1]
  }
}

test('ignores the position of a removed page cover', () => {
  expect(renderPageCover({ page_cover_position: 0.75 })).toEqual({
    src: defaultPageCover,
    objectPosition: 'center 75%'
  })
})

test("uses the position of the page's own cover", () => {
  expect(
    renderPageCover({ page_cover: ownPageCover, page_cover_position: 0.75 })
  ).toEqual({
    src: ownPageCover,
    objectPosition: 'center 25%'
  })
})

test("falls back to the default position when the page's own cover has none", () => {
  expect(renderPageCover({ page_cover: ownPageCover })).toEqual({
    src: ownPageCover,
    objectPosition: 'center 75%'
  })
})
