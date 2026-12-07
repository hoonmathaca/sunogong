-- =====================================================================
-- 2026-12-07 · 과정 선택 + Claude Haiku 5.5 AI 질문 답변 (선오공 단독)
-- =====================================================================
--  · 훈출(hoonmath-app)과 같은 Supabase 를 쓰므로, 기존 study_questions 컬럼·RPC 계약은
--    손대지 않고 **nullable 칸 다섯 개만** 더한다. (훈출은 이 칸들을 몰라도 그대로 동작)
--
--    curriculum      학생이 고른 과정 (예: '중1-2', '공통수학1') — 질문을 올릴 때 함께 저장
--    ai_answer       Claude Haiku 5.5 가 쓴 단계별 풀이 (한 번 만들면 저장해 두고 다시 부르지 않는다)
--    ai_answered_at  AI 풀이를 만든 시각
--    ai_model        풀이에 쓴 모델 이름 (예: 'claude-haiku-5-5')
--    ai_started_at   지금 만드는 중 표시 — 같은 질문을 두 번 부르지 않게 하는 잠금
--
--  · 실행: Supabase 대시보드(qdzlenhmhszdsnygslhp) → SQL Editor 에 붙여 실행
--  · 되돌리기: 아래 «되돌리기» 주석 참고 (AI 칸만 지우면 되고 질문·답변은 그대로 남는다)
-- =====================================================================

alter table public.study_questions add column if not exists curriculum     text;
alter table public.study_questions add column if not exists ai_answer      text;
alter table public.study_questions add column if not exists ai_answered_at timestamptz;
alter table public.study_questions add column if not exists ai_model       text;
alter table public.study_questions add column if not exists ai_started_at  timestamptz;

-- 과정 이름은 40자까지 (앱의 COURSE 목록보다 넉넉하게), AI 풀이는 8,000자까지
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'study_questions_curriculum_len'
      and conrelid = 'public.study_questions'::regclass
  ) then
    alter table public.study_questions
      add constraint study_questions_curriculum_len
      check (curriculum is null or length(btrim(curriculum)) between 1 and 40);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'study_questions_ai_answer_len'
      and conrelid = 'public.study_questions'::regclass
  ) then
    alter table public.study_questions
      add constraint study_questions_ai_answer_len
      check (ai_answer is null or length(ai_answer) <= 8000);
  end if;
end $$;

-- 학생 한 명이 하루에 AI 풀이를 몇 개 받았는지 세는 데 쓴다 (하루 한도 방어)
create index if not exists study_questions_ai_day_idx
  on public.study_questions (student_id, ai_answered_at desc)
  where ai_answered_at is not null;

-- 확인용
-- select column_name, data_type from information_schema.columns
--  where table_name = 'study_questions' and column_name in
--        ('curriculum','ai_answer','ai_answered_at','ai_model','ai_started_at');
-- select count(*) filter (where ai_answer is not null) as ai_done,
--        count(*) filter (where curriculum is not null) as with_course
--   from public.study_questions;

-- 되돌리기 (필요할 때만)
-- alter table public.study_questions drop constraint if exists study_questions_ai_answer_len;
-- alter table public.study_questions drop constraint if exists study_questions_curriculum_len;
-- drop index if exists public.study_questions_ai_day_idx;
-- alter table public.study_questions
--   drop column if exists curriculum,
--   drop column if exists ai_answer,
--   drop column if exists ai_answered_at,
--   drop column if exists ai_model,
--   drop column if exists ai_started_at;
