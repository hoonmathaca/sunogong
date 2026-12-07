/**
 * 떠 있는 창(모달) 목록 — 안드로이드 뒤로가기가 앱을 끄지 않고 창부터 닫게 한다.
 *
 * 2026-12-07 제보: 학생이 오늘 학원 공부 「문제 수」를 적는 창에서 뒤로가기를 누르면
 * `뒤로가기 한 번 더 누르면 종료됩니다` 안내가 뜨고, 한 번 더 누르면 4자리 코드 화면으로
 * 튕겨 나갔다(적던 숫자도 사라졌다). 창이 떠 있는데 뒤로가기가 '앱 종료'로 가는 것이 원인이라,
 *   · 창은 열릴 때 자기 닫기 함수를 여기에 등록하고
 *   · 학생 화면(StudentApp)의 뒤로가기 처리는 **창이 떠 있으면 그 창부터 닫는다**.
 *
 * 여러 겹(숙제 제출 창 위의 사진 확인 창 등)이면 **마지막에 뜬 창**부터 닫는다.
 * 화면 없이 확인할 수 있게 순수 함수 묶음(`createModalStack`)으로 둔다.
 */

export interface ModalStackEntry {
  id: number
  close: () => void
}

export interface ModalStack {
  /** 창이 떴다 — 닫기 함수를 등록하고, 등록을 푸는 함수를 돌려준다 */
  push: (close: () => void) => () => void
  /** 등록 해제 (창이 스스로 닫혔을 때) */
  remove: (id: number) => void
  /** 지금 떠 있는 창 수 */
  count: () => number
  /** 마지막에 뜬 창 하나를 닫는다 — 닫을 창이 없으면 false */
  closeTop: () => boolean
  /** 모두 지운다 (화면이 통째로 바뀔 때의 안전장치) */
  clear: () => void
}

export function createModalStack(onError?: (error: unknown) => void): ModalStack {
  let entries: ModalStackEntry[] = []
  let seq = 0

  const remove = (id: number) => {
    entries = entries.filter((entry) => entry.id !== id)
  }

  return {
    push: (close) => {
      const entry: ModalStackEntry = { id: (seq += 1), close }
      entries = [...entries, entry]
      let removed = false
      return () => {
        if (removed) return
        removed = true
        remove(entry.id)
      }
    },
    remove,
    count: () => entries.length,
    closeTop: () => {
      const top = entries[entries.length - 1]
      if (!top) return false
      /* 먼저 목록에서 빼 두어, 닫는 함수가 화면을 다시 그려도 두 번 닫히지 않게 한다 */
      remove(top.id)
      try {
        top.close()
      } catch (error) {
        onError?.(error)
      }
      return true
    },
    clear: () => {
      entries = []
    },
  }
}

/** 앱에서 쓰는 하나짜리 목록 — 모든 창이 같은 것을 나눠 쓴다 */
export const modalStack: ModalStack = createModalStack((error) =>
  console.warn('[sunogong] 창 닫기 실패:', error),
)

/** 학생 화면(StudentApp)의 뒤로가기에서 부른다 — 창이 떠 있었으면 그 창을 닫고 true */
export function closeTopModal(): boolean {
  return modalStack.closeTop()
}
