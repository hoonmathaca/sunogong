-- =====================================================================
--  선오공 — 2026-12-02 「친구들의 질문방」 마이그레이션
--
--  선생님이 답변(설명 영상)을 달 때 「질문방 제목」을 적고 「친구들에게 공개」를
--  켜면, 학생 화면 「친구들의 질문방」에 그 제목이 올라가고 학생들이 눌러서
--  질문 + 선생님 설명을 본다.
--
--  · 새 표를 만들지 않고 study_questions 에 세 칸만 더한다.
--  · 답변 완료 후 7일 자동 정리는 그대로 둔다 (공개한 질문도 7일 뒤 함께 정리).
--  · 여러 번 실행해도 안전하며, 기존 학생·질문 데이터는 건드리지 않는다.
--
--  Supabase Dashboard > SQL Editor 에 그대로 붙여넣고 실행하거나
--  Management API 로 실행한다.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. 질문방 칸 (제목 · 공개 여부 · 공개한 시각)
-- ---------------------------------------------------------------------
alter table public.study_questions add column if not exists room_title        text;
alter table public.study_questions add column if not exists room_published    boolean not null default false;
alter table public.study_questions add column if not exists room_published_at timestamptz;

-- 제목은 공백을 뺀 1~40자 (비우면 공개할 수 없다 — 앱은 비면 질문 요약으로 채운다)
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'study_questions_room_title_len'
      and conrelid = 'public.study_questions'::regclass
  ) then
    alter table public.study_questions
      add constraint study_questions_room_title_len
      check (room_title is null or length(btrim(room_title)) between 1 and 40);
  end if;
end $$;

-- 학생 화면 목록: 공개된 것만, 최근 공개 순
create index if not exists study_questions_room_idx
  on public.study_questions (room_published_at desc)
  where room_published;

-- ---------------------------------------------------------------------
-- 2. 공개/가리기 함수 — 제목 다듬기 + 답변 있는 것만 공개
--    (관리자 화면은 앱 안 비밀번호로 입장하므로 anon 도 실행 가능하게 둔다)
-- ---------------------------------------------------------------------
create or replace function public.set_question_room(
  p_question_id uuid,
  p_title       text,
  p_published   boolean
) returns public.study_questions
language plpgsql
security definer
set search_path = public
as $$
declare
  q public.study_questions;
  v_title text := btrim(coalesce(p_title, ''));
begin
  select * into q from public.study_questions where id = p_question_id for update;
  if not found then
    raise exception 'question_not_found' using errcode = 'P0002';
  end if;

  -- 답변 없는 질문은 공개할 수 없다 (설명이 붙은 질문만 질문방에 올린다)
  if coalesce(p_published, false) and q.answered_at is null then
    raise exception 'question_not_answered' using errcode = 'P0001';
  end if;
  if coalesce(p_published, false) and v_title = '' then
    raise exception 'question_room_title_required' using errcode = 'P0001';
  end if;

  update public.study_questions
     set room_title        = case
                               when v_title <> '' then v_title
                               when coalesce(p_published, false) then q.room_title
                               else q.room_title      -- 가리기만 해도 제목은 남겨 둔다
                             end,
         room_published    = coalesce(p_published, false),
         room_published_at = case
                               when coalesce(p_published, false) then coalesce(q.room_published_at, now())
                               else null
                             end,
         updated_at        = now()
   where id = q.id
   returning * into q;

  return q;
end;
$$;

grant execute on function public.set_question_room(uuid, text, boolean) to anon, authenticated;

-- ---------------------------------------------------------------------
-- 3. 확인용 (주석을 풀어 실행해 보세요)
-- ---------------------------------------------------------------------
-- select column_name, data_type from information_schema.columns
--  where table_name = 'study_questions' and column_name like 'room_%';
-- select count(*) filter (where room_published) as published, count(*) as total
--   from public.study_questions;
