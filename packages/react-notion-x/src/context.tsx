import type mediumZoom from '@fisch0920/medium-zoom'
import type { ExtendedRecordMap } from 'notion-types'
import {
  defaultMapImageUrl,
  defaultMapPageUrl,
  isPublicNotionBlock,
  resolveDefaultImageUrl
} from 'notion-utils'
import React from 'react'

import { AssetWrapper } from './components/asset-wrapper'
import { Checkbox as DefaultCheckbox } from './components/checkbox'
import { Header } from './components/header'
import { wrapNextImage, wrapNextLink } from './next'
import type {
  MapImageUrlFn,
  MapPageUrlFn,
  NotionComponents,
  SearchNotionFn
} from './types'

export interface NotionContext {
  recordMap: ExtendedRecordMap
  components: NotionComponents

  mapPageUrl: MapPageUrlFn
  mapImageUrl: MapImageUrlFn
  searchNotion?: SearchNotionFn
  isShowingSearch?: boolean
  onHideSearch?: () => void

  rootPageId?: string
  rootDomain?: string

  fullPage: boolean
  darkMode: boolean
  previewImages: boolean
  forceCustomImages: boolean
  showCollectionViewDropdown: boolean
  linkTableTitleProperties: boolean
  isLinkCollectionToUrlProperty: boolean
  alignCenter: boolean

  showTableOfContents: boolean
  minTableOfContentsItems: number
  tableOfContentsTitle?: string | null

  defaultPageIcon?: string | null
  defaultPageCover?: string | null
  defaultPageCoverPosition?: number

  zoom: ReturnType<typeof mediumZoom> | null
}

export interface PartialNotionContext {
  recordMap?: ExtendedRecordMap
  components?: Partial<NotionComponents>

  mapPageUrl?: MapPageUrlFn
  mapImageUrl?: MapImageUrlFn
  searchNotion?: SearchNotionFn
  isShowingSearch?: boolean
  onHideSearch?: () => void

  rootPageId?: string
  rootDomain?: string

  fullPage?: boolean
  darkMode?: boolean
  previewImages?: boolean
  forceCustomImages?: boolean
  showCollectionViewDropdown?: boolean
  linkTableTitleProperties?: boolean
  isLinkCollectionToUrlProperty?: boolean
  alignCenter?: boolean

  showTableOfContents?: boolean
  minTableOfContentsItems?: number
  tableOfContentsTitle?: string | null

  defaultPageIcon?: string | null
  defaultPageCover?: string | null
  defaultPageCoverPosition?: number

  zoom?: ReturnType<typeof mediumZoom> | null
}

function DefaultLink({
  children,
  ...props
}: React.ComponentPropsWithoutRef<'a'>) {
  return (
    <a target='_blank' rel='noopener noreferrer' {...props}>
      {children}
    </a>
  )
}

const DefaultLinkMemo = React.memo(DefaultLink)

function DefaultPageLink({
  children,
  ...props
}: React.ComponentPropsWithoutRef<'a'>) {
  return <a {...props}>{children}</a>
}

const DefaultPageLinkMemo = React.memo(DefaultPageLink)

function DefaultEmbed(props: React.ComponentProps<typeof AssetWrapper>) {
  return <AssetWrapper {...props} />
}

const DefaultHeader = Header

export function dummyLink({
  href: _href,
  rel: _rel,
  target: _target,
  title: _title,
  ...rest
}: React.ComponentPropsWithoutRef<'a'>) {
  return <span {...rest} />
}

const dummyComponent = (name: string) => () => {
  console.warn(
    `Warning: using empty component "${name}" (you should override this in NotionRenderer.components)`
  )

  return null
}

// TODO: should we use React.memo here?
// https://reactjs.org/docs/react-api.html#reactmemo
const dummyOverrideFn = (_: unknown, defaultValueFn: () => React.ReactNode) =>
  defaultValueFn()

const defaultComponents: NotionComponents = {
  Image: null, // disable custom images by default
  Link: DefaultLinkMemo,
  PageLink: DefaultPageLinkMemo,
  Checkbox: DefaultCheckbox,
  Callout: undefined, // use the built-in callout rendering by default
  Button: undefined, // use the built-in button rendering by default

  Code: dummyComponent('Code'),
  Equation: dummyComponent('Equation'),

  Collection: dummyComponent('Collection'),
  Property: undefined, // use the built-in property rendering by default

  propertyTextValue: dummyOverrideFn,
  propertySelectValue: dummyOverrideFn,
  propertyRelationValue: dummyOverrideFn,
  propertyFormulaValue: dummyOverrideFn,
  propertyTitleValue: dummyOverrideFn,
  propertyPersonValue: dummyOverrideFn,
  propertyFileValue: dummyOverrideFn,
  propertyCheckboxValue: dummyOverrideFn,
  propertyUrlValue: dummyOverrideFn,
  propertyEmailValue: dummyOverrideFn,
  propertyPhoneNumberValue: dummyOverrideFn,
  propertyNumberValue: dummyOverrideFn,
  propertyLastEditedTimeValue: dummyOverrideFn,
  propertyCreatedTimeValue: dummyOverrideFn,
  propertyDateValue: dummyOverrideFn,
  propertyAutoIncrementIdValue: dummyOverrideFn,

  Pdf: dummyComponent('Pdf'),
  Tweet: dummyComponent('Tweet'),
  Modal: dummyComponent('Modal'),

  Header: DefaultHeader,
  Embed: DefaultEmbed
}

