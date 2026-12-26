import type { Block, CalloutBlock, PageBlock } from 'notion-types'
import {
  getBlockIcon,
  getBlockTitle,
  notionImageProxyOrigin
} from 'notion-utils'
import React from 'react'

import { useNotionContext } from '../context'
import { DefaultPageIcon } from '../icons/default-page-icon'
import { cs, isUrl } from '../utils'
import { LazyImage } from './lazy-image'

const isIconBlock = (value: Block): value is PageBlock | CalloutBlock => {
  return (
    value.type === 'page' ||
    value.type === 'callout' ||
    value.type === 'collection_view' ||
    value.type === 'collection_view_page'
  )
}

export function PageIconImpl({
  block,
  className,
  inline = true,
  hideDefaultIcon = false,
  defaultIcon
}: {
  block: Block
  className?: string
  inline?: boolean
  hideDefaultIcon?: boolean
  defaultIcon?: string | null
}) {
  const { alignCenter, mapImageUrl, recordMap, darkMode } = useNotionContext()
  let isImage = false
  let content: React.ReactNode = null

  if (isIconBlock(block)) {
    const icon = getBlockIcon(block, recordMap)?.trim() || defaultIcon
    const title = getBlockTitle(block, recordMap)

    if (icon && isUrl(icon)) {
      const url = mapImageUrl(icon, block)
      isImage = true

      content = (
        <LazyImage
          src={url}
          alt={title || 'page icon'}
          className={cs(className, 'notion-page-icon')}
          fill={true}
          sizes={inline ? '24px' : '124px'}
        />
      )
    } else if (icon && icon.startsWith('/icons/')) {
      const url = `${notionImageProxyOrigin}${icon}?mode=${darkMode ? 'dark' : 'light'}`

      content = (
        <LazyImage
          src={url}
          alt={title || 'page icon'}
          className={cs(className, 'notion-page-icon')}
          fill={true}
          sizes={inline ? '24px' : '124px'}
        />
      )
    } else if (!icon) {
      if (!hideDefaultIcon) {
        isImage = true

        content = (
          <DefaultPageIcon
            className={cs(className, 'notion-page-icon')}
            role='img'
            aria-label={title || 'page icon'}
          />
        )
      }
    } else {
      isImage = false

      content = (
        <span
          className={cs(className, 'notion-page-icon')}
          role='img'
          aria-label={icon}
        >
          {icon}
        </span>
      )
    }
  }

  if (!content) {
    return null
  }

  return (
    <div
      className={cs(
        inline ? 'notion-page-icon-inline' : 'notion-page-icon-hero',
        isImage ? 'notion-page-icon-image' : 'notion-page-icon-span',
        alignCenter
          ? 'notion-page-icon--align-center'
          : 'notion-page-icon--align-left'
      )}
    >
      {content}
    </div>
  )
}

export const PageIcon = React.memo(PageIconImpl)
