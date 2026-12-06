/**
 * 아이폰 사진(.heic / .heif) 다루기.
 *
 * 안드로이드 크롬·데스크톱 크롬은 HEIC 를 그려 주지 못해서 엑박이 된다.
 *   · 올릴 때   : 준비 단계에서 읽지 못하면 heic2any 로 JPEG 로 바꾼 뒤 줄여서 올린다
 *   · 볼 때     : 이미 올라간 .heic 사진은 받아서 JPEG Blob 으로 바꿔 <img> 에 건다
 *
 * heic2any 는 1.3MB 짜리(libheif wasm 포함)라, HEIC 를 실제로 만났을 때만
 * `import('heic2any')` 로 조각을 내려받는다(JPG·PNG 만 쓰는 학생은 받지 않는다).
 * libheif 디코딩은 메모리를 크게 쓰므로 한 번에 한 장씩 차례로 바꾼다.
 */
import { fitInside } from './questionBoard'

const HEIC_MIME = new Set(['image/heic', 'image/heif', 'image/heic-sequence', 'image/heif-sequence'])
const HEIC_EXT = /\.(heic|heif)$/i

/** 화면에 띄울 때 줄일 긴 변 (폰 사진 원본은 필요 없다) */
export const HEIC_DISPLAY_MAX_SIZE = 1600
const HEIC_DISPLAY_QUALITY = 0.86
/** 올릴 때 원본 화질로 한 번 풀었다가 다시 줄인다 (이후 압축은 부르는 쪽이 정한다) */
const HEIC_UPLOAD_QUALITY = 0.92

/** 파일 이름·Storage 경로·서명 URL 이 .heic / .heif 인지 (물음표 뒤는 무시) */
export function isHeicName(name: string | null | undefined): boolean {
  if (!name) return false
  const clean = name.split(/[?#]/)[0] ?? ''
  return HEIC_EXT.test(clean)
}

/** 고른 파일이 아이폰 사진인지 — MIME 이 비어 오는 경우가 있어 확장자도 본다 */
export function isHeicFile(file: { type?: string; name?: string } | null | undefined): boolean {
  if (!file) return false
  const type = (file.type ?? '').split(';')[0].trim().toLowerCase()
  if (HEIC_MIME.has(type)) return true
  return isHeicName(file.name)
}

export type Heic2Any = (options: {
  blob: Blob
  toType?: string
  quality?: number
  multiple?: boolean
  gifInterval?: number
}) => Promise<Blob | Blob[]>

let heic2anyLoader: Promise<Heic2Any> | null = null

/** heic2any 를 필요할 때만 내려받는다 (실패하면 다음에 다시 시도) */
function loadHeic2Any(): Promise<Heic2Any> {
  if (!heic2anyLoader) {
    heic2anyLoader = import('heic2any')
      .then((module) => {
        const candidate = (module as unknown as { default?: Heic2Any }).default ?? (module as unknown as Heic2Any)
        if (typeof candidate !== 'function') throw new Error('heic2any_unavailable')
        return candidate
      })
      .catch((error) => {
        heic2anyLoader = null
        throw error
      })
  }
  return heic2anyLoader
}

/** libheif 는 무거우니 한 장씩 — 여러 장을 동시에 바꾸면 메모리가 크게 는다 */
let queue: Promise<unknown> = Promise.resolve()

function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const next = queue.then(task, task)
  queue = next.catch(() => undefined)
  return next
}

/** HEIC/HEIF Blob → JPEG Blob (원본 해상도) */
export async function heicToJpeg(source: Blob, quality = HEIC_UPLOAD_QUALITY): Promise<Blob> {
  const convert = await loadHeic2Any()
  const result = await enqueue(() => convert({ blob: source, toType: 'image/jpeg', quality }))
  const blob = Array.isArray(result) ? result[0] : result
  if (!blob || typeof blob.size !== 'number') throw new Error('heic_convert_empty')
  if (blob.type === 'image/jpeg') return blob
  return new Blob([blob], { type: 'image/jpeg' })
}

/** 사진 Blob 을 긴 변 maxSize 로 줄여 JPEG 로 (캔버스를 못 쓰면 원본 그대로) */
export async function shrinkToJpeg(blob: Blob, maxSize: number, quality: number): Promise<Blob> {
  if (typeof document === 'undefined' || typeof createImageBitmap !== 'function') return blob
  let bitmap: ImageBitmap | null = null
  try {
    /* 큰 사진만 디코딩 단계에서 줄인다 (작은 사진을 억지로 늘리지 않는다) */
    const big = blob.size > 400 * 1024
    bitmap = big
      ? await createImageBitmap(blob, {
          resizeWidth: maxSize,
          resizeQuality: 'medium',
          imageOrientation: 'from-image',
        } as ImageBitmapOptions)
      : await createImageBitmap(blob, { imageOrientation: 'from-image' } as ImageBitmapOptions)
    /* 아주 세로로 긴 사진은 가로 기준 축소가 오히려 키운다 → 세로 기준으로 다시 */
    if (big && bitmap.width >= maxSize && bitmap.height > maxSize * 2.5) {
      bitmap.close()
      bitmap = await createImageBitmap(blob, {
        resizeHeight: maxSize,
        resizeQuality: 'medium',
        imageOrientation: 'from-image',
      } as ImageBitmapOptions)
    }
    const size = fitInside(bitmap.width, bitmap.height, maxSize)
    const canvas = document.createElement('canvas')
    canvas.width = size.width
    canvas.height = size.height
    const context = canvas.getContext('2d')
    if (!context) return blob
    context.drawImage(bitmap, 0, 0, size.width, size.height)
    const out = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((result) => resolve(result), 'image/jpeg', quality)
    })
    canvas.width = 0
    canvas.height = 0
    return out ?? blob
  } catch {
    return blob
  } finally {
    try {
      bitmap?.close()
    } catch {
      /* 이미 닫혔다 */
    }
  }
}

