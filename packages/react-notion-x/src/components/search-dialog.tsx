import type * as types from 'notion-types'
import throttle from 'lodash.throttle'
import { getBlockParentPage, getBlockTitle, getBlockValue } from 'notion-utils'
import React from 'react'

import { NotionContextConsumer, NotionContextProvider } from '../context'
import { ClearIcon } from '../icons/clear-icon'
import { LoadingIcon } from '../icons/loading-icon'
import { SearchIcon } from '../icons/search-icon'
import { cs } from '../utils'
import { PageTitle } from './page-title'

interface SearchDialogProps {
  isOpen: boolean
  rootBlockId: string
  onClose: () => void
  searchNotion: (params: types.SearchParams) => Promise<types.SearchResults>
}

interface ResolvedSearch {
  recordMap: types.ExtendedRecordMap
  results: { id: string; page: types.Block; highlightHtml?: string }[]
  total: number
}

type SearchModal = React.ComponentType<
  React.PropsWithChildren<{
    isOpen: boolean
    contentLabel: string
    className: string
    overlayClassName: string
    onRequestClose: () => void
    onAfterOpen: () => void
  }>
>

export class SearchDialog extends React.Component<SearchDialogProps> {
  override state: {
    isLoading: boolean
    query: string
    searchResult: ResolvedSearch | null
    searchError: boolean
  } = {
    isLoading: false,
    query: '',
    searchResult: null,
    searchError: false
  }

  _inputRef = React.createRef<HTMLInputElement>()
  _search = throttle(() => void this._searchImpl(), 1000)

  override componentDidMount() {
    void this._warmupSearch().catch(() => {})
  }

  override componentWillUnmount() {
    this._search.cancel()
  }

  override render() {
    const { isOpen, onClose } = this.props
    const { isLoading, query, searchResult, searchError } = this.state

    const hasQuery = !!query.trim()

    return (
      <NotionContextConsumer>
        {(ctx) => {
          const { components, defaultPageIcon, mapPageUrl } = ctx
          const Modal = components.Modal as SearchModal

          const PageLink = components.PageLink as React.ComponentType<
            React.PropsWithChildren<{ className: string; href: string }>
          >

          return (
            <Modal
              isOpen={isOpen}
              contentLabel='Search'
              className='notion-search'
              overlayClassName='notion-search-overlay'
              onRequestClose={onClose}
              onAfterOpen={this._onAfterOpen}
            >
              <div className='quickFindMenu'>
                <div className='searchBar'>
                  <div className='inlineIcon'>
                    {isLoading ? (
                      <LoadingIcon className='loadingIcon' />
                    ) : (
                      <SearchIcon />
                    )}
                  </div>

                  <input
                    className='searchInput'
                    placeholder='Search'
                    value={query}
                    ref={this._inputRef}
                    onChange={this._onChangeQuery}
                  />

                  {query && (
                    <div
                      role='button'
                      tabIndex={0}
                      aria-label='Clear search'
                      onKeyDown={this._onClearKeyDown}
                      className='clearButton'
                      onClick={this._onClearQuery}
                    >
                      <ClearIcon className='clearIcon' />
                    </div>
                  )}
                </div>

                {hasQuery && searchResult && (
                  <>
                    {searchResult.results.length ? (
                      <NotionContextProvider
                        {...ctx}
                        // TODO
                        recordMap={searchResult.recordMap}
                      >
                        <div className='resultsPane'>
                          {searchResult.results.map((result) => (
                            <PageLink
                              key={result.id}
                              className={cs('result', 'notion-page-link')}
                              href={mapPageUrl(
                                result.page.id,
                                // TODO
                                searchResult.recordMap
                              )}
                            >
                              <PageTitle
                                block={result.page}
                                defaultIcon={defaultPageIcon}
                              />

                              {result.highlightHtml && (
                                <div
                                  className='notion-search-result-highlight'
                                  dangerouslySetInnerHTML={{
                                    __html: result.highlightHtml
                                  }}
                                />
                              )}
                            </PageLink>
                          ))}
                        </div>

                        <footer className='resultsFooter'>
                          <div>
                            <span className='resultsCount'>
                              {searchResult.total}
                            </span>

                            {searchResult.total === 1 ? ' result' : ' results'}
                          </div>
                        </footer>
                      </NotionContextProvider>
                    ) : (
                      <div className='noResultsPane'>
                        <div className='noResults'>No results</div>
                        <div className='noResultsDetail'>
                          Try different search terms
                        </div>
                      </div>
                    )}
                  </>
                )}

                {hasQuery && !searchResult && searchError && (
                  <div className='noResultsPane'>
                    <div className='noResults'>Search error</div>
                  </div>
                )}
              </div>
            </Modal>
          )
        }}
      </NotionContextConsumer>
    )
  }

  _onAfterOpen = () => {
    if (this._inputRef.current) {
      this._inputRef.current.focus()
    }
  }

  _onChangeQuery = (event: React.ChangeEvent<HTMLInputElement>) => {
    this._setQuery(event.currentTarget.value)
  }

  _setQuery = (query: string) => {
    this.setState({ query })

    if (!query.trim()) {
      this.setState({
        isLoading: false,
        searchResult: null,
        searchError: false
      })
    } else {
      this._search()
    }
  }

  _onClearQuery = () => this._setQuery('')

  _onClearKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      this._onClearQuery()
    }
  }

  _warmupSearch = async () => {
    const { searchNotion, rootBlockId } = this.props

    // search is generally implemented as a serverless function wrapping the notion
    // private API, upon opening the search dialog, so we eagerly invoke an empty
    // search in order to warm up the serverless lambda
    await searchNotion({
      query: '',
      ancestorId: rootBlockId
    })
  }

  _searchImpl = async () => {
    const { searchNotion, rootBlockId } = this.props
    const { query } = this.state

    if (!query.trim()) {
      this.setState({
        isLoading: false,
        searchResult: null,
        searchError: false
      })

      return
    }

    this.setState({ isLoading: true })

    let searchResult: ResolvedSearch | null = null
    let searchError = false

    try {
      const result = await searchNotion({
        query,
        ancestorId: rootBlockId
      })

      if (
        ('error' in result && result.error) ||
        ('errorId' in result && result.errorId)
      ) {
        searchError = true
      } else {
        const recordMap: types.ExtendedRecordMap = {
          collection_query: {},
          signed_urls: {},
          ...result.recordMap,
          collection: result.recordMap.collection ?? {},
          collection_view: result.recordMap.collection_view ?? {},
          notion_user: result.recordMap.notion_user ?? {}
        }

        const results = new Map<string, ResolvedSearch['results'][number]>()

        for (const hit of result.results) {
          const block = getBlockValue(recordMap.block[hit.id])
          if (!block || !getBlockTitle(block, recordMap)) continue

          const page =
            getBlockParentPage(block, recordMap, { inclusive: true }) || block

          if (!page.id) continue

          const highlightHtml = hit.highlight?.text
            ?.replaceAll(/<gzknfouu>/gi, '<b>')
            .replaceAll(/<\/gzknfouu>/gi, '</b>')

          results.set(page.id, { id: hit.id, page, highlightHtml })
        }

        searchResult = {
          recordMap,
          results: [...results.values()],
          total: result.total
        }
      }
    } catch {
      searchError = true
    }

    if (this.state.query === query) {
      this.setState({ isLoading: false, searchResult, searchError })
    }
  }
}
