import { useCallback, useEffect, useRef, type CompositionEvent, type FormEvent, type RefObject } from 'react'
import { commitImeValue } from '../lib/imeInput'

type Field = HTMLInputElement | HTMLTextAreaElement

export interface ImeFieldOptions {
  /** 바깥에서 보는 값 (칩 문구·지우기·다른 항목 열기 같은 외부 변경을 반영한다) */
  value: string
  onValueChange: (next: string) => void
  /** 최대 글자 수 — 조합이 끝난 뒤에 자른다 */
  maxLength?: number
}

export interface ImeFieldProps<T extends Field> {
  ref: RefObject<T>
  /** 처음 값만 알려 준다 (이후 타이핑은 브라우저가 관리 → 조합 중 덮어쓰기 없음) */
  defaultValue: string
  onInput: (event: FormEvent<T>) => void
  onCompositionStart: () => void
  onCompositionEnd: (event: CompositionEvent<T>) => void
}

/**
 * 한글 조합 중에도 입력칸이 깜빡이지 않게 하는 훅.
 *
 * - 입력칸은 uncontrolled(`defaultValue`)로 두어 React 가 조합 중인 DOM 값을 되돌리지 않는다.
 * - 타이핑은 onInput 으로만 상태에 알린다(조합 중에는 자르지 않는다).
 * - 바깥 값이 바뀌면 조합 중이 아닐 때만 DOM 에 반영하고, 조합 중이면 끝난 뒤에 반영한다.
 */
export function useImeField<T extends Field>({
  value,
  onValueChange,
  maxLength,
}: ImeFieldOptions): ImeFieldProps<T> {
  const ref = useRef<T | null>(null)
  const composing = useRef(false)
  /** 마지막으로 부모에 알린 값 — 이 값과 같은 렌더는 "내가 쓴 것"이라 DOM 을 건드리지 않는다 */
  const emitted = useRef(value)
  /** 조합 중에 들어온 바깥 값 (조합이 끝나면 반영) */
  const pending = useRef<string | null>(null)

  /** 현재 DOM 값을 상태로 확정한다 (조합이 끝났을 때·일반 입력일 때) */
  const commit = useCallback(
    (raw: string) => {
      const next = commitImeValue(raw, maxLength)
      const node = ref.current
      if (node && node.value !== next) node.value = next
      emitted.current = next
      onValueChange(next)
    },
    [maxLength, onValueChange],
  )

  /* 바깥 값이 바뀌었을 때만 DOM 에 써 준다 (타이머 리렌더링으로는 절대 건드리지 않는다) */
  useEffect(() => {
    if (value === emitted.current) return
    if (composing.current) {
      pending.current = value
      return
    }
    emitted.current = value
    const node = ref.current
    if (node && node.value !== value) node.value = value
  }, [value])

  const onInput = (event: FormEvent<T>) => {
    const raw = event.currentTarget.value
    if (composing.current) {
      /* 조합 중 — DOM 은 IME 가 관리한다. 상태만 따라가고 여기서 값을 고치지 않는다 */
      emitted.current = raw
      onValueChange(raw)
      return
    }
    commit(raw)
  }

  const onCompositionStart = () => {
    composing.current = true
  }

  const onCompositionEnd = (event: CompositionEvent<T>) => {
    composing.current = false
    const waiting = pending.current
    pending.current = null
    if (waiting !== null) {
      emitted.current = waiting
      const node = ref.current
      if (node && node.value !== waiting) node.value = waiting
      onValueChange(waiting)
      return
    }
    commit(event.currentTarget.value)
  }

  return { ref, defaultValue: value, onInput, onCompositionStart, onCompositionEnd }
}
