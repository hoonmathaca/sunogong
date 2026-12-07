-- =====================================================================
-- 2026-12-07 · 선생님 답변 글 한도를 2,000자 → 8,000자
-- =====================================================================
--  · 왜: 관리자 질문함의 「✅ AI 답변으로 완료」가 AI 풀이(최대 8,000자)를 그대로
--    선생님 답변(answer)으로 옮겨 담는다. 예전 2,000자 제약이면 긴 풀이가 잘린다.
--  · 기존 계약은 그대로다 — 한도만 넓히므로 앱·훈출이 쓰던 값은 모두 유효하다.
--  · 실행: Supabase 대시보드(qdzlenhmhszdsnygslhp) → SQL Editor 에 붙여 실행
--  · 되돌리기: 아래 «되돌리기» 주석 참고
-- =====================================================================

alter table public.study_questions drop constraint if exists study_questions_answer_len;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'study_questions_answer_len'
      and conrelid = 'public.study_questions'::regclass
  ) then
    alter table public.study_questions
      add constraint study_questions_answer_len
      check (answer is null or length(answer) <= 8000);
  end if;
end $$;

-- 확인용
-- select pg_get_constraintdef(oid) from pg_constraint
--  where conname = 'study_questions_answer_len';

-- 되돌리기 (필요할 때만 — 2,000자가 넘는 답변이 있으면 먼저 실패한다)
-- alter table public.study_questions drop constraint if exists study_questions_answer_len;
-- alter table public.study_questions
--   add constraint study_questions_answer_len check (answer is null or length(answer) <= 2000);
