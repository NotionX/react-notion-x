import type * as types from 'notion-types'

import type { IPropertyProps } from './third-party/property'

export type MapPageUrlFn = (
  pageId: string,
  recordMap?: types.ExtendedRecordMap
) => string

export type MapImageUrlFn = (
  url: string | undefined,
  block: types.Block
) => string | undefined

export type SearchNotionFn = (
  params: types.SearchParams
) => Promise<types.SearchResults>

export interface PropertyOverrideProps extends IPropertyProps {
  key?: number
  value?: string
  option?: types.SelectOption
  color?: string
}

// Custom renderers may declare a more specific prop shape for a single kind
// of property, so retain bivariant JSX-style callback compatibility.
export type ComponentOverrideFn = {
  bivarianceHack(
    props: PropertyOverrideProps,
    defaultValueFn: () => React.ReactNode
  ): React.ReactNode
}['bivarianceHack']

export interface NotionComponents {
  Image: React.ElementType | null
  Link: React.ElementType
  PageLink: React.ElementType
  Checkbox: React.FC<{ isChecked: boolean; blockId?: string }>

  // blocks
  Code: React.ElementType
  Equation: React.ElementType
  Callout?: React.ElementType
  Button?: React.ComponentType<{
    blockId: string
    block: types.ButtonBlock
    className?: string
  }>

  // collection
  Collection: React.ElementType
  Property?: React.ElementType

  propertyTextValue: ComponentOverrideFn
  propertySelectValue: ComponentOverrideFn
  propertyRelationValue: ComponentOverrideFn
  propertyFormulaValue: ComponentOverrideFn
  propertyTitleValue: ComponentOverrideFn
  propertyPersonValue: ComponentOverrideFn
  propertyFileValue: ComponentOverrideFn
  propertyCheckboxValue: ComponentOverrideFn
  propertyUrlValue: ComponentOverrideFn
  propertyEmailValue: ComponentOverrideFn
  propertyPhoneNumberValue: ComponentOverrideFn
  propertyNumberValue: ComponentOverrideFn
  propertyLastEditedTimeValue: ComponentOverrideFn
  propertyCreatedTimeValue: ComponentOverrideFn
  propertyDateValue: ComponentOverrideFn
  propertyAutoIncrementIdValue: ComponentOverrideFn

  // assets
  Pdf: React.ElementType
  Tweet: React.ElementType
  Modal: React.ElementType
  Embed: React.ElementType

  // page navigation
  Header: React.ElementType

  // optional next.js-specific overrides
  nextImage?: React.ElementType
  nextLink?: React.ElementType
}

export interface CollectionViewProps {
  collection: types.Collection
  collectionView: types.CollectionView
  collectionData: types.CollectionQueryResult
  padding?: number
  width?: number
}

export interface CollectionCardProps {
  collection: types.Collection
  block: types.PageBlock
  cover: types.CollectionCardCover
  coverSize: types.CollectionCardCoverSize
  coverAspect: types.CollectionCardCoverAspect
  properties?: Array<{
    property: types.PropertyID
    visible: boolean
  }>
  className?: string
}

export interface CollectionGroupProps {
  collection: types.Collection
  collectionViewComponent: React.ElementType
  collectionGroup?: { blockIds?: string[]; total: number }
  hidden: boolean
  schema?: types.CollectionPropertySchema
  value: unknown
  summaryProps?: React.ComponentPropsWithoutRef<'summary'>
  detailsProps?: React.ComponentPropsWithoutRef<'details'>
}
