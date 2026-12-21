import type * as types from 'notion-types'
import { getPageBreadcrumbs } from 'notion-utils'
import React from 'react'
import { useHotkeys } from 'react-hotkeys-hook'

import { useNotionContext } from '../context'
import { SearchIcon } from '../icons/search-icon'
import type { SearchNotionFn } from '../types'
import { cs } from '../utils'
import { PageIcon } from './page-icon'
import { SearchDialog } from './search-dialog'

export function Header({
  block
}: {
  block: types.CollectionViewPageBlock | types.PageBlock
}) {
  return (
    <header className='notion-header'>
      <div className='notion-nav-header'>
        <Breadcrumbs block={block} />
        <Search block={block} />
      </div>
    </header>
  )
}

export function Breadcrumbs({
  block,
  rootOnly = false
}: {
  block: types.Block
  rootOnly?: boolean
}) {
  const { recordMap, mapPageUrl, components } = useNotionContext()

  const breadcrumbs = React.useMemo(() => {
    const tempBreadcrumbs = getPageBreadcrumbs(recordMap, block.id)

    if (rootOnly) {
      return tempBreadcrumbs?.slice(0, 1) ?? []
    }

    return tempBreadcrumbs
  }, [recordMap, block.id, rootOnly])

  return (
    <div className='breadcrumbs' key='breadcrumbs'>
      {breadcrumbs?.map((breadcrumb, index: number) => {
        if (!breadcrumb) {
          return null
        }

        const PageLink = components.PageLink as React.ElementType<
          React.ComponentPropsWithoutRef<'a'>
        >

        const className = cs('breadcrumb', breadcrumb.active && 'active')

        const content = (
          <>
            {breadcrumb.icon && (
              <PageIcon className='icon' block={breadcrumb.block} />
            )}
            {breadcrumb.title && (
              <span className='title'>{breadcrumb.title}</span>
            )}
          </>
        )

        return (
          <React.Fragment key={breadcrumb.pageId}>
            {breadcrumb.active ? (
              <div className={className}>{content}</div>
            ) : (
              <PageLink
                className={className}
                href={mapPageUrl(breadcrumb.pageId)}
              >
                {content}
              </PageLink>
            )}

            {index < breadcrumbs.length - 1 && (
              <span className='spacer'>/</span>
            )}
          </React.Fragment>
        )
      })}
    </div>
  )
}

export function Search({
  block,
  search,
  title = 'Search'
}: {
  block: types.Block
  search?: SearchNotionFn
  title?: React.ReactNode
}) {
  const { searchNotion, rootPageId, isShowingSearch, onHideSearch } =
    useNotionContext()

  const onSearchNotion = search || searchNotion

  const [isSearchOpen, setIsSearchOpen] = React.useState(isShowingSearch)

  React.useEffect(() => {
    setIsSearchOpen(isShowingSearch)
  }, [isShowingSearch])

  const onOpenSearch = React.useCallback(() => {
    setIsSearchOpen(true)
  }, [])

  const onCloseSearch = React.useCallback(() => {
    setIsSearchOpen(false)

    if (onHideSearch) {
      onHideSearch()
    }
  }, [onHideSearch])

  useHotkeys('cmd+p', (event) => {
    onOpenSearch()
    event.preventDefault()
    event.stopPropagation()
  })

  useHotkeys('cmd+k', (event) => {
    onOpenSearch()
    event.preventDefault()
    event.stopPropagation()
  })

  const hasSearch = !!onSearchNotion

  return (
    <>
      {hasSearch && (
        <div
          role='button'
          tabIndex={0}
          className={cs('breadcrumb', 'button', 'notion-search-button')}
          onClick={onOpenSearch}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault()
              onOpenSearch()
            }
          }}
        >
          <SearchIcon className='searchIcon' />

          {title && <span className='title'>{title}</span>}
        </div>
      )}

      {isSearchOpen && hasSearch && (
        <SearchDialog
          isOpen={isSearchOpen}
          rootBlockId={rootPageId || block?.id}
          onClose={onCloseSearch}
          searchNotion={onSearchNotion}
        />
      )}
    </>
  )
}
