import { useEffect, useState, type ImgHTMLAttributes, type ReactNode } from 'react'
import { cachedHeicDisplay, heicDisplayBlob, isHeicName } from '../lib/heic'

/**
 * 사진 한 장의 화면용 주소.
 * `.heic`/`.heif` 는 안드로이드·데스크톱 크롬이 그리지 못하므로 받아서 JPEG 으로 바꾼 주소를 준다.
 * 바꾸는 동안은 `converting`, 바꾸지 못하면 `failed`(이때는 원본 주소를 그대로 쓴다 — 사파리는 그릴 수 있다).
 */
export interface PhotoSource {
  src: string | null
  converting: boolean
  failed: boolean
}

export function usePhotoSrc(url: string | null | undefined): PhotoSource {
  const [state, setState] = useState<PhotoSource>(() => ({
    src: url ?? null,
    converting: Boolean(url) && isHeicName(url) && !cachedHeicDisplay(url ?? ''),
    failed: false,
  }))

  useEffect(() => {
    if (typeof URL === 'undefined') return undefined
    if (!url) {
      setState({ src: null, converting: false, failed: false })
      return undefined
    }
    if (!isHeicName(url)) {
      setState({ src: url, converting: false, failed: false })
      return undefined
    }

    let alive = true
    let objectUrl: string | null = null
    const cleanup = () => {
      alive = false
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl)
        objectUrl = null
      }
    }

    const cached = cachedHeicDisplay(url)
    if (cached) {
      objectUrl = URL.createObjectURL(cached)
      setState({ src: objectUrl, converting: false, failed: false })
      return cleanup
    }

    setState({ src: null, converting: true, failed: false })
    heicDisplayBlob(url)
      .then((blob) => {
        if (!alive) return
        if (!blob) {
          setState({ src: url, converting: false, failed: false })
          return
        }
        objectUrl = URL.createObjectURL(blob)
        setState({ src: objectUrl, converting: false, failed: false })
      })
      .catch(() => {
        if (!alive) return
        /* 바꾸지 못해도 원본 주소로 한 번 걸어 본다 (HEIC 를 그릴 수 있는 브라우저도 있다) */
        setState({ src: url, converting: false, failed: true })
      })

    return cleanup
  }, [url])

  return state
}

interface PhotoImageProps extends Omit<ImgHTMLAttributes<HTMLImageElement>, 'src' | 'alt'> {
  src: string | null | undefined
  alt: string
  /** HEIC 를 바꾸는 동안 글자 자리를 지켜 줄 것 (없으면 아무것도 그리지 않는다) */
  fallback?: ReactNode
}

/** 사진 한 장 — .heic/.heif 도 바꿔서 그려 준다 */
export function PhotoImage({ src, alt, fallback = null, ...rest }: PhotoImageProps): JSX.Element {
  const photo = usePhotoSrc(src)
  if (!photo.src) return <>{fallback}</>
  return <img {...rest} src={photo.src} alt={alt} />
}