const defaultNotionContext: NotionContext = {
  recordMap: {
    block: {},
    collection: {},
    collection_view: {},
    collection_query: {},
    notion_user: {},
    signed_urls: {}
  },

  components: defaultComponents,

  mapPageUrl: defaultMapPageUrl(),
  mapImageUrl: defaultMapImageUrl,
  searchNotion: undefined,
  isShowingSearch: false,
  onHideSearch: undefined,

  fullPage: false,
  darkMode: false,
  previewImages: false,
  forceCustomImages: false,
  showCollectionViewDropdown: true,
  linkTableTitleProperties: true,
  isLinkCollectionToUrlProperty: false,
  alignCenter: true,

  showTableOfContents: false,
  minTableOfContentsItems: 3,

  defaultPageIcon: null,
  defaultPageCover: null,
  defaultPageCoverPosition: 0.5,

  zoom: null
}

const ctx = React.createContext<NotionContext>(defaultNotionContext)
const defaultImageMapperMarker = Symbol('defaultImageMapper')

const isDefaultImageMapper = (mapper?: MapImageUrlFn): boolean =>
  mapper === undefined ||
  mapper === defaultMapImageUrl ||
  Boolean(
    (
      mapper as
        | (MapImageUrlFn & { [defaultImageMapperMarker]?: boolean })
        | undefined
    )?.[defaultImageMapperMarker]
  )

export function NotionContextProvider({
  components: themeComponents = {},
  children,
  mapPageUrl,
  mapImageUrl,
  rootPageId,
  recordMap = defaultNotionContext.recordMap,
  ...rest
}: PartialNotionContext & {
  children?: React.ReactNode
}) {
  for (const key of Object.keys(rest) as Array<keyof typeof rest>) {
    if (rest[key] === undefined) {
      delete rest[key]
    }
  }

  const wrappedThemeComponents = React.useMemo(
    () => ({
      ...themeComponents
    }),
    [themeComponents]
  )

  if (wrappedThemeComponents.nextImage) {
    wrappedThemeComponents.Image = wrapNextImage(
      wrappedThemeComponents.nextImage
    )
  }

  if (wrappedThemeComponents.nextLink) {
    wrappedThemeComponents.nextLink = wrapNextLink(
      wrappedThemeComponents.nextLink
    )
  }

  // ensure the user can't override default components with falsy values
  // since it would result in very difficult-to-debug react errors
  for (const key of Object.keys(wrappedThemeComponents) as Array<
    keyof NotionComponents
  >) {
    if (!wrappedThemeComponents[key]) {
      delete wrappedThemeComponents[key]
    }
  }

  const resolvedMapImageUrl = React.useMemo<MapImageUrlFn>(() => {
    const resolveImageUrl: MapImageUrlFn = (url, block) =>
      resolveDefaultImageUrl(url, block, {
        // Public blocks use stable sources because cached signatures expire.
        // Private blocks retain usable signatures because the anonymous image
        // proxy may not have permission to resolve their assets.
        isPublic: isPublicNotionBlock(recordMap, block.id, rootPageId),
        signedUrls: recordMap.signed_urls
      })

    if (isDefaultImageMapper(mapImageUrl)) {
      Object.defineProperty(resolveImageUrl, defaultImageMapperMarker, {
        value: true
      })

      return resolveImageUrl
    }

    const mapper = mapImageUrl!
    return (url, block) => mapper(resolveImageUrl(url, block), block)
  }, [mapImageUrl, recordMap, rootPageId])

  const value = React.useMemo(
    () => ({
      ...defaultNotionContext,
      ...rest,
      recordMap,
      rootPageId,
      mapPageUrl: mapPageUrl ?? defaultMapPageUrl(rootPageId),
      mapImageUrl: resolvedMapImageUrl,
      components: { ...defaultComponents, ...wrappedThemeComponents }
    }),
    [
      mapPageUrl,
      recordMap,
      resolvedMapImageUrl,
      wrappedThemeComponents,
      rootPageId,
      rest
    ]
  )

  return <ctx.Provider value={value}>{children}</ctx.Provider>
}

export const NotionContextConsumer = ctx.Consumer

export const useNotionContext = (): NotionContext => {
  return React.useContext(ctx)
}
