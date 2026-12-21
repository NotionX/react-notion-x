import type { Block } from 'notion-types'

import { useNotionContext } from '../context'
import SvgTypeGitHub from '../icons/type-github'
import { cs, formatNotionDateTime } from '../utils'
import { MentionPreviewCard } from './mention-preview-card'

function readAttribute(attributes: unknown, id: string): unknown {
  if (!Array.isArray(attributes)) return undefined

  const attribute = (attributes as unknown[]).find(
    (item) => item && typeof item === 'object' && 'id' in item && item.id === id
  )

  if (!attribute || typeof attribute !== 'object' || !('values' in attribute)) {
    return undefined
  }

  const values: unknown = attribute.values
  return Array.isArray(values) ? values[0] : undefined
}

// External Object Instance
export function EOI({
  block,
  inline,
  className
}: {
  block: Block
  inline?: boolean
  className?: string
}) {
  const { components } = useNotionContext()

  const Link = components.Link as React.ElementType<
    React.ComponentPropsWithoutRef<'a'>
  >

  const format: unknown = block.format

  if (
    !format ||
    typeof format !== 'object' ||
    !('original_url' in format) ||
    typeof format.original_url !== 'string' ||
    !format.original_url ||
    !('attributes' in format) ||
    !format.attributes
  ) {
    return null
  }

  const originalUrl = format.original_url
  const attributes = format.attributes

  const domain =
    'domain' in format && typeof format.domain === 'string'
      ? format.domain
      : undefined

  const rawTitle = readAttribute(attributes, 'title')
  const rawOwner = readAttribute(attributes, 'owner')
  const title = typeof rawTitle === 'string' ? rawTitle : ''
  let owner = typeof rawOwner === 'string' ? rawOwner : undefined

  const update: unknown = readAttribute(attributes, 'updated_at')

  const lastUpdated =
    update &&
    typeof update === 'object' &&
    'start_date' in update &&
    typeof update.start_date === 'string'
      ? formatNotionDateTime({
          type: 'datetime',
          start_date: update.start_date,
          start_time:
            'start_time' in update && typeof update.start_time === 'string'
              ? update.start_time
              : undefined
        })
      : null

  let externalImage: React.ReactNode

  switch (domain) {
    case 'github.com':
      externalImage = <SvgTypeGitHub />

      if (owner) {
        const parts = owner.split('/')
        owner = parts.at(-1)
      }

      break

    default:
      if (process.env.NODE_ENV !== 'production') {
        console.log(
          `Unsupported external_object_instance domain "${domain}"`,
          JSON.stringify(block, null, 2)
        )
      }

      return null
  }

  return (
    <Link
      target='_blank'
      rel='noopener noreferrer'
      href={originalUrl}
      className={cs(
        'notion-external',
        inline ? 'notion-external-mention' : 'notion-external-block notion-row',
        className
      )}
    >
      {externalImage && (
        <div className='notion-external-image'>{externalImage}</div>
      )}

      <div className='notion-external-description'>
        <div className='notion-external-title'>{title}</div>
        {!inline && owner ? (
          <div className='notion-external-block-desc'>
            {owner}
            {lastUpdated && <span> • </span>}
            {lastUpdated && `Updated ${lastUpdated}`}
          </div>
        ) : null}
        {inline && (owner || lastUpdated) && (
          <MentionPreviewCard
            title={title}
            owner={owner}
            lastUpdated={lastUpdated}
            domain={domain}
            externalImage={externalImage}
          />
        )}
      </div>
    </Link>
  )
}
