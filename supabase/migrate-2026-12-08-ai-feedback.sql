-- =====================================================================
-- 2026-12-08 · AI 풀이를 읽은 학생의 반응 (😊 이해가 됐어요 / 🤔 그래도 모르겠어요)
-- =====================================================================
--  · 학생이 AI 풀이를 보고 스스로 표시한다. 선생님(원장님)은 「그래도 모르겠어요」만
--    골라서 볼 수 있어, 정말 설명이 필요한 질문부터 답할 수 있다.
--  · 훈출(hoonmath-app)과 같은 Supabase 를 쓰므로 기존 칸·RPC 계약은 손대지 않고
--    **nullable 칸 두 개**만 더한다. (훈출은 이 칸들을 몰라도 그대로 동작)
--
--    ai_feedback     학생이 고른 반응 — 'understood' | 'still_confused' (아직 안 골랐으면 null)
--    ai_feedback_at  학생이 고른 시각
--
--  · 학생이 고치는 길은 RPC 하나로만 둔다 (자기 질문에만, 선생님 답변이 달리기 전에만).
--  · 실행: Supabase 대시보드 → SQL Editor 에 붙여 실행 (여러 번 실행해도 안전)
--  · 되돌리기: 아래 «되돌리기» 주석 참고 (새 칸만 지우면 되고 질문·답변은 그대로 남는다)
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. 칸 추가 (기존 데이터는 모두 null)
-- ---------------------------------------------------------------------
alter table public.study_questions add column if not exists ai_feedback    text;
alter table public.study_questions add column if not exists ai_feedback_at timestamptz;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'study_questions_ai_feedback_check'
      and conrelid = 'public.study_questions'::regclass
  ) then
    alter table public.study_questions
      add constraint study_questions_ai_feedback_check
      check (ai_feedback is null or ai_feedback in ('understood', 'still_confused'));
  end if;
end $$;

-- 관리자 질문함이 「그래도 모르겠어요」를 골라 볼 때 쓴다
create index if not exists study_questions_ai_feedback_idx
  on public.study_questions (ai_feedback)
  where ai_feedback is not null;

-- ---------------------------------------------------------------------
-- 2. 학생이 자기 질문의 AI 풀이 반응을 남기는 함수
--    · 앱은 익명 키(anon)로 동작하므로 anon 도 실행할 수 있어야 한다.
--    · 남의 질문은 건드릴 수 없다 (학생 id 가 질문의 student_id 와 같아야 한다).
--    · AI 풀이가 없거나 이미 선생님 답변이 달린 질문은 받지 않는다.
--    · 반환형은 public.study_questions 그대로 (앱이 그대로 목록에 덮어쓴다)
-- ---------------------------------------------------------------------
create or replace function public.set_question_ai_feedback(
  p_question_id uuid,
  p_student_id  uuid,
  p_feedback    text
) returns public.study_questions
language plpgsql
security definer
set search_path = public
as $$
declare
  q public.study_questions;
  v_feedback text := nullif(btrim(coalesce(p_feedback, '')), '');
begin
  if v_feedback is null or v_feedback not in ('understood', 'still_confused') then
    raise exception 'ai_feedback_invalid' using errcode = 'P0001';
  end if;

  select * into q from public.study_questions where id = p_question_id for update;
  if not found then
    raise exception 'question_not_found' using errcode = 'P0002';
  end if;

  if q.student_id is distinct from p_student_id then
    raise exception 'question_not_owner' using errcode = 'P0003';
  end if;

  if q.answered_at is not null then
    raise exception 'question_already_answered' using errcode = 'P0004';
  end if;

  if btrim(coalesce(q.ai_answer, '')) = '' then
    raise exception 'question_ai_answer_missing' using errcode = 'P0005';
  end if;

  update public.study_questions
     set ai_feedback    = v_feedback,
         ai_feedback_at = now(),
         updated_at     = now()
   where id = q.id
   returning * into q;

  return q;
end;
$$;

grant execute on function public.set_question_ai_feedback(uuid, uuid, text) to anon, authenticated;

-- ---------------------------------------------------------------------
-- 3. 확인용 (주석을 풀어 실행해 보세요)
-- ---------------------------------------------------------------------
-- select column_name, data_type from information_schema.columns
--  where table_name = 'study_questions' and column_name like 'ai_feedback%';
-- select ai_feedback, count(*) from public.study_questions group by ai_feedback;

-- 되돌리기 (필요할 때만)
-- drop function if exists public.set_question_ai_feedback(uuid, uuid, text);
-- drop index if exists public.study_questions_ai_feedback_idx;
-- alter table public.study_questions drop constraint if exists study_questions_ai_feedback_check;
-- alter table public.study_questions
--   drop column if exists ai_feedback,
--   drop column if exists ai_feedback_at;