/* ------------------------------------------------------------------ */
/* 이미 올라간 .heic 사진 보기                                          */
/* ------------------------------------------------------------------ */

/**
 * 바꾼 사진을 잠깐 기억해 둔다 — 관리자 창을 닫았다 열어도 다시 풀지 않게.
 * (objectURL 이 아니라 Blob 을 담는다. objectURL 은 화면이 닫힐 때 돌려준다)
 */
const displayCache = new Map<string, Blob>()
const DISPLAY_CACHE_MAX = 24

function rememberDisplay(key: string, blob: Blob): void {
  if (displayCache.has(key)) displayCache.delete(key)
  displayCache.set(key, blob)
  while (displayCache.size > DISPLAY_CACHE_MAX) {
    const oldest = displayCache.keys().next().value
    if (oldest === undefined) break
    displayCache.delete(oldest)
  }
}

/** already 바꿔 둔 사진 (없으면 undefined) */
export function cachedHeicDisplay(key: string): Blob | undefined {
  return displayCache.get(key)
}

/**
 * 서명 URL 을 받아 HEIC 면 화면용 JPEG Blob 으로 바꾼다.
 * HEIC 가 아니면 받지 않고 null 을 돌려준다(그냥 <img src> 로 그리면 된다).
 */
export async function heicDisplayBlob(url: string): Promise<Blob | null> {
  if (!isHeicName(url)) return null
  const cached = displayCache.get(url)
  if (cached) return cached
  const response = await fetch(url)
  if (!response.ok) throw new Error(`heic_fetch_${response.status}`)
  const source = await response.blob()
  const jpeg = await heicToJpeg(source)
  const small = await shrinkToJpeg(jpeg, HEIC_DISPLAY_MAX_SIZE, HEIC_DISPLAY_QUALITY)
  rememberDisplay(url, small)
  return small
}
