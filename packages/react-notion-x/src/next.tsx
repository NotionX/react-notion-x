import React from 'react'
import isEqual from 'react-fast-compare'

interface NextImageBridgeProps extends Omit<
  React.ComponentPropsWithoutRef<'img'>,
  'src'
> {
  src?: unknown
  width?: number | string
  height?: number | string
  fill?: boolean
  preload?: boolean
  priority?: boolean
  [key: string]: unknown
}

interface NextLinkBridgeProps extends Omit<
  React.ComponentPropsWithoutRef<'a'>,
  'href'
> {
  href?: unknown
  as?: unknown
  passHref?: boolean
  prefetch?: boolean | null
  replace?: boolean
  scroll?: boolean
  shallow?: boolean
  locale?: string | false
}

export const wrapNextImage = (NextImage: React.ElementType) => {
  return React.memo(function ReactNotionXNextImage({
    src,
    alt = '',

    width,
    height,

    className,

    fill,
    preload,
    priority,
    loading,

    ...rest
  }: NextImageBridgeProps) {
    const hasIntrinsicSize =
      typeof width === 'number' &&
      width > 0 &&
      typeof height === 'number' &&
      height > 0

    const shouldFill = fill ?? !hasIntrinsicSize
    const shouldPreload = preload ?? priority

    return (
      <NextImage
        className={className}
        src={src}
        alt={alt}
        width={shouldFill ? undefined : width}
        height={shouldFill ? undefined : height}
        fill={shouldFill}
        preload={shouldPreload || undefined}
        loading={shouldPreload ? undefined : loading}
        {...rest}
      />
    )
  }, isEqual)
}

export function wrapNextLink(NextLink: React.ElementType) {
  return ({
    href,
    as,
    passHref,
    prefetch,
    replace,
    scroll,
    shallow,
    locale,
    children,
    ...linkProps
  }: NextLinkBridgeProps) => {
    return (
      <NextLink
        href={href}
        as={as}
        passHref={passHref}
        prefetch={prefetch}
        replace={replace}
        scroll={scroll}
        shallow={shallow}
        locale={locale}
        legacyBehavior
      >
        <a {...linkProps}>{children}</a>
      </NextLink>
    )
  }
}
