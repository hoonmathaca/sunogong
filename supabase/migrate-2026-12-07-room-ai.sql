-- =====================================================================
-- 2026-12-07 · AI 풀이도 「친구들의 질문방」에 올리기 (set_question_room 규칙 완화)
-- =====================================================================
--  · 지금까지는 선생님 답변(answered_at)이 없으면 질문방 공개를 막았다.
--    이제 AI 풀이(ai_answer)만 있어도 공개할 수 있게 조건을 넓힌다.
--  · 함수 시그니처(uuid, text, boolean)와 반환형(study_questions)은 그대로라
--    훈출(hoonmath-app)이 부르는 방식·DB 계약은 바뀌지 않는다. (조건만 넓어짐)
--  · 실행: Supabase 대시보드(qdzlenhmhszdsnygslhp) → SQL Editor 에 붙여 실행
--  · 되돌리기: answered_at 이 null 이고 ai_answer 도 비었을 때만 막던 예전 본문을 다시 실행
-- =====================================================================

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
  v_title      text := btrim(coalesce(p_title, ''));
  v_has_answer boolean;
begin
  select * into q from public.study_questions where id = p_question_id for update;
  if not found then
    raise exception 'question_not_found' using errcode = 'P0002';
  end if;

  -- 선생님 답변이 있거나, AI 풀이가 있으면 질문방에 올릴 수 있다 (2026-12-07)
  v_has_answer := q.answered_at is not null
                  or btrim(coalesce(q.ai_answer, '')) <> '';

  if coalesce(p_published, false) and not v_has_answer then
    raise exception 'question_not_answered' using errcode = 'P0001';
  end if;
  if coalesce(p_published, false) and v_title = '' then
    raise exception 'question_room_title_required' using errcode = 'P0001';
  end if;
  update public.study_questions
     set room_title        = case
                               when v_title <> '' then v_title
                               else q.room_title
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

-- 확인용 (실행 뒤 아래 두 줄로 규칙이 바뀐 것을 볼 수 있다)
-- select pg_get_functiondef('public.set_question_room(uuid,text,boolean)'::regprocedure) like '%ai_answer%' as allows_ai;
