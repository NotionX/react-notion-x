import ky from 'ky'
import lqip from 'lqip-modern'
import type {
  ExtendedRecordMap,
  PreviewImage,
  PreviewImageMap
} from 'notion-types'
import { defaultMapImageUrl, getPageImageUrls } from 'notion-utils'
import pMap from 'p-map'
import pMemoize from 'p-memoize'

// NOTE: this is just an example of how to pre-compute preview images.
// Depending on how many images you're working with, this can potentially be
// very expensive to recompute, so in production we recommend that you cache
// the preview image results in a key-value database of your choosing.
// If you're not sure where to start, check out https://github.com/jaredwray/keyv

export async function getPreviewImageMap(
  recordMap: ExtendedRecordMap
): Promise<PreviewImageMap> {
  const urls: string[] = getPageImageUrls(recordMap, {
    mapImageUrl: defaultMapImageUrl
  })

  const previewImagesMap = Object.fromEntries(
    await pMap(urls, async (url) => [url, await getPreviewImage(url)], {
      concurrency: 8
    })
  )

  return previewImagesMap
}

async function createPreviewImage(url: string): Promise<PreviewImage | null> {
  try {
    const body = await ky(url).arrayBuffer()
    const result = await lqip(body)
    console.log('lqip', { originalUrl: url, ...result.metadata })

    return {
      originalWidth: result.metadata.originalWidth,
      originalHeight: result.metadata.originalHeight,
      dataURIBase64: result.metadata.dataURIBase64
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err)

    if (message === 'Input buffer contains unsupported image format') {
      return null
    }

    console.warn('failed to create preview image', url, message)
    return null
  }
}

export const getPreviewImage = pMemoize(createPreviewImage)
