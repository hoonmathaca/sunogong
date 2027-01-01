# 선오공 (훈수학학원 공부 기록 앱)

학생이 4자리 코드로 들어와 공부 시간과 푼 문제 수를 기록하고,
원장님이 관리자 화면에서 학원 전체 기록을 보고 랭킹을 뽑는 웹앱입니다.

- **스택**: React 18 + TypeScript + Vite + Tailwind CSS + Supabase JS
- **언어/시간**: 한국어, 모든 날짜·시간은 한국 시간(`Asia/Seoul`) 기준
- **색**: 남색 `#12296B` · 파랑 `#1D4A9B` · 배경 흰색/연한 하늘색 `#F0F5FF`

---

## 1. 처음 설치

```bash
npm install
cp .env.example .env      # 아래 값을 채워주세요
```

`.env`

| 변수 | 설명 |
|---|---|
| `VITE_SUPABASE_URL` | Supabase 프로젝트 URL (`https://xxxx.supabase.co`) |
| `VITE_SUPABASE_ANON_KEY` | Supabase anon(public) 키 |
| `VITE_ADMIN_PASSWORD` | 관리자 입장 비밀번호 (비워 두면 `0801`) |

## 2. 데이터베이스 만들기

Supabase Dashboard → **SQL Editor** 에서 순서대로 실행합니다.

1. `supabase/schema.sql` — 테이블 6개(`students`, `study_sessions`, `study_logs`, `study_questions`, `homework_submissions`, `push_subscriptions`), 서버 시각·타이머 RPC, Storage 버킷(`question-images`, `homework-photos`), RLS 정책, 권한
2. `supabase/seed.sql` — 기존 데이터 이관 (**학생 51명 + 공부 기록 2건**, 원래 UUID 그대로)
3. **`supabase/migrate-2026-11-21-questions.sql` — '선오공에게 질문하기' Q&A** (아래 표·버킷만 추가)
   - 운영 DB에는 **이 파일을 한 번 실행해야 질문 기능이 켜집니다.** 실행 전에는 학생 화면에 `질문 기능을 아직 준비 중이에요` 안내가 뜨고, 공부 기록·타이머는 그대로 동작합니다.
   - `study_questions` 표, Storage 버킷 `question-images`(비공개, 파일 1개 50MB), RLS 정책을 만듭니다.
   - `schema.sql` 전체를 새로 실행해도 같은 결과가 됩니다(이미 반영된 파일).
4. **`supabase/migrate-2026-11-21-push.sql` — 관리자 '새 질문 알림'(웹 푸시)**
   - `push_subscriptions` 표(알림을 켠 관리자 기기), `study_questions.push_notified_at`(같은 질문에 한 번만 알림), RLS 정책을 만듭니다.
   - 운영 DB(`qdzlenhmhszdsnygslhp`)에는 **2026-11-21 적용 완료**입니다. 실행 전에는 관리자 화면의 알림 카드에 `알림 표가 아직 없어요` 안내가 뜨고, 질문·공부 기록은 그대로 동작합니다.
5. **`supabase/migrate-2026-11-22-pause-autoend.sql` — 쉬는 시간 30분 알림 · 60분 자동 종료 · 다음 접속 때 문제 수 입력**
   - `study_sessions.problems_pending`·`auto_ended` 열과 `auto_end_paused_session()`, `set_session_problems()`, `pending_problem_sessions()` 함수를 만듭니다.
   - 운영 DB(`qdzlenhmhszdsnygslhp`)에는 **2026-11-22 적용 완료**입니다. 실행 전에도 타이머·기록은 그대로 동작하고, 자동 종료만 `알 수 없는 오류` 없이 원래대로 일시정지 상태로 남습니다.
6. **`supabase/migrate-2026-11-23-homework-photo-approval.sql` — 숙제 공부 사진 인증 · 시간/문항수 분리 승인 · 관리자 `숙제관리`**
   - `homework_submissions` 표, `close_homework_session()`·`submit_homework()`·`submit_pending_homework()`·`review_homework_submission()`·`pending_homework_submissions()`, Storage 버킷 `homework-photos`(비공개, 1개 5MB, 사진만), RLS 정책을 만들고 `finish_session`·`auto_end_paused_session`·`pending_problem_sessions` 를 새 규칙으로 바꿉니다.
   - 운영 DB(`qdzlenhmhszdsnygslhp`)에는 **2026-11-23 적용 완료**입니다. 실행 전에는 숙제 공부도 예전처럼 바로 기록에 들어가고, 학생 화면에는 `숙제 사진 기능을 아직 준비 중이에요` 가 뜰 수 있습니다.
7. **`supabase/migrate-2026-11-23-homework-photo-resume.sql` — 숙제 사진 초안 (카메라 전환으로 탭이 튕겨도 이어서 제출)**
   - `homework_submissions` 에 초안 열(`draft_active`·`draft_problems`·`draft_open`), `save_homework_draft()`·`clear_homework_draft()`, 초안 줄이 있어도 세션을 제대로 마무리하도록 고친 `close_homework_session()`, 초안을 빼고 진짜 제출만 돌려주는 `pending_homework_submissions()`, 세션이 지워질 때 초안도 정리하는 트리거를 만듭니다.
   - 운영 DB(`qdzlenhmhszdsnygslhp`)에는 **2026-11-23 적용 완료**입니다. 실행 전에도 사진 제출은 되지만, 탭이 튕기면 찍어 둔 사진이 사라집니다(초안 저장이 없음).
8. **`supabase/migrate-2026-11-23-homework-teacher-comment.sql` — 승인할 때 「선생님 칭찬 한마디」**
   - `homework_submissions.teacher_comment`(최대 200자) 열을 더하고, `review_homework_submission(..., p_teacher_comment)` 로 승인과 함께 저장합니다(모두 반려면 비웁니다).
   - 예전 화면이 부르던 4개 인자 호출도 그대로 됩니다(새 인자 기본값 null).
   - 운영 DB(`qdzlenhmhszdsnygslhp`)에는 **2026-11-23 적용 완료**입니다. 실행 전에는 칭찬 칸이 저장되지 않고(함수 인자 없음) 학생 화면에 박스가 나오지 않습니다. 화면은 예전처럼 승인만 됩니다.
9. **`supabase/migrate-2026-11-23-admin-end-study.sql` — 관리자 「수업 종료」**
   - `study_sessions.ended_by_admin` 열, `admin_end_study_session(session, problems)`(진행 중인 세션을 지금까지의 시간으로 마무리), `study_session_state(session)`(학생 기기가 선생님의 종료를 알아채는 읽기 전용 확인)을 만듭니다.
   - 운영 DB(`qdzlenhmhszdsnygslhp`)에는 **2026-11-23 적용 완료**입니다. 실행 전에는 실시간 탭의 「수업 종료」 버튼이 `근두운 기능을 아직 준비 중이에요` 로 답하고, 타이머는 그대로 흘러갑니다(다른 기능 영향 없음).
10. **`supabase/migrate-2026-11-23-stale-session-cleanup.sql` — 지난 날짜 미종료 세션 자동 정리**
   - `cleanup_stale_study_sessions(dry_run)`, `maybe_cleanup_stale_study_sessions()`, 미종료 세션 조회 인덱스를 만들고 `start_session`·`active_session`·`live_study_board` 가 맨 앞에서 정리하도록 바꿉니다.
   - **`pg_cron` 이 있으면 매일 00:05 KST(UTC 15:05)에 자동 실행**합니다. pg_cron 을 켤 수 없는 환경이면 예약만 건너뛰고, 앱을 쓰는 순간(학생 로그인·근두운 판) 정리되는 안전장치가 대신합니다.
   - 운영 DB(`qdzlenhmhszdsnygslhp`)에는 **2026-11-23 적용 완료**입니다(`pg_cron` 1.6.4 설치, 예약 작업 `sunogong-stale-session-cleanup`). 실행 전에도 앱은 그대로 동작하고, 지난 세션만 남아 있을 수 있습니다.
11. **`supabase/migrate-2026-12-02-question-room.sql` — 「친구들의 질문방」**
   - `study_questions` 에 세 칸(`room_title`·`room_published`·`room_published_at`)과 제목 길이(1~40자) 검사, 공개 목록 인덱스, `set_question_room(uuid, text, boolean)` 함수를 더합니다. 새 표는 만들지 않습니다.
   - **답변 완료 후 7일 자동 정리는 그대로**입니다 — 공개한 질문도 7일 뒤 질문 사진·영상과 함께 정리됩니다(공개를 예외로 빼지 않았다).
   - 운영 DB(`qdzlenhmhszdsnygslhp`)에는 **2026-12-02 적용 완료**입니다. 실행 전에는 관리자 답변 창의 질문방 칸이 `질문방 기능을 아직 준비 중이에요` 로 답하고, 질문·답변은 그대로 저장됩니다.

아홉 파일 모두 여러 번 실행해도 안전합니다(`if not exists` / `on conflict do nothing` / 정책은 지웠다가 다시 생성).
실행 후 확인:

```sql
select count(*) from public.students;         -- 51
select count(*) from public.study_logs;       -- 2
select count(*) from public.study_questions;      -- 0 (질문이 쌓이면 늘어남)
select count(*) from public.push_subscriptions;   -- 0 (알림 켠 기기 수)
select count(*) from public.students where dragons <> '{"red":0,"orange":0,"yellow":0,"green":0,"blue":0,"navy":0,"purple":0}';  -- 일반용을 만든 학생 수
select count(*) from public.study_sessions where problems_pending;   -- 문제 수 입력을 기다리는 세션 수
select count(*) from public.homework_submissions where status = 'pending' and not draft_active;  -- 승인을 기다리는 숙제 제출 수(초안 제외)
select count(*) from public.homework_submissions where draft_active;  -- 아직 제출 전인 사진 초안 수(보통 0~1)
select count(*) from public.study_sessions where ended_at is null and started_at < public.kst_today()::timestamp at time zone 'Asia/Seoul';  -- 지난 날 미종료 세션 (0이어야 함)
select jobid, jobname, schedule, active from cron.job where jobname = 'sunogong-stale-session-cleanup';  -- 매일 00:05 KST 예약
select id, public, file_size_limit from storage.buckets where id = 'question-images';
select id, public, file_size_limit from storage.buckets where id = 'homework-photos';
```

> **2026-11-19 변경분은 이미 운영 DB(`sunogong`)에 반영되어 있습니다.**
> 다른 프로젝트에 새로 올릴 때는 `supabase/schema.sql` 전체를 한 번 실행하면 됩니다(여러 번 실행해도 안전).
> 변경 이력은 아래 파일들로 남겨 두었습니다.
> - `supabase/migrate-2026-11-19-study-kind.sql` — 공부 종류(학원/숙제) 열 추가(기존 기록은 '학원 공부'로 1회 채움), 자정 넘긴 세션 버리기
> - `supabase/migrate-2026-11-19-homework-pause.sql` — 숙제 공부 자동 일시정지, `pause_session` 시간 계산 보정
> - `supabase/migrate-2026-11-21-questions.sql` — 질문(Q&A) 표·Storage 버킷
> - `supabase/migrate-2026-11-21-push.sql` — 새 질문 알림(웹 푸시) 구독 표 (2026-11-21 운영 DB 적용 완료)
> - `supabase/migrate-2026-11-21-rainbow-ball.sql` — `students.rainbow_ball_count`, `craft_rainbow_ball()`(칠성구 합치기) (2026-11-21 운영 DB 적용 완료)
> - `supabase/migrate-2026-11-22-pause-autoend.sql` — 일시정지 30분 알림·60분 자동 종료(`problems_pending`, `auto_ended` 열과 `auto_end_paused_session`·`set_session_problems`·`pending_problem_sessions`) (2026-11-22 운영 DB 적용 완료)
- `supabase/migrate-2026-11-23-homework-photo-approval.sql` — 숙제 공부 사진 인증·시간/문항수 분리 승인(`homework_submissions`, `submit_homework`·`submit_pending_homework`·`review_homework_submission`, Storage `homework-photos`) (2026-11-23 운영 DB 적용 완료)
> - `supabase/migrate-2026-11-23-homework-photo-resume.sql` — 숙제 사진 초안(`draft_active`·`draft_problems`·`draft_open`, `save_homework_draft`·`clear_homework_draft`, 초안이 있어도 세션을 마무리하는 `close_homework_session`) (2026-11-23 운영 DB 적용 완료)
> - `supabase/migrate-2026-11-23-admin-end-study.sql` — 관리자 「수업 종료」(`ended_by_admin`, `admin_end_study_session`, `study_session_state`) (2026-11-23 운영 DB 적용 완료)
> - `supabase/migrate-2026-11-23-stale-session-cleanup.sql` — 지난 날짜 미종료 세션 자동 정리(`cleanup_stale_study_sessions`·`maybe_cleanup_stale_study_sessions`, pg_cron 매일 00:05 KST) (2026-11-23 운영 DB 적용 완료)
> - `supabase/migrate-2026-11-27-academy-zero-end-guard.sql` — 학원 세션 0분 종료 가드(`study_session_guard`·`finish_session`·`pause_session`) (2026-11-27 운영 DB 적용 완료)
> - `supabase/migrate-2026-11-27-pending-problems-save-fix.sql` — 가드가 앱 RPC까지 막던 역할 판별 수정(`study_session_guard` security invoker) (2026-11-27 운영 DB 적용 완료)
> - `supabase/migrate-2026-11-28-academy-homework-block.sql` — 학원 등원 중 숙제 시작 차단(`start_session` → `academy_session_active`)·0분 정산 대기 가드(`settle_academy_session`) (2026-11-28 운영 DB 적용 완료)
> - `supabase/fix-2026-11-28-1127-data.sql` — 2026-11-27 기록 이상 3건 정리(김도혁 131분 복구 · 정시훈 1분 중복 세션 · 이지빈 0분 유령 대기) (2026-11-28 운영 DB 적용 완료)
> - `supabase/migrate-2026-11-28-student-calendar.sql` — 학생 「공부 기록」 달력용 `student_day_records(uuid, date, date)`(훈출 출결 `attendance_sessions` 를 security definer 로 읽어 날짜별 등·하원 + 학원·숙제 시간·문제를 돌려준다) (2026-11-28 운영 DB 적용 완료 · 검증은 `verify-2026-11-28-student-calendar.sql` 19건 통과)
> - `supabase/migrate-2026-11-28-fix-homework-autoend.sql` — 60분 자동 종료된 「숙제 공부」를 승인 대기로 되돌림(11/27 가드 마이그레이션에서 빠진 `close_homework_session` 갈래 복구, `auto_end_paused_session`) (2026-11-28 운영 DB 적용 완료)
> - `supabase/migrate-2026-12-02-question-room.sql` — 「친구들의 질문방」(`room_title`·`room_published`·`room_published_at`, 제목 1~40자 검사, 공개 목록 인덱스, `set_question_room`) (2026-12-02 운영 DB 적용 완료)

## 3. 실행 / 빌드

```bash
npm run dev        # 개발 서버 (http://localhost:5173)
npm run typecheck  # 타입 검사만
npm run build      # 타입 검사 + 프로덕션 빌드 (dist/)
npm run preview    # 빌드 결과 확인
```

---

## 4. 이미지 파일

원장님이 보내준 마스코트·로고 원본에서 앱에 쓰는 이미지를 모두 만들었습니다.

| 파일 | 쓰이는 곳 |
|---|---|
| `public/images/mascot-full.png` (800×800, 투명) | 첫 화면(제목 옆), 타이머, 결과 화면 — **중앙 가르마·동그란 안경·訓 도복·근두운·주변 무지개 칠성구** 마스코트 |
| `public/images/mascot-face.png` (512×512, 투명) | 관리자·학생 화면 상단의 작은 얼굴 (44px 자리) — **머리(얼굴·귀)만** 나오게 잘라 둔 크롭(목 아래 도복·왼손 지팡이는 넣지 않는다, 턱선은 살짝 흐려 마무리) |
| `public/images/hunsu-logo.png` (512×512, 투명) | 관리자 로그인 화면, 공유 미리보기 |
| `public/images/hunsu-badge.png` (256×256, 원형) | **모든 화면 맨 아래에만** 작게 + "훈수학학원" |
| `public/icons/icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `apple-touch-icon.png`(180×180) | 홈 화면 아이콘 |
| `public/images/og-image.png` (1200×630) | 카카오톡·SNS 링크 미리보기 |

같은 이미지를 다시 만들려면:

```bash
# 마스코트 (전신·얼굴·앱 아이콘·공유 미리보기) — 흰 배경을 지워 투명 PNG 로
python3 tools/make_mascot.py <마스코트_원본.png>
# 1~7성구 아이콘 (미리보기 시트까지)
python3 tools/make_dragonballs.py --sheet
# 무지개 신룡 → public/dragonballs/shenron.png (무지개용 아이콘)
python3 tools/make_shenron.py <신룡_원본.png>
# 일반용 7종(색만 바꾼 신룡) + 교환권 아이콘 3장
python3 tools/make_color_dragons.py
```

> 로고(`hunsu-logo.png`·`hunsu-badge.png`)는 마스코트와 별개라 그대로 둡니다.
> 예전 `tools/make_images.py` 는 마스코트와 로고를 함께 만들던 스크립트로, 지금은 위 세 스크립트를 씁니다.

> 배포 후에는 `index.html` 의 `og:image` / `twitter:image` 를 실제 주소
> (`https://내주소/images/og-image.png`)로 바꿔 주세요. 대부분의 메신저는 상대 경로를 읽지 않습니다.

---

## 5. 화면 구성

### 학생 (`/`)
0. **컴퓨터(PC)에서는 열리지 않습니다** — `스마트폰 또는 태블릿에서만 이용할 수 있어요` 안내 화면이 뜨고,
   아래 `관리자 페이지` 버튼으로 `/admin` 에 갈 수 있습니다(`src/lib/device.ts` 판별, `src/components/DesktopBlockScreen.tsx`).
   - 허용: 아이폰·아이패드·안드로이드 폰/태블릿 User-Agent, 그리고 아이패드가 맥처럼 보낼 때(`Macintosh` + `maxTouchPoints > 1`)
   - 차단: 그 밖의 데스크톱 User-Agent(윈도우·맥·리눅스·크롬북). 터치스크린 윈도우 노트북도 컴퓨터라서 차단합니다.
   - `/admin` 은 컴퓨터에서도 그대로 열립니다.
1. **코드 입력** — 4자리 숫자 키패드. 코드는 문자열이라 `0575`처럼 앞자리 0이 유지됩니다.
   같은 코드를 쓰는 학생이 여럿이면 `누구세요?` 이름 선택 화면이 뜹니다.
   - **💬 오늘의 한줄 (2026-11-22)** — 키패드 바로 아래에 명언 카드 한 장(`src/lib/quotes.ts` 124개, `src/components/QuoteCard.tsx`). 화면(앱)을 열 때마다 한 개를 무작위로 골라 보여 주고, **카드는 누를 수 없는 일반 카드(`<div>`)라 눌러도 바뀌지 않습니다** — 예전 `눌러서 바꾸기` 문구와 탭 기능은 2026-11-22 원장님 요청으로 뺐습니다. 명언마다 출처(`— 이름 (작품·저서·장절)`)를 함께 보여 주고, 124개는 원장님이 확인한 99개 + 만화·애니·영화 명대사 25개입니다.
2. **홈** — 오늘 누적 공부시간과 **학원 공부(파랑)·숙제 공부(빨강)** 시간을 색 칩으로 따로 표시, `공부 기록` 카드에 **최근 7일 / 최근 30일** 전환 · 기간 합계와 두 색 비율 막대(인바디형) · **월별 달력**(날짜를 누르면 그날 등·하원 시각과 학원·숙제 시간·푼 문제, 2026-11-28), **☁️ 근두운**(지금 공부 중인 친구 수·구름·실시간 순위·닉네임 바꾸기)과 **🐉 내 드래곤볼**, `🏠 숙제 공부 시작`
   - **뒤로가기 두 번으로 종료 (2026-12-02)** — 홈에서 안드로이드 뒤로가기를 한 번 누르면 앱이 바로 꺼지지 않고 `뒤로가기 한 번 더 누르면 종료됩니다` 안내가 2초쯤 뜬다. 안내가 떠 있는 2초 안에 한 번 더 누르면 코드 입력 화면으로 종료되고(저장된 학생 지움), 2초가 지나면 안내만 사라진다. 하위 화면(질문하기·질문방 목록/상세·결과)에서의 뒤로가기는 앱을 닫지 않고 이전 화면으로 간다(상세 → 목록 → 홈). **창(문제 수 입력·숙제 제출·질문·드래곤볼 등)이 떠 있을 때는 뒤로가기가 앱을 끄지 않고 그 창부터 닫는다(2026-12-07, 34절)** — 창을 닫은 뒤의 뒤로가기는 예전처럼 두 번이면 종료. 홈의 `나가기` 버튼은 예전처럼 바로 코드 화면으로 나간다. 구현은 `src/student/StudentApp.tsx`(`history.pushState` 가드 + `popstate`, 안내 `data-back-toast`), 질문방 상세 닫기는 `QuestionRoomScreen` 의 `backSignal`.
  - **2026-11-26 — `🏫 학원 공부 시작` 버튼을 홈에서 뺐습니다.** 학원 공부는 새 출결 앱 '훈출'이 등원·하원에 맞춰 자동으로 시작·정산하므로, 선오공에서는 학생이 따로 누르지 않습니다(아래 「12. 학원 공부 시작 버튼 제거」).
3. **타이머** — 학생이 시작하는 것은 `🏠 숙제 공부 시작` 하나이고(학원 공부 타이머는 훈출이 시작한 세션을 이어 보여 준다), `HH:MM:SS` · 종류 배지 · `일시정지` / `종료`(일시정지 중에는 `계속` / `종료`)
   - **`⛶ 전체화면`** — 브라우저 주소창·하단 내비게이션 바를 숨긴다(`document.documentElement.requestFullscreen()`). 다시 누르면 `⛶ 전체화면 나가기`(`exitFullscreen()`).
   - 숙제 공부: `📵 숙제 공부는 화면을 끄거나 나가면 멈춰요` 안내 + **`🌙 화면보호 모드`** 버튼(어두운 저조도 화면, 화면 아무 곳이나 누르면 `☀️ 밝게 보기`로 복귀)
     - **☁️ 근두운 한 줄** — 숙제 공부 타이머 위쪽에 `N명 공부 중` 과 친구 3명(닉네임 + 진행 시간, 내 이름은 노란색)을 얇은 줄로 띄운다. 타이머 숫자·일시정지·종료 버튼을 가리지 않고, 15초마다 새로 읽으며 그 사이 1초마다 시간이 흐른다(`src/student/LiveKintounStrip.tsx`, 화면보호 모드에서는 어두운 색). 학원 공부 타이머에는 나오지 않는다.
     - 화면보호 모드를 켜면 전체화면도 함께 시도하고, 끄면 함께 해제한다(브라우저가 거절하면 조용히 넘어감).
   - **잔상(번인) 방지** — 화면보호 모드나 전체화면으로 켜둔 동안 1분마다 타이머 화면 내용을 2~6px 범위에서 조금씩 옮긴다(같은 픽셀이 계속 켜지지 않게).
   - **아이폰** — 사파리는 일반 웹페이지 전체화면을 막으므로 오류 없이 안내 문구만 보여 준다(`‘홈 화면에 추가’로 열면 주소창 없이 쓸 수 있어요`).
   - 학원 공부: `🏫 학원 공부는 화면이 꺼져도 계속 가요` 안내
   - **`💬 선오공에게 질문하기`** — 공부 중에 바로 문제 사진을 올린다. 창을 여는 동안(사진 찍으러 카메라로 넘어가는 동안 포함) **타이머는 멈추지 않는다**.
   - **😴 쉬는 지 30분 → `아직 공부 중인가요?`** — 일시정지한 채 30분이 지나면 화면 알림창과 함께 진동·안내음·브라우저 알림을 띄운다. `계속 공부할래요` / `공부 끝내고 문제 수 입력` 중에 고르면 되고, 그냥 닫으면 타이머 아래에 `쉬는 지 N분 · N분 더 쉬면 자동으로 마무리돼요` 가 계속 보인다.
   - **⏱️ 쉬는 지 60분 → 자동 종료** — 30분 알림 뒤에도 응답이 없으면 세션을 자동으로 마무리한다. 공부 시간은 쉬기 전까지 실제로 공부한 시간으로 저장한다. **숙제 공부**는 문제 수를 비워 둔 채(`problems_pending`) 홈으로 나가 `지난 숙제 공부 제출` 입력창을 띄우고, **학원 공부는 푼 문제 수를 묻지 않는다**(2026-12-02).
4. **종료** — `공부를 마칠까요?` → `오늘 푼 문제 수` 키패드(0 가능, **0~999**) → 저장
   - **999를 넘기는 자리는 눌러도 들어가지 않고** 창 안에 `문제 수는 999개까지 넣을 수 있어요.` 안내가 뜬다(2026-11-23).
   - **🏠 숙제 공부는 `숙제 공부 제출` 창**에서 `오늘 공부한 페이지를 찍어올리고 푼 문제수를 적어주세요` 안내와 함께 **공부한 페이지 사진(최대 5장)** 을 붙인다. 사진은 필수가 아니라 **0장으로도 제출**할 수 있고, 0장으로 제출을 누르면 `사진 없이 공부를 마치면 반려될 수 있습니다. 그래도 제출하시겠습니까?` 를 한 번 더 묻는다(2026-11-23 부터). 종료를 누르면 그 순간 타이머가 멈춰 사진 고르는 시간이 공부 시간에 들어가지 않는다.
   - 낸 시간·문제 수는 기록에 바로 들어가지 않고 **승인 대기**로 남는다(아래 「숙제 공부 사진 인증」).
5. **결과** — `오늘 ○시간 ○분 공부했어요` + 오늘 합계 · 오늘 학원/숙제 시간 · 푼 문제 수. 숙제 공부는 `🙌 제출했어요 — 선생님 확인을 기다려요` 와 `오늘 기록(승인된 것)` 을 함께 보여 준다.
   - **2026-11-26 — 학원 공부 결과 화면에는 `공부 더 하기` 가 없습니다.** 학원 공부는 훈출이 시작하므로 결과 화면에서는 `홈으로` 만 두고, 숙제 공부 결과 화면에는 예전처럼 `공부 더 하기` 가 있습니다.
   - **✏️ 문제 수 수정 (2026-11-23)** — 학원 공부를 마친 결과 화면과 학생 홈(오늘 학원 기록이 있을 때)에 `✏️ 문제 수 수정` 이 있어, 오늘 학원 공부 문제 수를 학생이 직접 0~999 로 고칠 수 있다(아래 「문제 수 0~999 상한」).
   - **선생님이 수업을 마무리한 경우 (2026-11-23)** — 학생이 종료를 누르지 않아도 관리자 실시간 탭의 `수업 종료` 로 끝나면, 10초 안에 이 결과 화면으로 바뀌며 `선생님이 수업을 마무리해서 타이머를 멈췄어요` 가 함께 보인다. 숙제 공부는 `🙌 선생님이 마무리했어요 — 확인을 기다려요` 로 안내한다.
6. **지난 숙제 공부 제출 (2026-11-22 · 2026-12-02 규칙 변경)** — 다음에 코드를 넣고 홈에 들어올 때, **숙제 공부**를 마저 내지 못했으면 `지난 숙제 공부 제출` 창이 뜬다.
   - `11월 21일 (토) · 🏠 숙제 공부 · 1시간 20분` 처럼 어느 공부인지 보여 주고, 사진(최대 5장)과 문제 수를 내면 승인 대기로 넘어간다.
   - **학원 공부는 푼 문제 수를 묻지 않는다 (2026-12-02 원장님 지시: "학원공부는 푼문제수 입력 안함")** — 훈출(등·하원)이 마무리한 학원 세션은 문제 수가 비어 있어도 다시 들어올 때 창이 뜨지 않고, 홈 카드도 없다.
   - `0`도 입력할 수 있고 `건너뛰기`도 된다. 건너뛰면 이번 접속에서는 다시 묻지 않고 **다음 접속 때 다시 물어본다**(기록에는 그대로 남는다). 건너뛰었어도 홈 카드를 누르면 그 자리에서 다시 낼 수 있다.
   - 화면이 꺼진 채로 60분이 지나 있었어도, 다시 열면 그 자리에서 자동 종료로 이어진다.

### 숙제 공부 사진 인증 · 승인 (2026-11-23)
숙제 공부는 **학생이 낸 시간·문제 수를 그대로 믿지 않고**, 공부한 페이지 사진과 함께 내서 **원장님이 확인한 뒤** 기록에 들어간다. 학원 공부(🏫)는 예전과 100% 똑같이 끝낼 때 바로 반영한다.

**학생**
- 숙제 타이머 종료 → `숙제 공부 제출` 창: 확정 안내 문구 `오늘 공부한 페이지를 찍어올리고 푼 문제수를 적어주세요`, `📷 바로 찍기`(앱 안 카메라 — 2026-11-28부터, 크롬을 벗어나지 않는다)·`🖼️ 앨범에서 고르기`(최대 5장), 문제 수 키패드.
- 사진은 올리기 전에 브라우저에서 **긴 변 1200px · JPEG 품질 0.72** 로 줄여 올린다(장당 100~150KB, `src/lib/imageCompress.ts` 에 옵션만 넘겨서 재사용). 앨범·카메라 어느 쪽으로 찍어도 된다.
- 사진은 필수가 아니다 — **0장으로도 제출**되고, 5장을 넘겨 담을 수 없다. 사진 0장으로 `제출`을 누르면 바로 내지 않고 `사진 없이 공부를 마치면 반려될 수 있습니다. 그래도 제출하시겠습니까?` 확인 창이 뜨며, `취소` 면 제출 창으로 돌아가고 `그래도 제출` 이면 사진 0장 그대로 승인 대기에 들어간다(2026-11-23).
- 낸 뒤에는 결과 화면과 홈에 **`승인 대기`** 로 보이고, 원장님이 확인하면 **`승인`**(승인된 값) 또는 **`반려`**(사유 표시) 로 바뀐다. 홈 `숙제 제출` 카드에 최근 5건이 보인다.
- **👏 선생님 한마디 (2026-11-23)** — 승인한 건에 원장님이 칭찬·응원 한마디를 남겼으면, 카드 안에 **연두/민트색 박스 `👏 선생님 한마디: …`** 가 함께 보인다(`src/student/HomeworkSubmissionRow.tsx`). 반려 사유(빨간 박스)와 같은 자리·같은 크기이고, 한마디가 비어 있으면 박스 없이 예전처럼 깔끔하게 보인다.

**DB (`homework_submissions`)**
- 한 세션에 한 줄(`session_id unique`). `submitted_minutes`·`submitted_problems`(자동 종료 뒤 아직 모르면 `NULL`)·`photo_paths`(최대 5장)·`status(pending/approved/rejected)`·`time_verdict`·`problems_verdict`·`approved_minutes`·`approved_problems`·`reject_reason`·`reviewed_at`.
- `submit_homework(session, problems, photo_paths)` — 숙제 세션을 끝내고 승인 대기 줄을 만든다. 사진은 0장이어도 되고(2026-11-23), 5장을 넘으면 `too_many_photos`.
- `submit_pending_homework(submission, problems, photo_paths)` — 60분 자동 종료된 숙제의 문제 수·사진을 다음 접속 때 채운다.
- `review_homework_submission(submission, time_approved, problems_approved, reject_reason)` — **승인한 항목만** `study_logs` 의 `homework_minutes`·`homework_problems` 에 더하고(그 날 학원 기록과 합쳐짐), 반려한 항목은 0으로 확정한다. 한 제출은 한 번만 처리(`already_reviewed`), 문제 수가 없으면 문항수 승인 불가(`problems_unknown`).
- **드래곤볼은 별개** — 숙제 승인은 드래곤볼 지급/출현 로직을 건드리지 않는다(승인해도 드래곤볼을 주지 않는다).
- `finish_session` 은 숙제 세션을 받으면 `close_homework_session` 으로 넘겨 기록에 바로 넣지 않는다(학원은 그대로). `auto_end_paused_session` 의 숙제 자동 종료도 승인 대기로 넘긴다.
- 사진은 **비공개 Storage 버킷 `homework-photos`**(1개 5MB·사진 형식만)에 올라가고 화면에서는 1시간짜리 **서명 URL** 로 본다.

### 문제 수 0~999 상한 · 학생이 오늘 학원 공부 문제 수 수정 (2026-11-23)
학생이 넣는 문제 수는 이제 **0~999** 까지만 받는다. 999를 넘겨 넣으면 저장되지 않고, 학생이 자기 **오늘 학원 공부 문제 수**는 직접 고칠 수 있다.

- **화면(키패드)** — 999 뒤에 한 자리 더 누르면 그 자리는 들어가지 않고 창 안에 `문제 수는 999개까지 넣을 수 있어요.` 가 노란 줄로 뜬다. 공부 종료 창(`오늘 푼 문제 수`·`숙제 공부 제출`), 다음 접속의 `지난번 푼 문제 수`, `오늘 학원 공부 문제 수` 수정 창이 모두 같은 규칙이다(`src/lib/pauseWatch.ts` 의 `appendProblemDigit`·`problemsFromInput`).
- **DB 안전장치** — `finish_session`·`set_session_problems`·`close_homework_session`·`submit_homework`·`submit_pending_homework` 는 999 밖의 값(1000·음수)을 `problems_out_of_range` 로 거부한다(앱은 이 코드를 `문제 수는 999개까지 넣을 수 있어요.` 로 보여 준다). 숙제 사진 초안 `save_homework_draft` 는 사진 올리기가 막히지 않도록 999로 **다듬기만** 한다.
- **관리자** — 실시간 탭 `수업 종료` 입력칸도 세션 단위로 999까지다. 하루 합산처럼 예외가 필요한 값은 예전처럼 `기록 수정`(LogEditorModal)에서 자유롭게 고친다.
- **✏️ 문제 수 수정 (학생)** — 오늘 학원 공부 기록(`academy_minutes` 또는 `academy_problems` 가 0보다 큼)이 있으면 학생 홈의 오늘 카드와 학원 공부 결과 화면에 `✏️ 문제 수 수정` 버튼이 생긴다.
  - 창(`오늘 학원 공부 문제 수`)에 지금 기록(`지금 기록 N문제`)과 `0~999문제까지 넣을 수 있어요. 고치면 오늘 문제 합계도 같이 바뀌어요.` 안내가 나오고, 키패드로 고친 뒤 `저장`(값이 그대로면 잠김)을 누르면 바로 반영된다.
  - **학원 공부 문제 수만** 바뀌고, 합계 `problems` 는 `academy_problems + homework_problems` 로 다시 계산된다. 숙제 공부 문제 수는 선생님 승인 대상이라 이 창에서는 바뀌지 않는다. 공부 시간(`minutes`)도 그대로다.
  - DB 함수 `student_update_today_academy_problems(student_id, problems)` 가 오늘(KST) `study_logs` 한 줄을 `for update` 로 잠그고 0~999 검증·합계 재계산을 한 번에 처리한다. 오늘 학원 공부가 없으면 `no_academy_today`, 오늘 기록 자체가 없으면 `log_not_found`.
  - 지난 날짜 기록은 이 창으로 고칠 수 없다(오늘만). 숙제만 한 날에도 학원 문제 수를 고칠 수 없다.

### 근두운 · 드래곤볼 (2026-11-21)

학생 홈의 오늘 공부 카드 아래에 두 카드가 붙습니다. 15초마다 새로 읽고, 그 사이에는 1초마다 시간만 흘려 보냅니다.

- **☁️ 근두운 (숙제 타이머)** — 숙제 공부 타이머 위쪽에 같은 현황을 한 줄로 줄여 띄운다(`N명 공부 중 · 이름 + 시간`). 홈 카드와 같은 `live_study_board()` 를 쓰고 15초마다 새로 읽는다.
- **☁️ 근두운 (홈)** — 지금 공부 중인 친구 수(`N명`), 공부 중인 친구들의 **닉네임 + 진행 시간**을 **작은 구름** 안에 넣어 위아래로 둥둥 떠다니게 보여 준다(`src/index.css` 의 `kintoun-bob`·`kintoun-drift`, 구름마다 박자를 조금씩 다르게). 모바일 폭에서는 구름이 줄바꿈되고, 이름이 길면 말줄임으로 줄인다. 잠깐 쉬는 친구는 구름 대신 `😴 잠깐 쉬는 중` 한 줄로 보여 준다.
- **🔥 실시간 연속 공부 순위** — 멈추지 않고 이어서 공부 중인 시간 기준 상위 5명(동점은 같은 순위), 내 순위는 `내 순위 N위 / M명` 으로 따로 표시하고 내 줄은 노란 배경.
- **닉네임** — `근두운에 보이는 내 이름` 옆 `바꾸기` 버튼(최대 10자, 비우면 `수련생`). 같은 이름이 둘 이상이면 `수련생 A · 수련생 B` 로 구분해 보여 준다.
- **🐉 내 드래곤볼 (1~7성구 도감, 2026-11-21)** — 선오공이가 쏜 드래곤볼은 **1성구~7성구**로 랜덤하게 나온다. 홈 카드는 **일곱 칸 도감**으로 보여 준다 — 모은 성구는 컬러 아이콘 + `×N` 배지, 아직 못 모은 성구는 흐리게(잠금) 표시하고, 위에 총 개수(`N개`)와 **`M/7종 수집`** 을 함께 띄운다. 보유 개수는 **제한 없이** 계속 쌓인다.
- **성구 아이콘** — `public/dragonballs/1.png` ~ `7.png` (256×256, 투명 배경). `tools/make_dragonballs.py` 로 다시 만들 수 있고, 별 개수·배치는 정식 드래곤볼 배치(1 가운데 · 2 위아래 · 3 삼각 · 4 네 귀퉁이 · 5 네 귀퉁이+가운데 · 6 두 줄 세 개씩 · 7 가운데+둘레 여섯)를 따른다.
  - 색은 **차분하게 톤다운한 뮤트 파스텔 무지개 7색 + 하얀 별** — 1 코랄레드 · 2 살구주황 · 3 버터옐로 · 4 세이지그린 · 5 더스티스카이 · 6 슬레이트네이비 · 7 라벤더퍼플. 별이 밝은 구슬에서도 세어지도록 별 테두리·그림자를 구슬의 진한 톤으로 그린다.
- **🐲 일반용 7종 · 🌈 무지개용 · 🎟 교환권 (2026-11-22)** — 2026-11-21 의 '무지개 볼' 은 없애고 **일반용 7종(빨간용·주황용·노란용·초록용·파란용·남용·보라용)** 과 **무지개용** 으로 바꿨다.
  - **성구 2개 → 사탕교환권 1장 — 쓸 성구 2개를 학생이 직접 고른다 (2026-11-22)** — 버튼(`사탕교환권 · 성구 2개 → 1장`)을 누르면 **성구 고르기 창**이 열린다.
    - 위의 두 칸에 고른 성구가 차례로 채워지고, 아래 1~7성구 도감에서 **가진 성구를 누를 때마다 한 개**씩 골라진다. 같은 성구를 두 번 누르면 **3성구 2개**처럼 같은 성구 2개도 고를 수 있고, 서로 다른 성구 2개(1성구 + 5성구)도 된다.
    - 가진 개수를 넘겨 고를 수 없다(그 칸은 `–`/흐리게). 고른 칸을 누르면 그 하나만 빠지고, `다시 고르기` 로 모두 지운다. 2개를 다 고르면 `2개를 다 골랐어요` 와 함께 `사탕교환권으로 바꾸기` 가 열린다.
    - 서버(`exchange_candy_ticket(p_student_id, p_stars integer[])`)가 **고른 성구 2개를 그대로 차감**하고 사탕교환권 1장을 늘린다. 2개가 아니거나 1~7성구가 아니면 `invalid_stars`, 가진 개수보다 많으면 `dragonballs_shortage` 로 거절하고 아무것도 바꾸지 않는다.
    - `p_stars` 없이 부르면(배포 중 열려 있던 예전 화면) 예전처럼 가장 많이 가진 성구부터 2개를 차감한다.
  - **1~7성구 하나씩 → 일반용 7종 중 랜덤 1마리** — `일반용 뽑기` 버튼(성구 7개가 빠진다). 태어나면 `새 일반용 탄생!` 모달에 그 색 일반용이 크게 뜬다.
  - **일반용 7종 하나씩 → 무지개용 1마리** — `무지개용` 버튼. 7색을 다 모으면 열리고, 누르면 `짜잔! 무지개용 등장!` 모달에 무지개 신룡(`public/dragonballs/shenron.png`, 배에 무지개 `訓`)이 나타난다.
  - **일반용 1마리 → 1,000포인트 교환권 1장**, **무지개용 1마리 → 10,000포인트 교환권 1장** — 되돌릴 수 없어서 한 번 더 확인하는 창을 띄운다.
  - **교환권은 학원에서 실제로 준 뒤 관리자가 사용 처리**한다(관리자 `실시간` 탭의 `🎟 교환권 지급 확인 · 사용 처리`). 학생 홈 위쪽에 `사탕교환권 · 1,000P · 10,000P` 장 수가 보인다.
  - **아이콘** — 일반용 7종은 무지개 신룡 그림의 색만 바꿔 **한 가족처럼 통일**했다(`public/dragonballs/dragon-red.png` ~ `dragon-purple.png`, `tools/make_color_dragons.py`). 무지개용은 기존 신룡 그림 그대로. 교환권 아이콘은 `ticket-candy.png` · `ticket-1000.png` · `ticket-10000.png`(같은 스크립트가 만든다).
  - **예전 데이터** — 만들어 둔 무지개 볼(`rainbow_ball_count`)은 같은 값(성구 7개)으로 만든 일반용 1마리로 옮기고 `rainbow_ball_count` 는 0 으로 정리한다(색은 학생 id 로 정해져 다시 실행해도 같다). 2026-11-22 이관에서 이지빈 학생의 무지개 볼 1개가 **노란용** 1마리가 됐다.
- **🖤 히든 검은용 · 시크릿쿠폰 (2026-11-22, 학생 화면에는 설명하지 않는다)** — 일반용이 태어날 때와 무지개용이 만들어질 때 **1/1,000 확률로 검은용이 '보너스'로 함께** 나온다. 원래 나온 일반용·무지개용은 그대로 남으므로 학생이 손해 보지 않는다.
  - 검은용은 **가진 학생에게만** 홈의 일반용 칸 옆에 `검은용 N마리` 로 보이고, `검은용 → 시크릿쿠폰` 버튼이 생긴다(검은용 1마리 = 시크릿쿠폰 1장). 검은용이 **없는** 학생 화면에는 일반용 7색 그리드 바로 아래에 **점선 회색 박스의 `???` 한 줄**만 보인다(2026-12-08 원장님 지시 — "그냥 물음표로만 해놓고"). **전설은 홈이 아니라 검은용이 실제로 나온 순간의 등장 창**(`BlackDragonRevealModal`, 제목 `???` · 큰 검은용 그림 · "어둠 속에서 검은용이 나타났어요!" · 전설 다섯 줄(문장은 그대로, 뜻이 끊기지 않게 어절에서 나눠 360px 에서도 `해.` 같은 외톨이 줄이 없다) · "검은용 1마리를 시크릿쿠폰 1장으로 바꿀 수 있어요." · `좋아!`)에서만 보여 준다 — `훈수학에는 아주 슬픈 전설이 있어…` / `어둠 속에서 태어나 색깔을 받지 못한 블랙드래곤(검용)이 숨어 지내고 있었다는 거지.` / `이 드래곤은 아무도 없는 밤이 되면 이 자리 저 자리 옮겨 다닌다고 해.` (2026-12-08 원장님 문구, "뽑으면 볼 수 있게" — 화면 줄은 `BLACK_DRAGON_LEGEND_DISPLAY_LINES`). 홈의 `???` 칸에는 **보유 수·교환 버튼·시크릿쿠폰·확률 숫자가 나오지 않는다**(`블랙드래곤(검용)`이라는 이름만 전설로 나온다 — 테스트로 확인). 검은용을 가진 학생에게는 `???` 칸이 숨고 기존 칩/버튼만 보인다.
  - 아이콘 `public/dragonballs/dragon-black.png` — 다른 7색과 같은 그림에 아주 어두운 색만 입혀 한 가족처럼 보인다. 시크릿쿠폰 아이콘은 `ticket-secret.png`.
  - 확률은 DB 함수 `roll_black_dragon()` 안에만 있고 **앱(anon)에는 실행 권한을 주지 않았다**. 학생·관리자 화면 어디에도 `1/1,000` 같은 안내를 쓰지 않는다.
  - 관리자 `실시간` 탭의 교환권 칸에서 **시크릿쿠폰도 사탕·1,000P·10,000P 와 똑같이** 보유 확인·사용 처리(차감)할 수 있다(가진 학생에게만 칩이 보인다). 사용 기록도 `ticket_uses` 에 `secret` 으로 남는다.
  - DB: `students.black_dragon_count`, `students.secret_tickets`, `exchange_secret_ticket()`, `use_ticket(..., 'secret')`, `roll_black_dragon()`.
  - **2026-12-08 임시**: 첫 한 마리까지 **1/3**, 나온 뒤 원복 예정(`supabase/migrate-2026-12-08-black-dragon-first-only-third.sql`, 이전 임시값 1/10 = `..-10pct.sql`).
  - 검증: `supabase/verify-2026-11-22-secret-black-dragon.sql` — 40만 번 표본으로 확률을 확인하고, `set_config('sunogong.force_black','on')` 으로 검은용이 함께 나오는지·원래 용이 남는지·시크릿쿠폰 교환·사용까지 확인한 뒤 검증용 학생을 지운다.
- **성구·일반용·교환권은 DB 에 따로 쌓인다** — `students.dragonballs`(`{"1":0,...,"7":0}`) 에 성구별 개수, `students.dragonball_count` 에 총합(합계는 항상 같도록 DB 제약), `students.dragons`(`{"red":0,...,"purple":0}`) 에 일반용, `students.rainbow_dragon_count` 에 무지개용, `students.candy_tickets`·`point_1000_tickets`·`point_10000_tickets` 에 교환권 장 수, `dragonball_grants.stars` 에 그때 나온 성구, `ticket_uses` 에 관리자가 사용 처리한 기록이 남는다.
- **실명은 밖으로 나가지 않는다** — 서버 함수 `live_study_board()` 가 `nickname · status · started_at · seconds · is_me · dragonballs(성구 맵) · dragons(일반용) · rainbow_dragon_count` 만 돌려준다(실명·학년·학생 id 없음). 닉네임을 정하지 않은 학생은 `수련생` 으로 보인다.

### 선오공에게 질문하기 (Q&A)
- **홈 진입 버튼** — 공부 기록 카드 아래 `💬 선오공에게 질문하기`. 아직 열지 않은 답변이 있으면 `새 답변 N` 배지가 붙는다.
- **질문 올리기** — `📷 사진 찍기` / `🖼️ 앨범에서` 로 문제 사진을 고르고, 한 줄 메모(선택, 200자)를 적어 올린다.
  - 사진은 올리기 전에 브라우저 Canvas 로 긴 쪽 1400px·JPEG(품질 0.82)로 줄여 올린다(`src/lib/imageCompress.ts`). 촬영 위치 정보 같은 메타데이터도 함께 사라진다.
- **내 질문 카드** — 내가 올린 사진·메모와 그 아래 **선오공이** 답변(글 + 해설지 사진 또는 훈노트 영상)을 카드로 보여 준다.
  - `답변 대기` / `답변 완료` 배지, 새로 온 답변에는 `새 답변` 표시(화면을 열면 읽음 처리).
  - 사진은 눌러서 크게 보고, 동영상은 카드 안에서 바로 재생된다(`<video controls playsInline>`).
- 사진은 **비공개 Storage 버킷**에 올라가고, 화면에는 1시간짜리 서명 URL 로만 보인다.

### 🎬 친구들의 질문방 (2026-12-02)
같은 문제를 여러 학생이 물어보는 것을 줄이려고, 선생님이 **답변에 제목을 붙여 공개**하면 그 질문과 설명을 다른 학생들도 제목으로 찾아본다.
- **학생 홈** — 「선오공에게 질문하기」 바로 위에 파랑 카드 `🎬 친구들의 질문방 N개`(`data-room-entry`). 공개된 질문이 없으면 개수 배지 없이 안내 문구만 보여 준다.
- **친구들의 질문방 화면**(`src/student/QuestionRoomScreen.tsx`) — 제목 검색칸 + 최근 공개 순 목록. 줄마다 `12월 1일 · 영상/사진/설명` 과 영상(▶)·사진(📷)·설명(📝) 표시. 검색은 **대소문자·모든 공백을 무시**한다(`1-2셤대비216번` 도 찾는다).
- **상세** — 지금 질문 화면과 같은 모양으로 문제 사진 → 질문 메모 → 보라색 선오공이 답변 글 → 훈노트 영상(바로 재생) 또는 해설지 사진.
- **익명** — 목록·상세 어디에도 질문한 학생의 이름·학년을 읽지도 보여 주지도 않는다(공개 목록 조회는 `students` 조인 없이 `study_questions` 만 읽는다).
- **관리자 답변 창** — 기존 답변 글·해설지/영상 아래에 `🎬 친구들의 질문방` 칸: **질문방 제목**(미리 질문 메모로 채움, 40자) + **`친구들에게 공개` 스위치(처음 답변은 기본 ON)**. 끄면 「이 답변은 가리기」로 학생 화면에서 내려간다.
  - 제목을 비우고 저장해도 오류 없이 **질문 메모(요약) → 없으면 `12월 2일 질문`** 으로 채워 공개한다(`src/lib/questionRoom.ts` `resolveRoomTitle`).
  - 이미 가려 둔 답변은 수정 창을 다시 열어도 **OFF 로 열려** 실수로 다시 공개되지 않는다(질문방 기능 전에 단 답변은 제목이 없으므로 ON 으로 연다).
  - 질문함 목록에는 `공개중 · 제목` / `공개 안 함` 배지(`data-room-badge`).
- **7일 자동 정리 유지** — 공개 여부와 상관없이 답변 완료 후 7일이 지나면 질문 사진·영상과 함께 정리되고 질문방에서도 내려간다(원장님 지시: "친구들의질문방도 기존처럼 답변등록 7일후 다 삭제돼").
- 파일: `src/lib/questionRoom.ts`(제목·검색·배지 계산), `src/lib/questions.ts`(`listPublishedQuestions`·`countPublishedQuestions`·`setQuestionRoom`), `src/student/QuestionRoomScreen.tsx`, `src/admin/QuestionsPanel.tsx`.

### 관리자 (`/admin`, 첫 화면의 `관리자` 버튼)
- 비밀번호 `0801` (`VITE_ADMIN_PASSWORD` 로 변경). 기기에 로그인이 유지되고 로그아웃 버튼이 있습니다.
- **공부기록** (탭 이름, 2026-11-28 — 예전 `대시보드`): 최근 30일 기본, 기간 변경 · 학년 필터(달력·표·그래프 모두 적용) · **공부기록 달력**(2026-11-28 — 날짜 칸에 🏫 학원·🏠 숙제 인원·시간, 날짜를 누르면 그날 상세와 일괄 드래곤볼) · 학년별 요약(접기/펼치기) · 학생 비교 막대그래프 · 미제출 학생(오늘/이번 주/이번 달) · CSV(UTF-8 BOM)
- **기록 수정 모달 — 학원·숙제 따로 입력**: 🏫 학원 공부 / 🏠 숙제 공부의 **공부시간(분)·푼 문제 수**를 각각 고치면 전체 공부시간(`minutes`)·문제 수(`problems`)는 학원+숙제로 자동 계산해 저장합니다(`academy_*`·`homework_*`도 함께 갱신). 학원·숙제 구분이 없던 예전 기록은 기존 기준대로 학원 공부로 채워 열리고, 안내 문구로 알려 줍니다. 표의 칸(공부기록)과 학생 상세의 `수정` 버튼이 같은 모달을 엽니다. 계산은 `src/lib/logEdit.ts`.
- **학원 공부(🏫)와 숙제 공부(🏠)를 따로 집계**: 공부기록 맨 위 **구분 `전체 / 🏫 학원 공부 / 🏠 숙제 공부`** 로 아래 표·통계를 한 번에 바꾼다(표·학생 비교·미제출 카드에도 같은 필터가 있어 스크롤 중에도 바로 바꿀 수 있다).
  - **요약 카드**: 학생 · 🏫 학원 공부 · 🏠 숙제 공부 · 합계 · 푼 숙제 · 1인당 — 학원과 숙제를 항상 따로 보여주고, 푼 숙제·1인당 카드는 고른 구분으로 계산한다.
  - **공부기록 달력 (2026-11-28)**: 날짜 칸마다 그날 공부한 인원과 시간을 🏫 학원공부(파랑)·🏠 숙제공부(빨강)로 보여 준다. 날짜를 누르면 그날 학원/숙제 공부한 학생·기록 없는 학생과 **학원공부 일괄 / 숙제공부 일괄 드래곤볼**(학생별 쏘기 포함) 창이 열린다. 아래 16절 참고.
  - **학생별 요약(학년별)**: 학생마다 🏫 학원 · 🏠 숙제 · 합계 칸이 따로 있고, 고른 구분의 칸을 진하게 보여준다(학년 평균·문제·제출 일수도 그 구분 기준).
  - **학생 비교**: 공부시간/문제수 × 전체/학원/숙제로 골라 **학원만 · 숙제만 따로 순위를 매긴다**(전체일 때는 파랑+빨강 쌓인 막대, 구분을 고르면 그 색 한 줄).
  - **미제출 학생**: `기록 없음 N명 · 🏫 학원 미제출 N명 · 🏠 숙제 미제출 N명` 을 한 줄에 보여주고, 눌러서 그 명단을 본다.
  - **학생 상세(최근 30일)**: 학원·숙제 시간과 문제를 각각, 추이 그래프는 **학원(파랑)·숙제(빨강) 두 선**을 함께 그린다(구분을 고르면 그 선만). CSV 두 종류에도 학원·숙제 칸이 모두 들어간다. 종류가 없던 예전 기록은 학원 공부로 본다.
- **실시간** (상단 탭, 예전 이름 `근두운`): 지금 공부 중인 학생을 **세 줄로** 보여 준다 — 1줄 `이름 + 닉네임`, 2줄 `공부 중/잠깐 쉬는 중 · 시간`, 3줄 배지(성구 `N개 M/7종`, 일반용 `N마리 · M/7색`, 무지개용이 있으면 🌈 개수). 오른쪽 끝은 **글자 없이 드래곤볼 아이콘만 있는 쏘기 버튼**(누르면 화면 위 `한 학생에게 N개` 만큼 쏜다, 접근성 이름은 `이름에게 드래곤볼 N개 쏘기`). 이 3줄 배치는 모바일 세로 화면(360~390px)에서 이름이 `김···` 으로 잘리지 않게 하려고 소민 님 제안을 반영한 것이다. 위쪽 카드에는 **지금 공부 중 N명을 `🏫 학원 N명 · 🏠 숙제 N명` 으로 따로** 센다. **선오공이 드래곤볼 쏘기** 로 **전체 일괄**(공부 중인 학생 전원, 원하면 `쉬는 중인 학생도 포함`) 지급을 하고, 한 번에 1~99개이며 **한 개마다 1~7성구가 랜덤**으로 나온다. 쏘면 드래곤볼이 위로 날아가는 애니메이션과 결과 문구(`4성구 · 7성구` 처럼 나온 성구)가 뜨고 아래 `드래곤볼 지급 이력`(최근 12건)에 남는다. 15초마다 새로 읽는다. 위쪽 카드의 **`오늘 쏜 드래곤볼`은 그날(한국 시간 0시~다음 0시) 지급분만** 더한다 — 아래 작은 글씨는 `5번 기록 · 5명`, 오늘 아직 없으면 `0개 · 아직 없어요`(2026-12-03 수정, 예전에는 이력 목록 **최근 12건**을 그대로 더해 날짜와 상관없이 늘 `12개`로 보였다).
  - **⏹️ 수업 종료 (2026-11-23)** — 활성 세션 카드(학원·숙제 모두)의 배지 줄 오른쪽에 `수업 종료` 버튼이 있다. 누르면 확인 창이 떠서 **학생 이름·학원/숙제·공부 중/쉬는 중·지금까지의 시간**과 **오늘 푼 숙제 수(선택, 비우면 0문제)** 를 보여 주고, `수업 종료` 를 다시 눌러야 마무리한다. 실수로 눌러도 취소할 수 있다.
    - **학원 공부**: 공부 중이면 지금 시각, 쉬는 중이면 멈춘 시각까지의 시간으로 `study_logs` 에 바로 들어간다(문제 수도 함께). 5시간 상한과 자정 넘김 규칙은 학생이 종료할 때와 똑같다.
    - **숙제 공부**: 기존 규칙대로 **승인 대기 제출**로 넘어간다 — 시간은 잡히고 문제 수는 입력한 값(비우면 0), 사진은 학생이 올려 둔 초안이 있으면 그대로 남는다. `숙제관리` 에서 확인해 승인하면 기록에 들어간다.
    - 이미 끝난 세션이면 **기록을 건드리지 않고** `이미 끝나 있었어요` 로 답한다(두 번 눌러도 안전). 끝낸 뒤에도 학생 화면은 멈추지 않고, 10초 안에 **`선생님이 수업을 마무리해서 타이머를 멈췄어요` 결과 화면**으로 저절로 바뀐다.
- **숙제관리** (상단 탭, 2026-11-23 · 승인 대기 건수 배지): 학생이 사진과 함께 낸 숙제 공부를 **한 명씩** 확인한다.
  - `승인 대기 / 승인 / 반려 / 전체` 로 거르고, 목록에 `이름 · 학년 · 날짜 · 시간·문제 수 · 사진 N장 · 승인 대기` 를 보여 준다. 승인 대기는 **오래된 것부터**(먼저 온 학생부터), 처리 내역은 최근 것부터.
  - 상세 창: 학생 이름, 날짜, **공부 시작·종료 시각**, 제출 공부 시간(분), 제출 문제 수, **숙제 사진 갤러리**(누르면 크게 보기 · 좌우 버튼·손가락 밀기·`1 / N` 로 넘기기).
  - **공부 시간 승인 / 반려(0)** · **문항수 승인 / 반려(0)** 를 따로 고르고, 원클릭 **`모두 승인` / `모두 반려`** 보조 버튼도 있다. 문제 수가 아직 없는 제출은 문항수를 승인할 수 없다(반려 = 0문제).
  - **반려 사유 메모**(학생에게 보임, 300자) + 빠른 선택 칩 `풀이 흔적 부족 · 답만 작성됨 · 사진 식별 불가`.
  - **👏 선생님 칭찬 한마디 (선택, 2026-11-23)** — 반려 사유 칸 위에 칭찬 문구 칩 `풀이가 꼼꼼해요 · 글씨가 깔끔해요 · 어려운 문제 잘 고민했어요 · 꾸준히 잘하고 있어요 · 스스로 잘 풀었어요` 와 직접 입력칸(최대 200자).
    - 칩을 누르면 입력칸에 그 문구가 들어가고 다시 누르면 빠진다 — 칩 여러 개나 직접 쓴 글과 섞어도 된다.
    - **비워 두면 한마디 없이 예전처럼 1탭 바로 승인**된다. 모두 반려할 때는 칸이 잠긴다(서버도 반려에는 저장하지 않는다).
    - 처리 완료(승인) 목록의 줄과 상세 창에도 `👏 한마디` 가 함께 보인다.
  - `확인(저장)` 을 누르면 승인한 항목만 그 날 `study_logs` 에 더해지고(통계·랭킹 반영), 반려한 항목은 0으로 확정된다. 저장 뒤 **다음 대기 학생으로 자동 이동**한다.
  - **🐉 바로 드래곤볼 쏘기 (2026-12-04, 훈출 화면 맞춤)** — 목록 위 노란 줄에서 **1인당 개수(1~99)** 를 정하고, 모든 숙제 카드(승인 대기·승인·반려·전체) 오른쪽의 **`🐉 N개 쏘기`** 를 누르면 그 학생에게 바로 쏜다. 개수를 올리면 버튼 문구도 함께 바뀌고, 쏘면 `○○에게 드래곤볼 3개를 쐈어요 (6성구 · 5성구 · 1성구)` 토스트가 뜬다. 카드 본문을 누르면 예전처럼 검토 창이 열리고, 쏘기 버튼은 창을 열지 않는다. 승인·반려와는 별개(승인해도 드래곤볼은 저절로 가지 않는다).
- **오늘 공부 이력 (실시간 탭, 2026-11-28)**: 오늘 기록한 학생 전부를 `🏫 30분 · 4문제 · 🏠 20분 · 3문제` 로 보여 주고, 공부 중이면 `🏫 공부 중 05:12` 배지를 붙인다. 위쪽 **학원공부 일괄 / 숙제공부 일괄** 버튼과 줄마다 `🏫 쏘기`·`🏠 쏘기` 로 드래곤볼을 쏜다(일괄은 확인을 한 번 더).
- **🎟 교환권 지급 확인 · 사용 처리** (실시간 탭): 교환권을 가진 학생을 많이 가진 순서로 보여 주고(이름으로 찾기 가능), `사탕 2` · `1,000P 1` · `10,000P 0` 처럼 학생별 장 수를 눌러 **한 장 사용 처리**한다. 누르면 `학원에서 실제로 지급한 뒤 눌러 주세요` 확인 창이 뜨고, 처리하면 `최근 사용 처리` 기록이 남으며 학생 목록도 바로 다시 읽는다.
- **질문함** (상단 탭, 답변 대기 건수 배지): 학생 질문을 **답변 대기 우선**으로 보고 `답변 대기 / 답변 완료 / 전체` 로 거른다. 사진을 눌러 크게 보고, **선오공이** 이름으로 답변 글 + 해설지 사진 또는 **훈노트 영상**(MP4·WebM·MOV, 50MB 이하)을 달거나 수정하고, 질문을 삭제(사진·영상 포함)할 수 있다.
  - **🐉 바로 드래곤볼 쏘기 (2026-12-04, 훈출 화면 맞춤)** — 목록 위 노란 줄에서 1인당 개수를 정하고, 질문 카드 하단 **`🐉 드래곤볼 N개 쏘기`** 또는 답변 달기 창 안의 **`🐉 이 학생에게 드래곤볼 · 개수 − 1 + 개 · 쏘기`** 를 누르면 그 질문을 쓴 학생에게 바로 쏜다. 답변 창 안에서 쏘아도 창은 닫히지 않고 토스트(`○○에게 드래곤볼 2개를 쐈어요 (7성구 · 5성구)`)만 뜬다.
  - **오래된 질문 자동 정리** — 질문함을 열 때 **답변 완료 후 7일**이 지난 질문과 Storage 사진·영상을 자동으로 지운다(끄기 스위치 있음, `지금 정리` 버튼도 있음). DB 줄만 지우지 않고 파일까지 지워서 무료 용량이 실제로 비워진다.
- **🔔 새 질문 알림** (질문함 맨 위 카드): 이 기기에서 알림을 **켜기/끄기**, 알림 받는 **기기 수**, **테스트 알림 보내기**.
  - 켜면 학생이 질문을 올릴 때마다 휴대폰에 `선오공 새 질문` 알림이 오고, 누르면 `/admin?tab=questions`(질문함)이 바로 열린다.
  - 기기마다 따로 켜야 한다(원장님 폰·태블릿 각각). 아이폰은 홈 화면에 추가한 선오공에서만 켤 수 있다(iOS 16.4+).
- **학생 관리 탭 없애고 「훈출」로 일원화** (2026-11-27): 관리자 탭에서 **`학생 관리` 를 뺐다**. 원생 추가·수정·삭제·학년·닉네임(근두운 닉네임 바꾸기·비우기)은 통합 앱 **「훈출」(`hoonmath-app`) → 원생·포인트** 한곳에서만 한다. 선오공에서는 **공부기록·실시간·랭킹·숙제관리·질문함** 에 학생 이름·학년·닉네임이 그대로 보이고, 공부기록 칸을 눌러 기록 수정/삭제하는 기능도 그대로다(`src/admin/StudentsPanel.tsx` 삭제, `?tab=students` 로 열던 길도 없어짐 — 알림 딥링크는 원래 `?tab=questions` 뿐).
- **모바일 좌우 스와이프로 탭 이동** (2026-11-21): 관리자 화면을 **왼쪽으로 밀면 다음 탭, 오른쪽으로 밀면 이전 탭**(실시간 → 공부기록 → 숙제관리 → 질문함 → 랭킹, 2026-11-28). 손가락이 **60px 넘게** 움직였고 **가로 이동이 세로 이동의 1.5배보다 클 때만** 탭이 넘어가서 세로 스크롤과 섞이지 않습니다. **입력창·선택 상자·글자 수정 영역, 모달·사진 확대, 가로로 넘치는 표**(탭 줄·표) 안에서는 표를 넘기는 동작이 우선이라 탭이 바뀌지 않습니다(두 손가락 확대도 제외). 판정은 `src/lib/adminSwipe.ts` 의 순수 함수, 화면 처리는 `AdminApp` 의 `onTouchStart`/`onTouchEnd`.
- **랭킹**: 이번 달(기본) / 지난달 / 월 선택 / 전체 누적, 학년 필터, **연속은 `🔥 연속 학원 공부`(🏫 학원 공부한 평일만 — 토·일 제외, 금→월 이어짐) · `🔥 연속 숙제 공부`(🏠 숙제 공부한 모든 요일) 두 가지로 따로** TOP3, **공부시간은 `전체 공부시간`(학원+숙제) · `🏫 학원 공부` · `🏠 숙제 공부` 세 가지로 따로** TOP3, **🐉 드래곤볼 TOP3**(기간과 무관한 현재 보유 — **일반용 1마리 = 성구 7개, 무지개용 1마리 = 성구 49개**로 쳐서 정렬하고, 이름 옆에 `🐲 일반용 N마리(M/7색) · 🌈 무지개용 N마리`), **문제는 `🏠 숙제 공부 문제 수` TOP3**(칸 아래 설명은 `푼 숙제`). 관리자 랭킹은 `실명 + 학년 + 닉네임(있으면)` 으로 보여 주고, 동점은 같은 순위(제출 일수 많은 학생 먼저). 랭킹 이미지는 훈출 PDF 로 뽑는다(2026-11-29 「이미지로 저장」 버튼 제거)

### 홈 화면 설치(PWA) 및 새 질문 알림(웹 푸시)
`public/manifest.webmanifest` — `display: standalone`, `theme_color #12296B`, `background_color #ffffff`.
(`display: "fullscreen"` 은 상태 표시줄까지 사라져 시계·배터리를 볼 수 없어 쓰지 않았다. 화면 안의 `⛶ 전체화면` 버튼이 주소창만 숨긴다.)
학생 첫 화면 아래에 iOS Safari / Android Chrome 설치 안내 배너가 뜨고, 닫으면 `localStorage`에 기억해 다시 뜨지 않는다.

**서비스 워커(`public/sw.js`)는 알림만 담당한다.** 캐시·오프라인 저장은 하지 않고 `fetch` 를 가로채지도 않는다(push 이벤트 → 알림 표시, 알림을 누르면 `/admin?tab=questions`).

**새 질문 알림**: 관리자 `/admin` → **질문함** 맨 위의 **🔔 새 질문 알림** 카드에서 켜고 끈다.
- 켜기 = `Notification.requestPermission()` → `navigator.serviceWorker.register('/sw.js')` → `pushManager.subscribe({ userVisibleOnly: true, applicationServerKey })` → Supabase `push_subscriptions` 에 저장
- 학생이 질문을 올리면 `src/lib/questions.ts` 의 `createQuestion` 이 **기다리지 않고**(non-blocking) `POST /api/notify-question` 을 호출한다 → Vercel Serverless Function `api/notify-question.ts` 가 `web-push`(VAPID)로 등록된 관리자 기기에 발송(제목 `선오공 새 질문`, 본문 `{학생이름} 학생이 질문을 올렸어요!`). 만료된 구독(404/410)은 자동으로 지운다.
- 같은 질문에 두 번 알리지 않도록 `study_questions.push_notified_at` 을 한 번만 표시한다(요청이 겹쳐 와도 한 번).
- **관리자만** '테스트 알림 보내기'를 쓸 수 있다(`x-sunogong-admin` 머리글 = 관리자 비밀번호).
- 아이폰은 **홈 화면에 추가한 선오공**에서만 알림을 켤 수 있어(iOS 16.4+) 그 안내를 화면에 띄운다.

**필요한 Vercel 환경변수** (Production)

| 변수 | 설명 |
|---|---|
| `VAPID_PRIVATE_KEY` | **필수·비밀**. `npx web-push generate-vapid-keys` 의 privateKey 값. 없으면 알림 서버가 503 `push_not_configured` 로 답하고 화면에 안내가 뜬다 |
| `VAPID_PUBLIC_KEY` | 선택. 비워도 `src/lib/pushBoard.ts` · `api/notify-question.ts` 의 기본 공개 키를 쓴다(키를 바꿀 때만 넣으면 된다) |
| `VAPID_SUBJECT` | 선택. 기본 `mailto:illkg1@gmail.com` |

---

## 6. 타이머 규칙 (서버 기준)

모든 시각은 Supabase 서버 `now()` 로 저장하고, 화면 숫자는 서버 시각과 기기 시각의 차이를 보정해 계산합니다.

| 규칙 | 처리 위치 |
|---|---|
| 시작/일시정지/계속/종료 시각 저장 | `start_session`, `pause_session`, `resume_session`, `finish_session` |
| 진행 중인 세션이 있으면 코드 입력 시 타이머로 복귀 | `active_session` → `start_session` |
| 하루 여러 번 → `study_logs`(학생+날짜 unique)에 누적 합산 | `finish_session` 의 `on conflict do update` |
| 학원/숙제 구분 저장 (`study_sessions.kind`) 과 종류별 집계 (`study_logs.academy_*`, `homework_*`) | `start_session(p_kind)`, `finish_session` |
| **학원 공부: 화면을 꺼도 시간은 계속 간다** (공부 시간으로 인정) | `visibilitychange`/`blur`/`pagehide` 로는 멈추지 않음 |
| 학원 공부: 페이지를 떠날 때는 그 시각만 남긴다 (아이폰은 화면 잠금에도 pagehide 가 와서 멈추지 않음) | `heartbeatBeacon` (keepalive) |
| **숙제 공부: 화면을 끄거나 다른 화면·앱으로 나가면 즉시 일시정지** | `visibilitychange hidden`/`blur`/`pagehide` → `pause_sessionBeacon`(keepalive) + 화면 즉시 반영 |
| 숙제 공부: 요청이 닿지 못해도 서버가 30초 뒤 자동 일시정지 (멈춘 시각 = 마지막 신호) | `reconcile_session` (kind = homework) |
| 앱을 닫았다가 다시 열면 마지막 신호 시각까지로 일시정지 (**숙제 공부만** — 학원 공부는 2026-11-27 부터 멈추지 않는다) | 클라이언트 `isHeartbeatStale` + `pause_session` |
| **공부 중 '선오공에게 질문하기' 창을 여는 동안(카메라로 넘어간 시간 포함)에는 숙제 공부도 멈추지 않는다** | `holdOnLeave` — 창을 닫을 때 마지막 신호를 현재로 다시 맞춤 |
| 10초마다 마지막 신호 시각만 갱신 (서버가 임의로 멈추지 않게) | `study_sessions.last_heartbeat_at` 직접 갱신 |
| 일시정지 시간은 한 번만 뺀다 (멈춘 시각 = 마지막 신호면 그 뒤 시간은 이미 안 세므로 `paused_seconds` 를 또 더하지 않음) | `pause_session` |
| 1회 최대 5시간(300분), 넘으면 자동 종료 | 클라이언트 안내 + 서버 18,000초 상한 |
| **쉬는 지 30분 → `아직 공부 중인가요?` 알림창 + 진동·안내음·브라우저 알림** | 클라이언트 `pauseStage`·`alertPauseCheck` (`src/lib/pauseWatch.ts`, `src/lib/studentAlert.ts`) |
| **응답 없이 쉬는 시간 총 60분 → 자동 종료** (공부 시간은 쉬기 전까지; 1분도 공부하지 않았으면 기록·질문 없음) | `auto_end_paused_session` |
| **학원 공부는 푼 문제 수를 묻지 않는다 (2026-12-02)** — 숙제 공부만 다음 접속 때 사진·문제 수를 낸다 | `pendingProblemQueue`·`mergePendingItems`(학원 세션 제외), `pending_homework_submissions` |
| **자정(00:00) 전에 종료를 누르지 않으면 기록하지 않고 버린다** | 클라이언트 자정 타이머 + `discard_session`, `reconcile_session` |
| 같은 종료 요청이 두 번 와도 기록이 두 번 쌓이지 않음 | `finish_session` 이 `finished` 상태를 먼저 확인 |
| **선생님이 실시간 탭에서 「수업 종료」** — 공부 중이면 `now()`, 일시정지 중이면 `paused_at` 까지로 정산(5시간 상한·자정 넘김 규칙은 그대로) | `admin_end_study_session` → `finish_session`(학원) · `close_homework_session`(숙제, 승인 대기) |
| **학생 기기가 타이머에 머물러 있어도 선생님 종료를 알아챈다** — 10초마다 상태를 읽어 `finished` 면 결과 화면으로, 화면을 다시 켜면 바로 확인 | `study_session_state` + `useStudyTimer` 의 종료 확인(10초·화면 복귀 시) |

화면이 꺼지지 않도록 **Screen Wake Lock** 을 쓰고, 지원하지 않는 브라우저에서는
`화면을 켜둔 채로 공부해주세요` 안내를 보여줍니다.

> 웹 브라우저는 "화면 꺼짐"과 "다른 앱으로 전환"을 완전히 구분하지 못합니다. 그래서 숙제 공부는
> 화면 꺼짐·앱 전환·창 포커스 이탈을 모두 "나갔다"로 보고 멈춥니다(요청하신 동작). 학원 공부는
> 반대로 화면이 꺼져도 계속 흐릅니다.

---

## 7. 폴더 구조

```
sunogong/
├─ index.html                 # meta, og:image, manifest, 폰트
├─ api/notify-question.ts     # Vercel Serverless Function — 새 질문 웹 푸시 발송
├─ public/
│  ├─ manifest.webmanifest
│  ├─ sw.js                   # 서비스 워커(알림 표시·클릭 이동만)
│  ├─ images/                 # mascot-full / mascot-face / hunsu-logo / og-image
│  └─ icons/                  # icon-192 / icon-512 / apple-touch-icon
├─ supabase/
│  ├─ schema.sql              # 테이블 6개 + RPC + Storage 버킷 + RLS
│  ├─ seed.sql                # 기존 51명 + 2건
│  ├─ migrate-2026-11-21-questions.sql  # '선오공에게 질문하기' 표·버킷·정책
│  ├─ migrate-2026-12-02-question-room.sql  # 「친구들의 질문방」 제목·공개 칸·set_question_room
│  ├─ migrate-2026-11-21-push.sql       # 새 질문 알림 구독 표
│  ├─ migrate-2026-11-21-kintoun-dragonball.sql  # 닉네임·근두운·드래곤볼 함수·표
│  ├─ migrate-2026-11-21-dragonball-stars.sql   # 1~7성구 도감(성구 맵·랜덤 지급·지급 이력)
│  ├─ migrate-2026-11-21-rainbow-ball.sql       # (지난 규칙) 무지개 볼 — 지금은 아래 파일이 대신한다
│  ├─ migrate-2026-11-22-color-dragons-tickets.sql  # 일반용 7종·무지개용·교환권·사용 처리
│  ├─ migrate-2026-11-22-candy-pick-stars.sql       # 사탕교환권 — 쓸 성구 2개를 직접 고르기
│  ├─ migrate-2026-11-22-secret-black-dragon.sql    # 히든 검은용·시크릿쿠폰
│  ├─ migrate-2026-11-23-homework-photo-approval.sql  # 숙제 사진 인증·시간/문항수 승인·Storage homework-photos
│  ├─ migrate-2026-11-23-homework-photo-resume.sql    # 숙제 사진 초안(탭이 튕겨도 이어서 제출)
│  ├─ migrate-2026-11-23-homework-teacher-comment.sql # 승인 때 「선생님 칭찬 한마디」(teacher_comment)
│  ├─ migrate-2026-11-23-admin-end-study.sql        # 관리자 「수업 종료」·학생 기기의 종료 확인(ended_by_admin)
│  ├─ verify-2026-11-22-secret-black-dragon.sql     # 검은용 확률·보너스·교환 검증(되돌림)
│  ├─ verify-2026-11-22-candy-pick-stars.sql        # 사탕교환권 성구 고르기 검증(되돌림)
│  ├─ verify-2026-11-23-homework-teacher-comment.sql # 칭찬 한마디 저장·200자·반려·예전 호출 검증(되돌림)
│  └─ verify-2026-11-21-kintoun-dragonball.sql   # 근두운·드래곤볼 SQL 검증(되돌림)
├─ tools/make_placeholders.py # 자리표시자 이미지 생성(선택)
├─ tools/lib-test.ts          # 날짜·집계·랭킹·타이머·기기 판별·질문(Q&A)·알림·성구 도감·스와이프 계산 테스트(개발용)
├─ tools/make_dragonballs.py  # 1~7성구 아이콘(public/dragonballs/1~7.png) 생성 스크립트
├─ tools/make_color_dragons.py # 일반용 7종(색만 바꾼 신룡) + 교환권 아이콘 생성 스크립트
├─ tools/e2e-color-dragons-tickets.mjs # 일반용·무지개용·교환권 실서비스 E2E(검증용 학생은 끝나고 삭제)
├─ tools/e2e-candy-pick-stars.mjs # 사탕교환권 성구 고르기 실서비스 E2E(검증용 학생은 끝나고 삭제)
├─ tools/make_mascot.py       # 마스코트 → 전신·얼굴·앱 아이콘·og-image 생성 스크립트
├─ tools/make_shenron.py      # 무지개 신룡 → public/dragonballs/shenron.png
├─ tools/ssr-smoke.tsx        # 모든 화면 렌더 확인(개발용)
├─ tools/check-login-quotes.mjs # 배포된 로그인 화면 360px — 오늘의 한줄 카드 표시·눌러도 그대로·새로 열면 무작위 + 스크린샷(개발용)
├─ tools/e2e-homework-approval.mjs # 숙제 사진 제출·시간/문항수 승인 실서비스 E2E(검증용 학생은 끝나고 삭제)
├─ tools/e2e-homework-draft.mjs    # 숙제 사진 초안(사진 1장씩 저장·이어서 제출·자동 종료·정리) 실서비스 E2E
├─ tools/e2e-homework-praise.mjs   # 승인 칭찬 한마디(저장·학생 목록·200자·반려·예전 호출) 실서비스 E2E
├─ tools/e2e-admin-end-study.mjs   # 관리자 「수업 종료」 실서비스 E2E(학원·숙제·일시정지·두 번 누름·자정 넘김·실제 세션 무사고)
├─ tools/check-admin-end-study.mjs # 배포된 관리자 실시간 탭 360px — 「수업 종료」 버튼·확인 창·학생 화면 전환 + 스크린샷
├─ tools/check-admin-calendar.mjs # 배포된 관리자 화면 — 공부기록 달력·날짜 상세·일괄/개별 드래곤볼·두 선 그래프·「푼 숙제」·학생 「지난번 푼 문제 수」 + 스크린샷(검증 학생은 끝나고 삭제)
├─ tools/check-question-room.mjs # 배포된 화면 — 질문방 제목·공개/가리기·학생 목록·검색·상세 영상 재생·익명성·7일 정리 + 스크린샷(검증 데이터는 끝나고 삭제)
├─ tools/check-student-exit.mjs # 배포된 화면 360px — 홈 뒤로가기 한 번 더 안내·두 번에 종료·하위 화면 뒤로가기 + 스크린샷(검증 학생은 끝나고 삭제)
├─ tools/check-ranking-pdf.mjs # 배포된 관리자 랭킹 — 「📄 PDF 저장」 내려받기·파일명·A4 한 장·안내 문구 + 스크린샷(화면만 읽고 PDF만 받는다)
├─ tools/check-homework-ui.mjs  # 배포된 화면 360px — 학생 숙제 제출 창·홈 승인 표시·관리자 숙제관리 상세 + 스크린샷(개발용)
├─ tools/check-dragonball-send-panels.mjs # 배포된 관리자 — 숙제관리·질문함 카드에서 바로 드래곤볼 쏘기(노란 줄·카드 버튼·답변 창 줄·DB 이력·토스트) + 스크린샷(검증 데이터는 끝나고 삭제)
└─ src/
   ├─ main.tsx, App.tsx, index.css
   ├─ lib/                    # supabase.ts, api.ts, time.ts, session.ts, stats.ts, logEdit.ts(기록 수정 계산), grades.ts, csv.ts, device.ts, types.ts,
   │                          # questions.ts(Q&A DB·Storage), questionBoard.ts(질문 순수 함수), imageCompress.ts(사진 줄이기),
   │                          # push.ts(알림 켜기/끄기·구독 저장), pushBoard.ts(알림 순수 함수·VAPID 공개 키),
   │                          # kintoun.ts(근두운·드래곤볼·일반용·교환권 DB 함수), kintounBoard.ts(근두운 순수 함수 — 닉네임·순위·구름·성구·일반용·교환권),
   │                          # adminSwipe.ts(관리자 좌우 스와이프 탭 이동 판정 — 거리·기울기·예외 영역),
   │                          # pauseWatch.ts(쉬는 시간 30분·60분 판정과 문제 수 입력 순수 함수), studentAlert.ts(진동·안내음·브라우저 알림),
   │                          # quotes.ts(학생 코드 입력 화면의 「오늘의 한줄」 124개 · 무작위로 하나 고르는 pickQuote),
│                          # academy.ts(학원 이름 한 곳 — VITE_ACADEMY_NAME), rankingPoster.ts(관리자 랭킹 A4 포스터 PDF — 캔버스+순수 JS),
   │                          # homework.ts(숙제 제출 DB·Storage), homeworkBoard.ts(숙제 제출 순수 함수 — 사진 수·상태·승인 결과·대기 합치기),
   │                          # photoPick.ts(사진 고르기 순수 함수 — 바로 찍기/앨범 버튼 이름·5장 합치기·사진 여부),
   │                          # camera.ts(앱 안 카메라 순수 함수 — 지원 판정·카메라 조건·오류 안내·찍은 사진 크기/이름),
   │                          # homeworkPhotos.ts(숙제 사진 초안 순수 함수 — 항목·경로·문제 수 변환·다시 열기 판단),
   │                          # calendar.ts(관리자 공부기록 달력 — 격자·날짜별 학원/숙제 합계·하루 상세·칸 시간 표기),
   │                          # dragonballSend.ts(달력·오늘 공부 이력의 일괄/개별 드래곤볼 쏘기 문구·지급 이력 메모)
   ├─ components/             # ErrorBoundary, Brand(마스코트·로고·푸터), Keypad, Modal, ImageViewer(사진 확대), PhotoPager(사진 좌우 넘기기), InstallBanner, DesktopBlockScreen(PC 안내), KintounCloud(구름·드래곤볼),   │                          # QuoteCard(오늘의 한줄 카드 — 화면을 열 때 무작위 한 개, 누를 수 없음),
   │                          # PhotoInputButton(사진 고르기 버튼 — 누를 수 있는 투명 input 을 버튼 위에 겹쳐 안드로이드에서 몇 번을 다시 눌러도 카메라·앨범이 열린다),
   │                          # PhotoCaptureButton(「📷 바로 찍기」 — 앱 안 카메라 우선, 못 쓰는 기기만 사진 선택기로 폴백),
   │                          # InAppCamera(앱 안 카메라 창 — getUserMedia·셔터·다시 찍기·이대로 올리기·오류/폴백)
   ├─ student/                # StudentApp, CodeEntry, ChooseStudent, Home, Timer, Result, useStudyTimer,
   │                          # HomeworkSubmissionRow(숙제 제출 한 줄 — 반려 사유·👏 선생님 한마디 민트 박스),
   │                          # QuestionBoardScreen(질문 화면), QuestionAskForm(질문 올리기 폼), LiveKintounCard(근두운·내 드래곤볼·일반용·교환권), CandyPickModal(사탕교환권 성구 고르기), BlackDragonRevealModal(검은용 등장 창·전설),
   │                          # PendingProblemsModal(지난번 푼 문제 수·지난 숙제 제출)·usePendingProblems(대기 목록),
   │                          # HomeworkPhotoPicker(숙제 사진 고르기 — 📷 바로 찍기(앱 안 카메라) + 🖼️ 앨범에서 고르기(multiple), 합쳐서 5장·미리 보기),
   │                          # useHomeworkPhotos(사진을 고르는 즉시 1장씩 줄여 업로드 + DB 초안 저장·되살리기)
   └─ admin/                  # AdminApp, AdminLogin, Dashboard(공부기록 달력), RankingPanel, QuestionsPanel(질문함), PushNotifyPanel(알림 설정),
                              # KintounPanel(실시간 탭·드래곤볼 쏘기·오늘 공부 이력·수업 종료), LiveSessionRow(지금 공부 중 한 줄 — 쏘기·수업 종료 버튼),
                              # DayDetailModal(달력 날짜 상세 — 공부한/안 한 학생·일괄 드래곤볼), DragonballBulk(학원·숙제 일괄 쏘기 + 확인),
                              # EndStudyModal(수업 종료 확인 창), HomeworkPanel(숙제관리), PraiseEditor(선생님 칭찬 한마디 칩·입력),
                              # StudentDetailModal(학생별 기록·두 선 그래프), Charts(HorizontalBars·SplitBar·DualTrendChart), 모달들
```

---

## 8. 배포 메모

- 글꼴: 앱 전체가 **나눔스퀘어 라운드(NanumSquareRound)** 를 씁니다. 웹폰트 파일(`400·700·800`)은
  `public/fonts/` 에 함께 들어 있어 외부 CDN 없이 서비스에서 바로 받습니다(`src/index.css` 의 `@font-face`).
  라이선스는 SIL Open Font License 1.1 이며 같은 폴더의 `OFL.txt` 에 있습니다. 글꼴을 바꾸려면
  `tailwind.config.js` 의 `fontFamily` 와 `src/index.css` 의 `@font-face` 를 같이 고치면 됩니다.
- 정적 호스팅(Vercel, Netlify, Cloudflare Pages 등)에 `dist/` 를 올리고, 빌드 명령은 `npm run build`.
- `/admin` 으로 바로 들어오는 주소가 404가 되지 않도록 **SPA rewrite** 를 켜 주세요.
  - Vercel: `{ "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }] }`
  - Netlify: `/* /index.html 200`
- 환경변수(`VITE_*`)는 빌드 시점에 들어갑니다. 값을 바꾸면 다시 빌드해야 합니다.
- **`api/notify-question.ts` 는 Vercel 이 `api/` 폴더를 보고 자동으로 서버리스 함수로 배포합니다**(`/api/notify-question`). 따로 설정할 것은 없고, 서버 전용 비밀 값만 환경변수로 넣으면 됩니다 — `VAPID_PRIVATE_KEY`(필수), `VAPID_PUBLIC_KEY`·`VAPID_SUBJECT`(선택), `VITE_SUPABASE_URL`·`VITE_SUPABASE_ANON_KEY`·`VITE_ADMIN_PASSWORD`(앱과 같은 값). 위 '홈 화면 설치(PWA) 및 새 질문 알림' 절의 표를 보세요.

### 보안에 대해
- 앱은 Supabase **anon 키**로 동작하고, `students`/`study_sessions`/`study_logs`/`study_questions`/`push_subscriptions`/`dragonball_grants` 는 RLS 정책상 익명 사용자도 읽고 쓸 수 있습니다.
  (학생이 코드만으로 기록을 남기는 구조라 필요합니다. 알림 구독 표도 서버 함수가 같은 anon 키로 읽고 지웁니다.)
  **근두운은 `live_study_board()` 함수가 닉네임·시간·성구 개수만 돌려주므로 화면에는 실명이 나가지 않지만, anon 키를 아는 사람이 표를 직접 읽으면 학생 이름을 볼 수 있는 것은 예전과 같습니다.** 완전히 가리려면 Supabase Auth(학생·교사 계정)로 바꿔야 하며, 그 작업은 이어서 할 수 있습니다.
  그래서 `push_subscriptions` 의 `endpoint`·`p256dh`·`auth` 는 anon 키로 읽힐 수 있지만, 그 값만으로는 다른 기기로 알림을 보낼 수 없습니다(VAPID 비밀 키는 Vercel 서버에만 있음).
- 질문 사진·답변 사진/영상은 **비공개 Storage 버킷**(`question-images`)에 올라가고, 화면에서는 1시간짜리 **서명 URL** 로만 보입니다.
  버킷 정책은 앱과 같은 anon 키로 읽고 쓰는 구조라, 강한 보호가 필요하면 Supabase Auth(교사·학생 계정)로 바꾸는 것을 권합니다.
- 관리자 비밀번호는 **화면 잠금** 수준입니다. 데이터 자체를 보호해야 한다면 Supabase Auth(교사 계정)와
  역할 기반 RLS로 바꾸는 것을 권합니다. 필요하면 그 작업도 이어서 해 드릴 수 있어요.

---

## 9. 검증한 것

```bash
npm run build       # tsc -b + vite build 통과 (타입 오류 0)
```

추가로 개발용 점검 스크립트를 돌려 두었습니다.

```bash
# 1) 날짜·집계·랭킹·타이머 계산 단위 테스트
npx vite build --ssr tools/lib-test.ts --outDir .smoke && node .smoke/lib-test.js

# 2) 모든 화면이 오류 없이 그려지는지 (서버 없이 첫 렌더 확인)
npx vite build --ssr tools/ssr-smoke.tsx --outDir .smoke2 && node .smoke2/ssr-smoke.js

# 3) SQL 문법 검증 (PostgreSQL 파서)
python3 -c "import pglast; pglast.parse_sql(open('supabase/schema.sql').read())"

# 4) 근두운·드래곤볼 SQL 검증 (검증용 학생을 만들었다가 자동으로 되돌립니다)
#    Supabase SQL Editor 에 supabase/verify-2026-11-21-kintoun-dragonball.sql 을 붙여넣고 실행

# 4-2) 일반용·무지개용·교환권 실서비스 E2E (앱과 같은 anon 키로 실제 Supabase 에 붙음)
#     node tools/e2e-color-dragons-tickets.mjs

# 4-3) 히든 검은용·시크릿쿠폰 검증 (확률 표본·강제 보너스·교환·사용, 검증용 학생은 삭제)
#     Supabase SQL Editor 에 supabase/verify-2026-11-22-secret-black-dragon.sql 을 붙여넣고 실행

# 4-4) 사탕교환권 성구 고르기 SQL 검증 (같은 성구 2개·서로 다른 2개·잘못된 고르기·예전 호출, 검증용 학생은 삭제)
#     Supabase SQL Editor 에 supabase/verify-2026-11-22-candy-pick-stars.sql 을 붙여넣고 실행

# 4-5) 사탕교환권 성구 고르기 실서비스 E2E (앱과 같은 anon 키, 검증용 학생은 끝나고 삭제)
#     node tools/e2e-candy-pick-stars.mjs

# 4-6) 숙제 승인 칭찬 한마디 SQL 검증 (승인 저장·200자·모두 반려·예전 호출, 검증용 학생은 삭제)
#     Supabase SQL Editor 에 supabase/verify-2026-11-23-homework-teacher-comment.sql 을 붙여넣고 실행

# 5) 쉬는 시간 30분·60분 자동 종료 실서비스 확인 (앱과 같은 anon 키로 실제 Supabase 에 붙음)
#    시작 → 일시정지 → 61분 전에 멈춘 것으로 옮김 → 자동 종료 → 문제 수 입력 → 되돌리기
node tools/e2e-pause-autoend.mjs

# 6) 숙제 사진 제출·시간/문항수 분리 승인 실서비스 E2E (검증용 학생은 끝나고 삭제)
#    제출(사진 필수·5장 제한) → 기록에 바로 안 들어감 → 시간만/문항만/모두 반려 승인 →
#    기록에 승인분만 반영 → 드래곤볼은 지급하지 않음 → 60분 자동 종료 뒤 문제 수·사진 채우기 → 학원 공부는 그대로
node tools/e2e-homework-approval.mjs

# 6-2) 숙제 사진 초안(탭이 튕겨도 이어서 제출) 실서비스 E2E — 검증용 학생은 끝나고 삭제
#      초안 저장(사진 1장씩) → 목록에 안 보임 → 제출하면 초안이 제출로 → 60분 자동 종료가 초안의 사진·문제 수를 살림 →
#      같은 세션 두 번 제출해도 한 줄 → 초안 지우기 → 1분 미만은 남길 것 없음 → 세션 삭제 시 초안 정리
node tools/e2e-homework-draft.mjs

# 6-2-2) 숙제·질문 사진 「📷 바로 찍기」 앱 안 카메라 (가짜 카메라로 실제 촬영까지) — 검증용 학생은 끝나고 삭제
#      셔터 → 미리 보기 → 다시 찍기/이대로 올리기 → 1/5(탭 새로고침 0회) → 앨범 3/5 → 제출·Storage 사진 →
#      질문 사진도 같은 창 → 권한 거부면 안내 + 사진 선택기 폴백 → 5장 잠금
node tools/check-inapp-camera.mjs https://sunogong.vercel.app /workspace/downloads

# 6-3) 숙제 승인 「선생님 칭찬 한마디」 실서비스 E2E — 검증용 학생은 끝나고 삭제
#      승인+칭찬 저장 → 학생 목록에 그대로 → 칩 여러 개 → 예전 4개 인자 호출 → 모두 반려면 미저장 →
#      200자 초과 거절 → 공백만 null → 두 번 처리 거절 → 기록·드래곤볼 그대로
node tools/e2e-homework-praise.mjs

# 6-4) 관리자 「수업 종료」 실서비스 E2E — 검증용 학생은 끝나고 삭제
#      공부 중 25분 → 7문제로 종료 → 기록·두 번 누름·일시정지 세션(paused_at 기준) → 숙제는 승인 대기 →
#      숙제 30초·0문제 → 자정 넘김 → 없는 세션 → 실제 운영 세션은 그대로
node tools/e2e-admin-end-study.mjs

# 6-5) 지난 날짜 미종료 세션 자동 정리 — SQL 검증(운영 DB) + 실서비스 E2E(검증용 학생은 끝나고 삭제)
#      Supabase SQL Editor 에 supabase/verify-2026-11-23-stale-session-cleanup.sql 을 붙여넣고 실행
#      미리보기·정산(25분)·폐기·숙제 승인 대기(30분)·오늘 세션 그대로·두 번째 0건·안전장치 null
node tools/e2e-stale-session-cleanup.mjs

# 7) 배포된 화면 360px 확인 + 스크린샷 (학생 숙제 제출 창·홈 승인 표시·관리자 숙제관리 상세)
node tools/check-homework-ui.mjs https://sunogong.vercel.app /workspace/downloads

# 7-2) 배포된 관리자 실시간 탭 360px — 「수업 종료」 버튼·확인 창·학생 화면 자동 전환 + 스크린샷
node tools/check-admin-end-study.mjs https://sunogong.vercel.app /workspace/downloads

# 7-3) 숙제 제출 뒤 화면이 멈추던 문제(창 body 스크롤 잠금) — 제출 뒤 홈 스크롤·달력·버튼까지
#      사진 찍어 제출(다시 찍기) → 결과 → 홈 스크롤/달력/바꾸기/숙제 시작/나가기 → 사진 없이 제출 → 취소 뒤 다시 제출
node tools/check-homework-freeze.mjs https://sunogong.vercel.app /workspace/downloads
```

결과: 단위 테스트 전부 통과(**976건** — 날짜·집계·학원/숙제 분리 집계·기록 수정 계산·비율·랭킹·타이머(경과·쉬는 시간·자동 종료 단계)·기기 판별·질문(Q&A)·알림(VAPID 키·기기 판별·구독 저장 모양·오류 문구)·근두운(닉네임·시간·구름·실시간 순위·타이머 근두운 줄·드래곤볼) 계산, 랭킹 전체/학원/숙제 분리·드래곤볼 순위·동점 처리, **일반용 7종(색 맵·총 마리·모은 색·도감·뽑기 조건)·무지개용 합성 조건·교환권(사탕·1,000P·10,000P 개수와 문구)·드래곤볼 힘(일반용=성구 7개, 무지개용=성구 49개)**·통계 구분(전체/학원/숙제 — 학생별·하루 기록·미제출 명단), 관리자 좌우 스와이프 42건(60px·1.5배 기준, 첫/끝 탭, 입력창·모달·가로 스크롤 예외, 컨테이너 바깥 무시), 문제 수 대기 목록·지난 공부 표시·자동 종료 안내 문구, **「오늘의 한줄」 124개·모든 명언의 출처·문구 중복 없음·무작위 번호 범위(난수 0·1·범위 밖·NaN)·124개 전부 고를 수 있음·1,001번 범위 확인 15건·사진 초안 19건**), **35개 화면** + 일반용 뽑기·무지개용 합성·사탕교환권·포인트 교환권 버튼, 관리자 교환권 사용 처리 칸·이름 찾기·일반용/무지개용 안내, 통계 구분 필터·실시간 학원/숙제 인원·일시정지 중 타이머·지난번 푼 문제 수 창까지 렌더 성공(스모크 370건 — 코드 입력 화면의 오늘의 한줄 카드 7건 포함, 검은용 `???` 칸(홈은 물음표만·전설 문구 없음·다른 화면 전설 0)과 등장 창의 전설 다섯 줄·순서·확률 숫자 없음 12건)(관리자 알림 카드·근두운 패널·세션 넘긴 근두운 줄 포함), `schema.sql`/`seed.sql`/`migrate-2026-11-21-questions.sql`/`migrate-2026-11-21-push.sql`/`migrate-2026-11-21-kintoun-dragonball.sql`/`migrate-2026-11-21-dragonball-stars.sql`/`migrate-2026-11-21-rainbow-ball.sql`/`migrate-2026-11-22-pause-autoend.sql`/`migrate-2026-11-22-color-dragons-tickets.sql`/`migrate-2026-11-22-secret-black-dragon.sql`/`migrate-2026-11-23-homework-photo-approval.sql`/`migrate-2026-11-23-homework-photo-resume.sql`/`migrate-2026-11-23-homework-teacher-comment.sql`/`migrate-2026-11-23-admin-end-study.sql`/`migrate-2026-11-23-problems-limit-student-edit.sql` 문법 오류 없음, 근두운 SQL 검증 7건 통과, **검은용 SQL 검증 통과**(40만 번 표본 확률·강제 보너스·원래 용 유지·시크릿쿠폰 교환·사용), **쉬는 시간 자동 종료 실서비스 E2E 23건 통과**, **관리자 「수업 종료」 실서비스 E2E 49건 통과**, **일반용·무지개용·교환권·검은용 실서비스 E2E 49건 통과**(21개 지급 → 성구 2개 → 사탕교환권 → 1~7성구 → 일반용 랜덤 → 7종 → 무지개용 → 1,000P·10,000P 교환권 → 관리자 사용 처리·두 번 사용 거절·사용 기록·검은용→시크릿쿠폰·시크릿쿠폰 사용 처리·앱에서 확률 함수를 부를 수 없음·예전 함수 이름 호환까지). 검증 데이터는 되돌려 남은 검증용 학생·세션·기록 0건입니다.
배포 뒤 실제 화면에서도 확인했습니다 — **관리자 360px·390px**: `김민수 열공몬 / 공부 중 · 53:21 / 5개 4/7종 · 2마리 2/7색` 처럼 세 줄이 잘리지 않고 나오고 오른쪽 끝에 드래곤볼 아이콘만 있는 쏘기 버튼이 있습니다(스크린샷 `browser/sunogong-admin-live-list-360-*.png`, `...-390-*.png`). **교환권 사용 처리**: 시크릿쿠폰 1장을 눌러 확인 창 → `사용 처리` 로 0장이 되고 `ticket_uses` 에 `secret` 1줄이 남으며 칩이 사라지는 것까지 확인했습니다(9건, `browser/sunogong-admin-ticket-used-390-*.png`). **학생 홈 360·390px**: 교환권·성구 도감·일반용 7종·무지개용·검은용(가진 학생만)이 한 화면 폭에서 읽히고(`browser/sunogong-student-dragons-360-*.png` 등), 검은용이 없는 학생 화면에는 `검은용`·`시크릿쿠폰`·확률 문구가 하나도 없습니다(5건, `browser/sunogong-student-dragons-noblack-390-*.png`). 검증용 학생·세션·기록은 모두 지워 남은 검증 데이터 0건입니다.
화면 점검에는 `선오공에게 질문하기` 홈·타이머 버튼, 학생 질문 화면, 질문 올리기 폼, 관리자 질문함(자동 정리 안내 포함), 관리자 상단 탭 이름(`실시간`)과 **탭 다섯 개(실시간·공부기록·숙제관리·질문함·랭킹)에 `학생 관리` 가 없는지**, 첫 탭이 `실시간` 인지, 숙제 타이머의 근두운 줄(학원 타이머에는 없음), 학생 홈의 `7색 드래곤` 대신 **`일반용`·`무지개용`·교환권** 표기가 모두 들어 있습니다. `'무지개 볼'` 표현은 홈·관리자 화면에서 모두 사라졌는지도 테스트로 확인합니다.

**「오늘의 한줄」(2026-11-22)** — 배포한 `https://sunogong.vercel.app`(새 번들 `index-Crg0DN7A.js`) 를 360×780 으로 열고 `node tools/check-login-quotes.mjs` 로 확인했습니다(17건 통과). 카드 라벨은 `오늘의 한줄` 이고 오른쪽의 `눌러서 바꾸기` 문구는 사라졌으며, 카드는 `<div>` 라 **20번 탭해도 명언이 그대로**였습니다(바뀐 횟수 0). 새로 열 때마다 무작위로 한 개가 나와 **12번 새로 열었을 때 11종**이 나왔고, 문구와 출처(`— 이름 (작품)`)가 함께 보입니다. 키패드 `1`·`0`·확인·카드·관리자 버튼이 모두 화면 안에 들어와 잘리지 않았고(문서 높이 780 = 화면 높이), 더 작은 **360×640** 브라우저 화면에서도 키패드·확인·카드는 잘리지 않았습니다(설치 안내 배너와 푸터만 아래로 조금 넘칩니다). 스크린샷 `downloads/sunogong-login-quotes-360.png`.

**숙제 공부 사진 인증 · 시간/문항수 승인 (2026-11-23)** — 단위 테스트 **43건**을 더해 **445건** 전부 통과했고, 스모크는 **28개 화면·140건**(숙제 제출 창, 지난 숙제 제출 창, 사진 고르기, 사진 좌우 넘기기, 관리자 숙제관리, 승인 대기 결과 화면, 관리자 탭 6개 이름)까지 렌더됩니다. `migrate-2026-11-23-homework-photo-approval.sql` 과 `schema.sql` 은 PostgreSQL 파서 검사와 **운영 DB(`qdzlenhmhszdsnygslhp`) 실행**을 모두 통과했고, `schema.sql` 전체를 다시 실행해도 결과가 같습니다.
실서비스 E2E(`node tools/e2e-homework-approval.mjs`, 43건)로 확인한 것: 문제가 있는데 사진이 없으면 `photo_required`, 사진 6장은 `too_many_photos`, 사진 1장과 함께 낸 40분·30문제가 **기록에 바로 들어가지 않고** 승인 대기로 남음, 시간만 승인 → `homework_minutes 40 · homework_problems 0`, 문항수만 승인 → `homework_minutes 40 · homework_problems 7`, 모두 반려 → 변화 없음, 같은 제출 두 번 처리 거절, 60분 자동 종료 → `submitted_problems NULL` 로 대기 → 다음 접속 때 12문제·사진 채우기 → 승인 시 9분·12문제만 더해짐, 5시간 초과 자동 종료 경로(300분으로 잘려 승인 대기), 학원 공부는 `academy_minutes` 로 즉시 반영되고 제출 줄이 생기지 않음, **드래곤볼은 어떤 경우에도 지급되지 않음**(`dragonball_count` 0·`dragonball_grants` 0줄), 사진 서명 URL로 열람. 검증용 학생·세션·기록·사진은 모두 지워 **남은 검증 데이터 0건**입니다.
배포한 `https://sunogong.vercel.app`(새 번들 `index-Bv6NOIRq.js`)를 360×780 으로 열어 `node tools/check-homework-ui.mjs` 로 39건을 확인했습니다 — 학생: 숙제 타이머 → 종료 → `숙제 공부 제출` 창(확정 안내 문구·`공부한 페이지 사진 0/5`·`제출`) → 사진 1장 담기·미리 보기 → 30문제 입력 → 제출 → `제출했어요 — 선생님 확인을 기다려요`, 홈 `숙제 제출` 카드 `승인 대기`; 관리자: 상단 탭 `숙제관리` **배지 1**, 목록 `검증화면 · 11/23 · 25분 · 30문제 · 사진 1장`, 상세(학생·날짜·`시작 07:59 · 끝 08:24`·25분·30문제·사진 크게 보기 `1 / 1`·`모두 승인`/`모두 반려`·반려 사유 칩) → `확인(저장)` → `승인했어요`, 기록 `25분·30문제` 반영, 드래곤볼은 그대로 0, 홈은 `승인` 표시. 화면이 잘리지 않았고, 검증용 학생·기록·사진은 지워 남은 데이터 0건입니다.
스크린샷: `downloads/sunogong-homework-submit-360.png`(학생 제출 창), `downloads/sunogong-homework-student-status-360.png`(승인 대기), `downloads/sunogong-homework-admin-list-360.png`(숙제관리 탭·배지), `downloads/sunogong-homework-admin-detail-360.png`(상세 확인), `downloads/sunogong-homework-admin-approved-360.png`(승인 뒤), `downloads/sunogong-homework-student-approved-360.png`(홈 승인 표시).

**숙제 사진 — 📷 바로 찍기 분리 · 다시 열리지 않던 문제 (2026-11-23)** — 원장님이 실기기(안드로이드)에서 제보한 두 가지를 고쳤습니다.
1. **바로 찍기**: 사진 고르기가 `📷 바로 찍기`(`<input type="file" accept="image/*" capture="environment">`, `multiple` 없음 — 폰 기본 카메라가 바로 열림)와 `🖼️ 앨범에서 고르기`(`<input type="file" accept="image/*" multiple>`) 두 버튼으로 나뉘었습니다. 두 버튼을 합쳐 5장까지이고, 5장을 다 담으면 두 버튼이 잠기며 `5장을 다 담았어요. 바꾸려면 사진 위 ✕를 눌러 빼주세요.` 로 안내가 바뀝니다.
2. **뒤로가기·앱 전환 뒤 사진 선택기가 다시 안 열리던 문제**: 원인은 ① `display:none` 인 input 을 `ref.click()` 로 여는 방식(안드로이드 크롬·PWA에서는 카메라·앨범을 다녀오거나 뒤로가기로 돌아온 뒤 '사용자 동작'이 없는 클릭으로 보여 선택기가 다시 열리지 않음), ② 고르지 않고 닫으면 input 값이 그대로 남아 같은 사진을 다시 골라도 `change` 가 오지 않던 것, ③ 사진 버튼이 타이머의 `busy`(일시정지·종료 요청)에 함께 잠겨, 앱을 벗어나 있는 사이 요청이 멎으면 버튼이 계속 잠겨 있던 것이었습니다.
   고친 방식: `src/components/PhotoInputButton.tsx` — 누를 수 있는 투명 input(`opacity-0`, `display:block`)을 버튼 위에 그대로 겹쳐 손가락이 input 에 바로 닿게 했고(진짜 사용자 동작), 누를 때마다 `value` 를 비우며(`FileList` 는 먼저 배열로 옮긴 뒤 비움), 화면으로 돌아올 때(`focus`·`pageshow`·`visibilitychange`)도 값을 비우고 뒤로가기로 되살아난 화면(bfcache)이면 input 을 새로 만듭니다. 사진 버튼은 이제 사진을 올리는 동안(`uploading`)에만 잠깁니다. 같은 방식을 `선오공에게 질문하기` 사진 버튼(`📷 사진 찍기`·`🖼️ 앨범에서`·`다시 고르기`)에도 적용했습니다.
검증: 단위 **455건**(사진 고르기 10건 — 버튼 이름·남은 자리·5장 합치기·사진 아닌 파일 제외), 스모크 **144건**(두 버튼 이름, 카메라 `capture="environment"`·`multiple` 없음, 앨범 `multiple`, input 이 `opacity-0` 오버레이인지) 전부 통과, `npm run build` 통과. 배포한 `https://sunogong.vercel.app`(새 번들 `index-BPkdzr1H.js`)를 360×780 으로 열어 `node tools/check-homework-ui.mjs` **55건** 통과 — 두 버튼이 32~327px 안에 나란히(카메라 44px·앨범 42px 높이) 잘리지 않고, 앨범 버튼을 **세 번 다시 눌러도 3/3 열리고** 바로 찍기도 2/2 열리며, 5장을 담으면 5/5·두 버튼 잠김·안내 문구가 바뀌고 하나를 빼면 다시 열립니다. 질문 창의 두 버튼도 실제로 파일 선택기가 열립니다. 검증용 학생·기록·사진은 지워 남은 데이터 0건입니다.
스크린샷: `downloads/sunogong-homework-picker-empty-360.png`(0/5 두 버튼), `downloads/sunogong-homework-picker-full-360.png`(5/5 잠김), `downloads/sunogong-homework-picker-360.png`(1/5 미리 보기).

**숙제 사진 — 카메라 전환으로 탭이 튕겨도 이어서 제출 (2026-11-23)** — 원장님이 실기기(안드로이드)에서 제보한 `사진찍기로 2장 정도 올리니까 튕겨나가고, 다시 접속하니 사진 못 올리고 종료됨` 을 원인부터 고쳤습니다.

1. **왜 튕겼나**: 안드로이드 크롬에서 `<input capture="environment">` 로 폰 카메라 앱을 열면 OS 가 배경 탭을 메모리에서 회수해 **페이지를 강제 새로고침**합니다. 그 위에 사진을 줄일 때마다 `createImageBitmap(file)` 이 **12~50MP 원본을 통째로 디코딩**(수백 MB)했고, 미리 보기 `<img>` 도 **원본 파일 주소**를 써서 화면을 그릴 때마다 원본을 다시 열었습니다. 사진 2장째에서 그 두 가지가 겹쳐 탭이 죽었습니다.
2. **왜 다시 접속하면 사진을 못 올렸나**: 사진·문제 수가 **React 상태에만** 있었고, 종료 창을 열 때 타이머는 이미 일시정지된 상태라 새로고침 뒤에는 **일시정지된 타이머 화면 + 빈 제출 창**으로 돌아왔습니다. 남은 길은 사진 없이 0문제로 내는 것뿐이었고, 그러면 `1분 미만 · 0문제` 는 `nothing` 으로 기록에 남지 않아 `종료됨` 처럼 보였습니다.
3. **1분 미만 확인 결과**: 세션 줄은 **버려지지 않습니다**(`study_sessions` 는 `finished` 로 남음). 다만 `close_homework_session` 규칙상 **0분 + 0문제**면 승인할 것이 없어 `nothing` 으로 끝나고 제출 줄도 사진도 남지 않습니다. 문제 수를 1개라도 적으면 **0분이어도 제출 줄(사진 포함)이 만들어집니다**. 화면에도 `1분이 안 돼서 공부 시간은 0분이에요 · (1분도 안 됐고 문제 수도 0이면 기록에 남지 않아요)` 라고 미리 알려 주고, 결과 화면에는 `기록에는 남기지 않았어요` 가 뜹니다.

고친 방식
- **사진을 고르는 즉시 1장씩** 줄여서(큰 파일은 `createImageBitmap(file, { resizeWidth: 1200, resizeQuality: 'medium' })` 로 **디코딩 단계에서 축소**, 작은 파일·세로로 긴 사진은 따로 처리) 바로 Storage 에 올리고, 그 경로와 입력 중인 문제 수를 **DB 초안**(`homework_submissions.draft_active`)에 저장합니다. 업로드·압축은 **한 장씩 차례로**(동시에 두 장을 열지 않음) 하고, 캔버스(`width=0`)·비트맵(`close()`)·미리 보기 주소(`revokeObjectURL`)는 쓰자마자 풉니다. 미리 보기도 **줄인 사진**으로 그립니다.
- 종료 창을 열면 초안에 `draft_open=true` 를 적어 두고, **탭이 튕겨 다시 접속하면** 그 초안을 읽어 `숙제 공부 제출` 창을 **사진·문제 수 그대로 다시 열어 줍니다**(서명 URL 로 미리 보기). 이어서 찍거나 바로 제출하면 됩니다.
- 초안 줄이 있어도 **세션이 제대로 마무리**되도록 `close_homework_session` 을 고쳤습니다(예전에는 제출 줄이 있으면 세션을 마무리하지 않고 `이미 제출` 로 돌아가 시간이 사라질 수 있었습니다). 같은 세션을 두 번 제출해도 한 줄이고, 60분 자동 종료는 초안의 사진·문제 수를 살립니다.
- 초안 줄은 **관리자 숙제관리·승인 배지·학생 제출 목록에 보이지 않고**, 사진을 ✕로 빼면 그 파일도 Storage 에서 지웁니다. 세션이 지워지면(자정 넘김 등) 그 세션의 초안도 트리거로 정리합니다.

검증
- 단위 **474건**(+19 — 사진 초안 항목·경로·문제 수 변환·다시 열기 판단), 스모크 **152건·31개 화면**(사진 올리는 중/실패 표시, 두 장 미리 보기) 통과, `npm run build` 통과. 새 마이그레이션은 PostgreSQL 파서 검사와 **운영 DB(`qdzlenhmhszdsnygslhp`) 실행**을 통과했습니다.
- 실서비스 E2E `node tools/e2e-homework-draft.mjs` **37건** 통과: 초안 저장(사진 1장·문제 12개) → 목록·배지에 안 보임 → 사진 추가 → 창 닫기 표시 → 제출하면 초안이 제출로(25분·12문제·사진 2장, 중복 없음, 세션 마무리) → 두 번 제출해도 한 줄 → 60분 자동 종료가 초안의 사진·문제 수를 살림 → 초안 지우기(진짜 제출 줄은 안 지움) → 1분 미만·0문제는 `nothing` 이고 초안 정리 → 세션 삭제 시 초안 정리 → 초안 사진은 5장까지. 검증 데이터는 모두 지워 남은 학생·제출·사진 0건입니다.
- 배포한 `https://sunogong.vercel.app`(새 번들 `index-C4y17ERH.js`)에서 원장님이 겪은 순서 그대로 확인했습니다: 숙제 타이머 → `종료` → `마칠래요` → **사진 1장(4000×3000·1.5MB)을 고르자마자 Storage 업로드 + 초안 저장**(186KB로 줄어듦) → **페이지를 새로고침해 다시 들어오자 `숙제 공부 제출` 창이 사진 `1/5` 그대로 다시 열림** → 사진 2장째 추가(초안에 두 장) → `30` 입력 → `제출` → 승인 대기 `25분 · 30문제 · 사진 2장`, 초안 표시 해제 · 기록에는 아직 미반영. 관리자 `숙제관리` 배지 1·목록 `검증재접속 · 11/23 · 25분 · 30문제 · 사진 2`, 상세에서 두 사진이 서명 URL 로 보입니다. 같은 화면에서 사진을 ✕로 빼면 초안·Storage 가 즉시 비고, `취소` 로 닫으면 `draft_open` 만 내려가 다음 접속에 저절로 열리지 않으며, 다시 열면 찍어 둔 사진이 그대로 있습니다. 검증용 학생·세션·제출·사진은 모두 지워 남은 데이터 0건입니다.
- 이어서 **60분 자동 종료 뒤 「지난 숙제 공부 제출」 창**도 확인했습니다: 초안 사진이 있던 숙제 세션을 61분 쉰 것으로 마무리하자 제출 줄에 사진 1장이 남았고, 학생이 코드를 넣고 들어오자 그 창이 **사진 1/5 그대로** 열려 `12` 문제로 제출 → 홈의 숙제 제출 목록이 **새로고침 없이** `1시간 1분 · 12문제` 로 바뀌었습니다(마저 내면 홈 목록을 그 자리에서 다시 읽도록 `refreshKey` 추가).
- 스크린샷: `downloads/sunogong-homework-resume-restored.png`(새로고침 뒤 사진 1/5 가 살아 있는 제출 창), `downloads/sunogong-homework-resume-admin-detail.png`(관리자 숙제관리 상세 — 사진 2장·25분·30문제).
- 참고: 이 환경의 Playwright 번들 브라우저는 시스템 라이브러리(`libnss3`)가 없어 실행되지 않아, 위 화면 확인은 원격 브라우저로 안드로이드 User-Agent 를 맞춰(학생 화면은 PC 접속을 막으므로) 진행했습니다. `tools/check-homework-ui.mjs` 는 라이브러리가 있는 환경에서 그대로 쓸 수 있습니다.

**숙제 승인 — 선생님 칭찬 한마디 (2026-11-23)** — 숙제관리에서 승인할 때 칭찬·응원 한마디를 함께 남기고 학생 홈에 민트 박스로 보여 줍니다.
- **관리자 숙제관리 상세**: 반려 사유 칸 위에 `선생님 칭찬 한마디 (선택 · 학생에게 보여요)` — 칩 다섯 개(`풀이가 꼼꼼해요 · 글씨가 깔끔해요 · 어려운 문제 잘 고민했어요 · 꾸준히 잘하고 있어요 · 스스로 잘 풀었어요`)를 누르면 입력칸에 들어가고 다시 누르면 빠집니다. 직접 쓴 글과 섞을 수 있고 200자까지입니다. 비워 두면 예전처럼 1탭 승인, 모두 반려면 칸이 잠깁니다. 승인 목록 줄과 처리 완료 상세에도 `👏 한마디` 가 보입니다.
- **학생 홈 숙제 제출**: 승인된 건에 한마디가 있으면 연두/민트색 박스 `👏 선생님 한마디: …` (`bg #E9FAF0` · 테두리 `#B9E8CE` · 글자 `#177A4A`). 한마디가 없으면 박스 없이 예전 그대로입니다.
- **DB**: `homework_submissions.teacher_comment`(check ≤ 200자), `review_homework_submission(p_submission_id, p_time_approved, p_problems_approved, p_reject_reason, p_teacher_comment default null)`. 하나라도 승인했을 때만 저장하고 모두 반려면 비웁니다. 200자를 넘기면 `comment_too_long` 으로 거절하며 아무것도 바뀌지 않습니다. 4개 인자로 부르던 예전 화면은 새 인자 기본값으로 그대로 동작합니다.
- **검증**: 단위 **485건**(+11 — 칩 문구·넣기/빼기·직접 글과 섞기·200자 넘김 방지·공백 정리·승인 건에만 보이기), 스모크 **161건·33개 화면**(`PraiseEditor` 2종·`HomeworkSubmissionRow` 2종 추가) 통과, `npm run build` 통과. 마이그레이션은 PostgreSQL 파서 검사와 **운영 DB(`qdzlenhmhszdsnygslhp`) 실행**을 통과했고 `schema.sql` 전체를 다시 실행해도 결과가 같습니다(학생 54·기록 30·제출 5건 그대로).
- `supabase/verify-2026-11-23-homework-teacher-comment.sql` (운영 DB에서 실행) — 승인 저장·앞뒤 공백 정리·201자 `comment_too_long`·모두 반려면 미저장·예전 4개 인자 호환·기록 반영·드래곤볼 그대로, 검증 데이터 0건.
- 실서비스 E2E `node tools/e2e-homework-praise.mjs` **19건** 통과: 승인+칭찬 저장 → 학생이 읽는 목록에 그대로 → 칩 여러 개 문구 → 예전 4개 인자 호출 → 모두 반려 미저장 → 200자 초과 거절 → 공백만 null → 두 번 처리 거절 → 기록(65분·17문제)·드래곤볼 0 그대로 → 사진 서명 주소. 검증용 학생·제출·사진 0건.
- 배포한 `https://sunogong.vercel.app`(새 번들 `index-2G40GALD.js`)를 360×780 으로 열어 `node tools/check-homework-ui.mjs` **69건** 통과 — 상세에 칭찬 칸·칩 5개·안내가 있고, 칩을 누르면 눌린 상태로 입력칸에 들어가며, 저장 뒤 `teacher_comment` 가 `풀이가 꼼꼼해요 다음에도 이렇게 해봐요!` 로 남고, 관리자 승인 목록·처리 완료 상세에도 보입니다. 학생 홈에서는 민트색(`rgb(233, 250, 240)`) `선생님 한마디:` 박스가 승인 건에만 **1개** 보이고, 한마디 없는 승인 건을 하나 더 만들어도 박스는 늘지 않습니다. 360px에서 잘리지 않았고 검증용 데이터는 0건입니다.
- 스크린샷: `downloads/sunogong-homework-praise-360.png`(학생 홈 민트 박스), `downloads/sunogong-homework-praise-editor-360.png`(관리자 칭찬 칩·입력), `downloads/sunogong-homework-praise-approved-detail-360.png`(처리 완료 상세의 한마디), `downloads/sunogong-homework-admin-approved-360.png`(승인 목록의 👏 줄).

**숙제 공부 — 사진 없이도 제출 (2026-11-23)** — 원장님 요청으로 사진 첨부를 필수에서 **선택**으로 바꿨습니다.

1. **화면** — `숙제 공부 제출`(타이머 종료) 창과 `지난 숙제 공부 제출`(자동 종료 뒤 다음 접속) 창 모두, 사진이 0장이어도 `제출` 이 그대로 눌립니다. 다만 사진 0장으로 누르면 바로 내지 않고 확인 창 `사진 없이 제출할까요?` 에 **`사진 없이 공부를 마치면 반려될 수 있습니다. 그래도 제출하시겠습니까?`** 를 띄웁니다 — `취소` 면 제출 창으로 돌아가고(사진을 더 고를 수 있음), `그래도 제출` 이면 사진 0장 그대로 승인 대기로 제출됩니다. 확인 창의 `✕`·바깥 누르기·Escape 도 `취소` 와 같습니다.
2. **판단은 순수 함수** — `src/lib/homeworkBoard.ts` 의 `needsNoPhotoConfirm(photos, confirmed)`(사진 0장이고 아직 확인 전이면 true)와 `homeworkSubmitProblem(problems, photos)`(이제 5장 초과만 막음)로 계산하고, 문구는 `HOMEWORK_NO_PHOTO_CONFIRM` 상수 하나를 두 창이 함께 씁니다. 사진이 필요한데 없다는 빨간/노란 경고(`photoWarn`)는 없앴습니다.
3. **DB** — `supabase/migrate-2026-11-23-homework-photo-optional.sql` 이 `submit_homework`·`submit_pending_homework` 에서 `photo_required` 예외를 없앱니다(5장 초과 `too_many_photos` 는 그대로). 표 제약은 원래 최소 장수를 보지 않아 손대지 않았고, 관리자 숙제관리 상세는 사진 0장일 때 이미 `올린 사진이 없어요. 사진 없이 낸 제출이에요.` 를 보여 줍니다.
4. **검증** — 단위 테스트 **487건** 통과(추가: 사진 0장이어도 막히지 않음 · 확인 문구 그대로 · `needsNoPhotoConfirm` 4가지 · 확인 뒤 제출), 스모크 **35개 화면/162건**(사진 고르기 안내가 `사진 없이도 제출할 수 있어요` 로 바뀌고 `1장 이상 올려주세요` 가 사라졌는지), `npm run build` 통과. 실서비스 360px 확인은 `node tools/check-homework-no-photo.mjs https://sunogong.vercel.app /workspace/downloads` — 배포본에서 **17건 통과**: 사진 0장으로 `제출` → 확인 창(문구·취소·그래도 제출·360px 안에서 잘리지 않음) → `취소` 면 제출 창으로 돌아오고 아직 저장 안 됨(초안 행만) → 다시 `제출` → `그래도 제출` → `사진 0장 · 30문제 · 25분` 승인 대기 저장 → 60분 자동 종료된 `지난 숙제 공부 제출` 창에서도 같은 확인 → `12문제 · 사진 0장` 저장. DB 규칙도 따로 확인했습니다 — 사진 0장 제출 성공, 6장은 여전히 `too_many_photos`, `submit_pending_homework` 도 0장 허용. 검증용 학생·세션·제출·사진은 지워 **남은 검증 데이터 0건**입니다.
   - 스크린샷: `downloads/sunogong-homework-no-photo-confirm-360.png`(사진 0장 확인 창), `downloads/sunogong-homework-no-photo-confirm-pending-360.png`(지난 숙제 확인 창).

**관리자 「수업 종료」 (2026-11-23)** — 진행 중(공부 중·일시정지)인 학생의 공부를 선생님이 실시간 탭에서 직접 마무리한다.

1. **화면** — 실시간 탭의 활성 세션 카드(🏫 학원·🏠 숙제 모두) 배지 줄 오른쪽에 `수업 종료` 버튼. 누르면 확인 창이 열린다.
   - 제목 `수업을 마칠까요?`, 요약 한 줄 `검증수업종료 · 🏫 학원 공부 · 공부 중 25:05`, 큰 글씨 `지금까지 25분`(쉬는 중이면 `잠깐 쉬는 중 — 쉬기 전까지의 시간이에요`), `오늘 푼 문제 수 (선택)` 입력칸(placeholder `0`, 비우면 0문제), 공부 종류에 따른 안내(학원 `지금까지 공부한 시간과 문제 수가 오늘 기록에 바로 들어가요` / 숙제 `선생님 확인(승인)을 거친 뒤 … 사진은 학생이 올려 둔 것이 있으면 그대로 남아요`), 1분 미만 경고, `취소`·`수업 종료` 버튼. 360px 에서 잘리지 않는다.
   - 확정하면 목록에서 바로 사라지고 `검증수업종료 · 🏫 학원 공부 25분 7문제로 수업을 마무리했어요.` / 숙제는 `… 승인 대기로 넘겼어요 — 숙제관리에서 확인해 주세요.` / 이미 끝난 세션이면 `… 이미 끝나 있었어요. 기록은 그대로 두었어요.` 가 보인다.
2. **DB** — `admin_end_study_session(p_session_id, p_problems default null)`
   - 이미 끝난 세션이면 **아무것도 건드리지 않고** 지금 상태만 `already_finished: true` 로 돌려준다(두 번 눌러도 기록이 두 번 쌓이지 않음).
   - 공부 중이면 `now()`, 일시정지 중이면 `paused_at` 까지를 공부 시간으로 본다(`finish_session` 과 같은 계산). 학원은 `finish_session` 에 그대로 넘겨 **5시간 상한·자정 넘김·하루 기록 upsert** 규칙을 공유한다. 자정을 넘긴 세션은 기록 없이 세션만 지운다.
   - 숙제는 `close_homework_session` 으로 **승인 대기 제출**을 만든다(사진은 초안에 있던 것이 그대로). 문제 수를 비우면 0문제. 1분도 안 됐고 문제 수도 0이면 `nothing` 으로 기록·제출을 남기지 않는다.
   - `study_sessions.ended_by_admin` 로 표시를 남기고 응답에도 `ended_by_admin` 이 붙는다. `study_session_state(p_session_id)` 는 학생 기기가 읽는 읽기 전용 확인(끝났으면 `finish_session` 과 같은 모양의 결과).
3. **학생 화면** — `useStudyTimer` 가 **10초마다**(그리고 화면을 다시 켜거나 창에 초점이 돌아올 때) `study_session_state` 를 읽는다.
   - `finished` 면 결과 화면으로 바뀌고 아래에 `선생님이 수업을 마무리해서 타이머를 멈췄어요` 가 보인다. 숙제는 `🙌 선생님이 마무리했어요 — 확인을 기다려요` 로 안내한다.
   - 세션이 사라졌으면(자정 넘김) 오류 대신 대기 화면으로, 아직 진행 중이면 아무 일도 하지 않는다. 학생이 같은 순간에 종료를 눌러도 둘 중 하나만 기록된다.
4. **검증** — 단위 **501건**(+14 — 문제 수 변환 0·9999 상한·글자 섞임·입력칸 4자리, 종류별 안내, 확인 요약, 마무리 안내, 이미 끝남 안내), 스모크 **176건·35개 화면**(`LiveSessionRow`·`EndStudyModal` 추가 — 버튼·접근성 이름·상태·시간·배지·문제 수 입력·취소/종료), `npm run build` 통과. 새 마이그레이션은 PostgreSQL 파서 검사와 **운영 DB(`qdzlenhmhszdsnygslhp`) 실행**을 통과했고 `schema.sql` 전체를 다시 실행해도 결과가 같다.
5. 실서비스 E2E `node tools/e2e-admin-end-study.mjs` **49건** 통과 — 공부 중 25분 세션 → 7문제로 종료 → 세션 `finished`·`ended_by_admin`·기록 `academy_minutes 25 · academy_problems 7`, 두 번 누르면 `already_finished` 로 기록 그대로, 일시정지(40분 시작·10분 전 멈춤) → **30분**으로 정산하고 `ended_at = paused_at`, 숙제 20분 → 승인 대기 제출(20분·0문제·사진 0장)이고 `study_logs` 는 그대로, 숙제 두 번 눌러도 제출 줄 하나, 숙제 30초·0문제 → `nothing`, 자정 넘긴 세션 → `discarded` 로 세션만 정리, 없는 세션 → `session_not_found`/`missing`, 드래곤볼 0개·지급 기록 없음, **실제 운영 중이던 학생 세션은 `ended_by_admin` 0건으로 그대로**. 검증용 학생·세션·기록·제출은 지워 남은 데이터 0건.
6. 배포한 `https://sunogong.vercel.app`(새 번들 `index-Dh9H91m4.js`)를 360×780 으로 열어 `node tools/check-admin-end-study.mjs` **29건** 통과 — 실시간 탭 카드의 `수업 종료` 버튼이 360px 안(x 214~275)에 있고, 확인 창(444px 높이·가로 잘림 없음)의 이름·`지금까지 25분`·문제 수 입력·안내·취소/종료가 모두 보이며, 7문제로 확정하자 목록에서 사라지고 `25분 7문제로 수업을 마무리했어요` 가 뜨고 DB 기록이 `25분·7문제` 로 들어갔다. 숙제 20분은 확인 창에 `🏠 숙제 공부`·승인 안내가 뜨고 확정 뒤 `승인 대기로 넘겼어요`·제출 `pending 20분·0문제`·기록에는 미반영. **학생 기기를 타이머에 그대로 둔 채** 서버에서 종료하자 **9초** 만에 결과 화면으로 바뀌며 `10분`·`3문제`·`선생님이 수업을 마무리해서 타이머를 멈췄어요` 가 보였고 오류 안내는 없었다. 검증용 데이터는 0건, 실제 학생의 `ended_by_admin` 도 0건.
7. 스크린샷: `downloads/sunogong-admin-end-study-360.png`(수업 종료 확인 창), `downloads/sunogong-admin-end-study-list-360.png`(카드의 버튼)

**문제 수 0~999 상한 · 학생이 오늘 학원 공부 문제 수 수정 (2026-11-23)** — 학생이 넣는 문제 수를 0~999 로 제한하고, 오늘 학원 공부 문제 수를 학생이 직접 고칠 수 있게 했습니다.
- **DB** — `supabase/migrate-2026-11-23-problems-limit-student-edit.sql` 을 운영 DB(`qdzlenhmhszdsnygslhp`)에 적용하고 `schema.sql` 에도 같은 정의를 넣었습니다. 적용 전후 실제 데이터는 그대로입니다(students 54 · study_logs 50 · study_sessions 79 · homework_submissions 10 · dragonball_grants 20, 분·문제 합계도 동일).
- **검증 SQL** `supabase/verify-2026-11-23-problems-limit.sql` (운영 DB에서 실행, 검증용 학생은 끝나고 삭제) 통과 — 학원만 바뀌고 숙제·시간 그대로 · 돌려주는 합계(`problems = 학원+숙제`) · 어제 기록 불변 · 0·999 통과 / 1000·-1·null `problems_out_of_range` · 오늘 학원 기록 없으면 `no_academy_today` · 오늘 기록 없으면 `log_not_found` · `finish_session`/`set_session_problems`/`submit_homework` 의 1000 거부와 세션·대기 표시 그대로 · 숙제 초안 5000→999 · 예전 인자 호출 호환.
- **단위** **509건** 통과(신규 8건 — 999까지 쌓기·999를 넘기는 자리 막기·상한 판정·안내 문구·오늘 학원 기록 판단·합계 재계산), **스모크 187건**(화면 39개 렌더 + 확인 9건: 결과 화면 수정 버튼·수정 창 제목/안내/지금 값·기록 없거나 숙제 승인 대기면 버튼 없음·관리자 입력칸 `max="999"`), `npm run build` 통과.
- **실서비스 E2E** `node tools/e2e-problems-limit-edit.mjs` **34건** 통과 — `finish_session` 1000 거부(세션 공부 중 그대로)·5 반영, `submit_homework` 1000 거부·3 승인 대기, 오늘 학원 문제 수만 20/0/999로 수정(숙제 문제 수·공부 시간 그대로), 1000·-1·null 거부 뒤 값 그대로, 어제 기록 불변, 숙제만 한 날 `no_academy_today`, 기록 없는 날 `log_not_found`, 관리자 「수업 종료」 1000→999, `set_session_problems` 1000 거부·7 반영, 예전 인자 호출, 실제 학생 기록·진행 중 세션 불변, 검증 데이터 0건.
- **360×780 화면** `node tools/check-problems-edit-ui.mjs` **25건** 통과 — 타이머 종료 창에서 999 뒤 한 자리 더 누르면 `문제 수는 999개까지 넣을 수 있어요.` 안내와 함께 999 그대로 → 12문제 저장 → 결과 화면 `문제 수 수정` → 20문제(합계도 20) → 홈에서 0문제 → 999 초과 입력 막힘·취소하면 DB 그대로, 가로 넘침 없음(`scrollWidth 360`), 검증 학생 정리. (이 환경의 Playwright 는 `LD_LIBRARY_PATH=/workspace/tmp/pw/sysroot/usr/lib/x86_64-linux-gnu` 로 실행합니다.)
- **회귀 확인** — `node tools/e2e-admin-end-study.mjs` **49건** 통과(이전에 「다른 학생의 선생님 종료 0건」으로 세던 검사를, 실제 운영에서 선생님이 끝낸 세션이 쌓인 뒤에도 맞도록 「새로 늘어난 것 없음」으로 고쳤습니다), `node tools/e2e-homework-draft.mjs` 통과. `e2e-homework-approval`(사진 필수)과 `e2e-pause-autoend`(숙제 자동 종료가 기록 줄을 만든다고 봄)는 2026-11-23 사진 선택·숙제 승인 변경 **전에 쓰인 기대값**이라 지금 동작과 맞지 않아 실패합니다(이번 작업과 무관, 손대지 않았습니다).
- 스크린샷: `downloads/sunogong-student-edit-problems-360.png`(홈에서 오늘 학원 문제 수를 고치는 창), `downloads/sunogong-problems-limit-999-360.png`(999에서 한 자리 더 누를 때 안내), `downloads/sunogong-student-edit-problems-home-360.png`(고친 뒤 홈 — `✏️ 문제 수 수정`·`푼 문제 0개`·안내 문구)., `downloads/sunogong-admin-end-study-done-360.png`(마무리 안내), `downloads/sunogong-admin-end-study-homework-360.png`(숙제 확인 창), `downloads/sunogong-admin-end-study-student-360.png`(학생 결과 화면).

---

## 10. 저장 용량 관리 (질문 사진·영상 · 숙제 사진)

Supabase 무료 플랜은 Storage **1GB** 까지 씁니다. 질문 사진은 올리기 전에 줄여서(장당 100~400KB) 올리고,
답변 영상은 1개 **50MB** 까지로 제한합니다(앱에서 미리 검사해 안내).

**숙제 사진(2026-11-23)** — 숙제 공부 사진은 **긴 변 1200px · JPEG 품질 0.72** 로 줄여 올려 장당 **100~150KB**, 한 번에 **최대 5장**입니다.
버킷(`homework-photos`)도 1개 **5MB**·사진 형식만 받습니다. 사진은 **고르는 즉시 1장씩** 올라가고 초안 줄(`homework_submissions.draft_active`)에 경로가 적히므로, 제출하지 않고 그만둔 초안은 `clear_homework_draft`/세션 삭제 트리거로 DB 줄과 파일을 함께 지웁니다(사진을 ✕로 빼도 그 파일을 바로 지움). 숙제 사진은 최종 확인(승인) 근거라 **자동으로 지우지 않고** 남겨 둡니다 —
용량이 차면 오래된 승인 건의 사진만 지우는 정리 기능을 이어서 붙일 수 있습니다(DB 줄은 그대로 두고 파일만 지운다).

질문함을 열 때 **답변 완료 후 7일이 지난 질문과 사진·영상 파일을 자동으로 지운다** (`QuestionsPanel`, 기본 켜짐 · 끄기 스위치 있음).
- DB 줄(`study_questions`)을 지우는 것과 함께 **Storage 파일도 직접 지워서** 용량이 실제로 비워진다.
- 답변을 달지 않은 질문은 지우지 않는다.
- `지금 정리` 버튼으로 바로 정리할 수도 있고, 화면에 `지금 정리할 질문 N개` 가 표시된다.
- 보관 기간을 바꾸려면 `src/lib/questionBoard.ts` 의 `QUESTION_RETENTION_DAYS` 값을 고친다(기본 7일).

DB에 쌓이는 질문 줄은 글자 몇백 바이트라 용량에 거의 영향이 없고, 큰 것은 사진·영상 파일이다.

---

## 11. 지난 날짜 미종료 세션 자동 정리 (2026-11-23)

원장님 요청(`알아서정리하게설정해줘 24시지나면`)으로, **한국 시간 자정이 지나면 지난 날짜에 시작한 미종료 공부 세션을 서버가 알아서 정리**한다. 피클 크레딧을 쓰지 않고 Supabase 안에서만 처리한다.

**정리 규칙** (기존 자정·일시정지 규칙 그대로, `finish_session` 을 거친다)

| 세션 | 처리 |
|---|---|
| 일시정지된 공부 (`paused_at` 있음) | 멈춘 시각까지를 **그 날 기록으로 정산** — 학원은 `study_logs.academy_*`, 숙제는 **승인 대기 제출** |
| 일시정지 없이 자정을 넘긴 공부 | 기록 없이 **세션만 폐기** (12시 전에 끝내지 않은 공부는 남기지 않는 기존 규칙) |
| 1분 미만 · 0문제 숙제 | 승인 대기 없이 세션만 마무리(`nothing`) |
| 오늘(00:00 이후) 시작한 세션 | **절대 건드리지 않는다** |
| 문제 수 | 세션·초안에 적혀 있으면 그대로, 모르면 0 (관리자 「수업 종료」와 같은 기준) |

**도는 방법 두 가지**

1. **예약 실행** — `pg_cron` 작업 `sunogong-stale-session-cleanup`, `5 15 * * *` (UTC 15:05 = **매일 00:05 KST**, pg_cron 시간대는 GMT). `select public.cleanup_stale_study_sessions()` 를 부른다. 실행 기록은 `cron.job_run_details`.
2. **안전장치** — `maybe_cleanup_stale_study_sessions()` 가 지난 세션이 **있을 때만** 정리한다. `start_session`(학생 공부 시작) · `active_session`(학생 재접속) · `live_study_board`(근두운 판) 맨 앞에서 부르므로, 예약이 한 번 실패해도 앱을 쓰는 순간 정리된다. 확인은 미종료 세션 부분 인덱스(`study_sessions_unfinished_started_idx`) 한 번이라 가볍다.

**앱에서 직접 부를 수는 없다** — `cleanup_stale_study_sessions`·`maybe_cleanup_stale_study_sessions` 는 anon/authenticated 권한을 회수해 서버(예약 작업·앱 진입 함수)만 쓴다.

**직접 확인·수동 실행** (Supabase SQL Editor)

```sql
-- 지난 날 미종료 세션 (0이어야 정상)
select id, student_id, date, kind, status, started_at, paused_at
  from public.study_sessions
 where ended_at is null
   and started_at < public.kst_today()::timestamp at time zone 'Asia/Seoul';

-- 미리보기(아무것도 바꾸지 않음)
select public.cleanup_stale_study_sessions(true);

-- 지금 바로 정리
select public.cleanup_stale_study_sessions();
```

**적용·검증 (2026-11-23, 운영 DB `qdzlenhmhszdsnygslhp`)**
- 운영 DB에 **`pg_cron` 1.6.4 설치 + 예약 작업 등록 완료**(`jobid 1`, `active = true`). 예약이 실제로 도는지 확인하려고 1분짜리 임시 작업(`sunogong-cleanup-selftest`)을 걸어 두고 기다린 결과 `cron.job_run_details` 에 **`succeeded` · `1 row`** 로 남았고, 확인 뒤 임시 작업은 지웠다.
- `supabase/verify-2026-11-23-stale-session-cleanup.sql` (운영 DB에서 실행) — **11건 모두 통과**: 미리보기가 3건을 찾고 아무것도 바꾸지 않음 · 일시정지 학원 25분이 그 날 기록으로 정산 · 일시정지 없이 자정 넘긴 공부는 세션 줄 삭제(기록 0) · 지난 숙제 30분은 승인 대기(30분·0문제) · 오늘 세션은 running 그대로 · 두 번째 정리 0건 · 지난 세션이 없으면 안전장치는 null · 검증 데이터 0건.
- `node tools/e2e-stale-session-cleanup.mjs` (앱과 같은 anon 키로 실서비스) — **12건 모두 통과**: `start_session` 이 지난 세션을 정리하고 오늘 새 세션을 연다 · `live_study_board` 가 자정 넘긴 공부를 폐기한다 · `active_session` 이 지난 숙제를 승인 대기로 넘긴다 · 오늘 세션은 그대로 · anon 은 정리 함수를 직접 부를 수 없다(`permission denied`).
- 처음 발견한 지난 세션 2건(둘 다 숙제·일시정지)은 `admin_end_study_session(id, 0)` 로 마무리했다 — **임소윤 7분 → 승인 대기 제출(0문제)**, **안수빈 0분·0문제 → 기록 없이 세션만 마무리**. 처리 뒤 지난 세션 0건, 오늘 진행 중이던 7건은 그대로였다.

---

## 12. 학원 공부 시작 버튼 제거 — 훈출 연동 (2026-11-26)

새 출결·학원관리 앱 **'훈출'**(`https://hoonmath-app.vercel.app`)이 학생이 **등원하면 선오공 DB(`qdzlenhmhszdsnygslhp`)의 `study_sessions(kind='academy')` 를 시작하고, 하원하면 `admin_end_study_session` 으로 `study_logs` 까지 정산**하도록 연결되면서, 선오공 학생 화면에서 `🏫 학원 공부 시작` 을 뺐다(원장님 요청 2026-11-26).

**바뀐 곳**
- `src/student/StudentHomeScreen.tsx` — 홈 아래 버튼이 `🏠 숙제 공부 시작` 하나가 됐다(높이 56px, 숙제 색 빨강 `#E0453E` — 2026-11-28 「학파 숙빨」).
- `src/student/ResultScreen.tsx` — 학원 공부 결과 화면에서 `공부 더 하기` 를 숨기고 `홈으로` 만 남긴다(훈출이 끝낸 학원 세션을 학생이 선오공에서 다시 시작하지 않도록). 숙제 공부 결과 화면의 `공부 더 하기` 는 예전과 같다.
- `src/student/TimerScreen.tsx` — 진행 중인 세션이 없을 때 뜨는 빈 화면의 `공부 시작` 버튼이 (기본값 `academy` 로) 몰래 학원 세션을 여는 길이라 `🏠 숙제 공부 시작` 으로 바꿨다.
- 학원 공부 타이머·문제 수(0~999) 수정·지난번 푼 문제 수·근두운·통계는 그대로다. 훈출이 시작한 학원 세션은 선오공을 열면 예전처럼 타이머로 이어 보여 준다.

**그대로 둔 것** — 숙제 공부 시작, 드래곤볼·근두운·성구·교환권, 숙제 제출·`숙제관리`, 질문함, 랭킹, 학원/숙제 분리 통계, 마이그레이션, DB 함수(`start_session`·`finish_session`·`admin_end_study_session`·`study_sessions`·`study_logs` 등). 훈출이 부르는 함수도 손대지 않았다.

**검증** — 단위 **509건** 통과, 스모크 **191건** 통과(새 확인 4건: 홈에 `학원 공부 시작` 없음 · `숙제 공부 시작` 있음, 학원 결과 화면에 `공부 더 하기` 없음 · 숙제 결과 화면에는 있음), `npm run build` 통과.

**실서비스 확인** (배포본 `https://sunogong.vercel.app`, 새 번들 `index-BPIb71nf.js`, 360×780)
- `node tools/check-academy-start-removed.mjs https://sunogong.vercel.app` — **12건 통과**: 홈에 `학원 공부 시작` 없음 · `🏠 숙제 공부 시작` 있음(빨강, 높이 56px, 360px 안) · 누르면 숙제 타이머 · 훈출이 시작한 것처럼 만든 학원 세션은 선오공 학원 타이머로 그대로 이어짐 · 종료 뒤 결과 화면에 `공부 더 하기` 없이 `홈으로` 만 · DB에 학원 25분·5문제 기록. 검증용 학생·세션·기록은 지워 0건.
- `node tools/check-problems-edit-ui.mjs` — **27건 통과**(기존 25건 + `홈: 학원 공부 시작 버튼 없음` · `숙제 공부 시작 → 숙제 타이머`), 가로 넘침 없음(`scrollWidth 360`).
- 스크린샷: `downloads/sunogong-home-homework-start-only-360.png`(홈 아래 `🏠 숙제 공부 시작` 하나), `downloads/sunogong-academy-result-no-again-360.png`(학원 결과 화면 — `홈으로` 만).
- 컴퓨터 브라우저로 열면 예전처럼 `스마트폰 또는 태블릿에서만 이용할 수 있어요` 안내가 뜨므로, 학생 화면 확인은 휴대폰 화면(360×780)으로 했다.

---

## 13. 학원 세션 「0분 자동 종료」 원천 차단 가드 (2026-11-27)

**증상** — 2026-11-27 15:41 신유안 학생이 `훈출` 키오스크로 등원(W-4)해 학원 공부 세션(`6dc31aa4…`)이 시작되자마자 같은 시각에 `status='finished'`, `minutes=0`, `auto_pause_count=1` 로 끝났다는 보고(훈수학 비서).

**원인 (운영 DB에서 재현 확인)** — 서비스워커 캐시가 아니라 `pause_session` + `finish_session` 조합이었습니다.

1. `훈출`은 등원할 때 `study_sessions(kind='academy', status='running', attendance_id=…)` 를 INSERT 하는데, `last_heartbeat_at` 은 INSERT 시각(= `started_at`) 그대로이고 **훈출은 하트비트를 보내지 않는다**(하트비트는 선오공 앱만 10초마다).
2. 30초만 지나면 선오공 앱은 그 세션을 "하트비트 끊김"으로 봅니다(`isHeartbeatStale`). 2026-11-26까지의 `useStudyTimer` 는 앱을 열 때 `settleLoaded` 에서 **학원 세션도** `pause_session(p_auto=true)` 로 멈췄습니다.
3. `pause_session` 은 끊김이 30초를 넘으면 `paused_at = last_heartbeat_at` 으로 저장합니다 → **멈춘 시각 = 시작 시각**(이때 `auto_pause_count` +1).
4. 그 뒤 학생이 종료를 누르거나(구버전 `pagehide` 의 `pauseSessionBeacon` 도 같은 경로) 60분 일시정지 자동 종료가 돌면, `finish_session` 은 `ended_at = paused_at` 을 쓰므로 **`started_at == ended_at`(같은 시각) · `minutes 0` · `problems 0`** 인 0분 기록이 남습니다.

같은 모양의 실데이터: `6cdb7a40…`(04:58:19 시작, 시작=종료, 0분, auto_pause 1), `eaf72fa1…`(06:36:37→06:37:29, 0분, auto_pause 1). 재현 테스트(트랜잭션 안에서 `pause_session(auto)`→`finish_session(0)` 후 롤백)도 같은 결과였다.

**가드 4가지** (`supabase/migrate-2026-11-27-academy-zero-end-guard.sql`)

| 가드 | 내용 |
|---|---|
| `pause_session` | 학원(`kind='academy'`)은 **자동 일시정지하지 않는다**(숙제만). 수동 일시정지도 `paused_at ≥ started_at + 1초` 로 보정 → 0초 일시정지가 생기지 않는다. |
| `finish_session(…, p_force default false)` | 학원 세션이 **실제 공부 60초 미만**이면 `academy_too_short`, **훈출이 연 세션(`attendance_id`)인데 아직 하원 전**이면 `academy_managed_by_kiosk` 로 거부. `p_force=true` 는 관리자 「수업 종료」 전용. |
| `auto_end_paused_session` | 실제 공부가 60초 미만이면 자동 종료하지 않고 `too_short` 로 돌려준다(세션은 그대로). |
| `study_sessions` UPDATE 트리거 | 학생 폰(anon/authenticated)이 표를 **직접** 고쳐 훈출 세션을 끝내지 못하게 한다(하트비트 컬럼만 허용, 60초 미만 `finished` 금지). 앱 RPC(security definer)는 통과. |

**프론트엔드**
- `src/student/useStudyTimer.ts` — 앱을 열 때 학원 세션은 더 이상 일시정지하지 않고 마지막 신호만 지금으로 맞춘다(숙제만 기존처럼 일시정지). 자동 종료 응답이 `too_short` 면 다시 시도하지 않는다.
- `src/student/TimerScreen.tsx` — 훈출이 연 학원 세션(`attendance_id`)은 종료 창을 열지 않고 `학원 공부는 훈출에서 하원하면 자동으로 마무리돼요` 안내를 띄운다.
- `src/lib/api.ts` — `academy_too_short` · `academy_managed_by_kiosk` · `session_managed_by_kiosk` 를 학생이 읽을 수 있는 문장으로 바꾼다.
- `src/lib/appUpdate.ts` + `src/main.tsx` — 화면이 다시 보일 때(10분에 한 번) 서버 `index.html` 이 가리키는 번들 이름을 확인해 다르면 새로고침 → 예전 탭이 옛 규칙으로 계속 도는 문제를 줄인다. `vercel.json` 에 `index.html`·`sw.js` `Cache-Control: no-cache, no-store` 를 넣었다. (`public/sw.js` 는 푸시 전용이라 fetch 를 가로채지 않는 것을 다시 확인)

**훈출 쪽 영향** — `attendance_apply`(등원/하원/전체퇴실)·`settle_academy_session`·`admin_end_study_session`·`start_session`·`pause_session`(훈출 서버는 service_role)은 그대로 동작한다. 달라진 것은 **학생 앱이 훈출 세션을 끝내려 할 때 거부**되는 것뿐이다. 훈출이 `finish_session` 을 직접 부르는 곳이 있다면 3번째 인자 없이(=가드 켜진 상태) 호출되므로 `admin_end_study_session` 으로 바꾸는 것이 안전하다.

**검증** — `supabase/verify-2026-11-27-academy-guard.sql` 13건 전부 통과(학원 자동 일시정지 무시 · 0분 종료/0분 자동 종료 거부 · 3분 종료 정상 · 훈출 세션 하원 전 거부·하원 뒤 정상 · 관리자 강제 종료 · 숙제 자동 일시정지·자동 종료 유지 · anon 직접 수정 차단 · anon 하트비트 허용 · 5시간 상한 종료 · 지난 날 세션 정리 종료), PostgREST(anon 키) 실호출로도 같은 결과.

가드는 **오늘(KST) 세션**에만 적용하고 5시간 상한(18,000초)으로 마무리되는 경우는 통과시킵니다 — 그래서 `reconcile_session`·`resume_session`·`cleanup_stale_study_sessions` 같은 기존 자동 마무리가 막히지 않습니다.

`npm run build` 통과(새 번들 `index-CX9Iv1bG.js`), 단위 **512건** · 스모크 **191건** 통과.

**실서비스 확인** (`https://sunogong.vercel.app`, 360×780, `node tools/check-academy-guard.mjs`)
- 하트비트가 5분 끊긴 학원 세션: 앱을 열어도 `status=running`, `paused_at=null`, `auto_pause_count=0` (예전에는 여기서 paused 가 됐다) — 스크린샷 `downloads/sunogong-academy-guard-running-360.png`
- 6분 공부한 학원 세션 종료: 그대로 `finished`·6분·3문제로 기록(정상 흐름 유지)
- 방금 시작한 학원 세션 종료: DB 가 거부하고 세션은 `running` 유지, 화면에 `방금 시작한 학원 공부예요. 1분이 지난 뒤에 마무리해 주세요.` 표시 — `downloads/sunogong-academy-guard-too-short-360.png`
- anon 키로 `study_sessions` 를 직접 UPDATE 해 끝내려는 요청: `academy_too_short`/`session_managed_by_kiosk` 로 거부
- 훈출이 연 세션(`attendance_id`): 타이머 아래 `하원하면 자동으로 마무리돼요`, 종료를 눌러도 확인 창 대신 `학원 공부는 훈출에서 하원하면 자동으로 마무리돼요` 안내 — `downloads/sunogong-academy-kiosk-hint-360.png`
- 검증용 학생·세션·기록은 모두 지워 0건

**피해 복구** — 신유안 학생 세션(`6dc31aa4…`)은 훈수학 측이 `running` 으로 되돌려 둔 상태였고, 0분 종료 때 남은 `minutes=0·problems=0` 만 `NULL` 로 되돌려 하원 때 문제 수를 묻게 했다(공부 시간은 하원할 때 정산).

---

## 14. 「지난번 푼 문제 수」 저장이 막히던 문제 수정 + 문구 「훈출」 (2026-11-27)

**증상** — 2026-11-27 저녁 원장님이 지빈이(이지빈, 코드 3733) 계정으로 로그인하니 「지난번 푼 문제 수」 창(`11월 27일 (금) · 🏫 학원 공부 · 1분 공부`)이 떴고, `0` 을 누르고 `저장` 을 눌러도 창이 닫히지 않았다. 빨간 줄에는 아직 `학원 공부는 출훈(등·하원)에서 하원하면 자동으로 마무리돼요.` 가 떠 있었다.

**원인** — 13번 가드의 `study_session_guard()` 가 "학생 폰이 표를 직접 고쳤는지" 를 `current_setting('role')` 로 판단한 것이 틀렸다. PostgREST 는 앱(anon 키)이 부르는 **RPC 도 `SET LOCAL ROLE anon`** 으로 실행하므로, security definer 함수가 표를 고칠 때도 `role='anon'` 이 보여 정상 경로까지 `session_managed_by_kiosk` 로 막혔다. 그래서 모달의 `저장`(`set_session_problems`)이 거부되고 창이 그대로 남았다.

- 실DB 확인: 지빈이 11/27 세션 `f84fb01e-18fe-44f9-b6a3-afd1c74857e8`(15:31~15:32, 1분, `problems=null`, `problems_pending=true`, `attendance_id=ccd9f213…`)가 그 창의 대상이었다.
- 재현: `attendance_id` 가 있는 세션에 `set_session_problems(0)` → `session_managed_by_kiosk`, `attendance_id` 가 없는 세션은 같은 호출이 정상 통과.
- 같은 원인으로 **앱 RPC 가 훈출 세션에 쓰는 다른 길도 함께 막혀 있었다** — 수동 일시정지·재개(`pause_session`·`resume_session`), 관리자 「수업 종료」(`admin_end_study_session`).

**수정** — `supabase/migrate-2026-11-27-pending-problems-save-fix.sql`

- `study_session_guard()` 를 **security invoker** 로 바꾸고 `current_user` 로 판단한다.
  - 학생 폰이 표를 직접 고칠 때 → `current_user = anon/authenticated` → 가드 적용(그대로)
  - 앱 RPC(security definer) 안에서 → `current_user = postgres`(함수 주인) → 통과
  - 훈출 서버(service_role) → 통과
- 가드 내용(훈출 세션이면 하트비트만 · 60초 미만 종료 금지)과 `finish_session` 의 `academy_managed_by_kiosk` 거부는 그대로다.
- 문구 통일: UI·오류 문구·주석의 `출훈` 을 모두 **`훈출`** 로 바꿨다(`src/lib/api.ts`, `src/student/TimerScreen.tsx` 등 28곳 + README).

**검증**
- `supabase/verify-2026-11-27-pending-problems.sql` — 운영 DB에서 **9건 전부 통과**: 트리거가 invoker 인지 · 훈출 세션 0문제 저장(앱 경로) · 5문제 저장과 기록 합산 · anon 직접 수정 차단 · anon 0분 종료 차단 · anon 하트비트 허용 · 앱 RPC 일시정지·재개 · 하원 전 종료 거부(함수 가드) · 관리자 수업 종료.
- PostgREST(anon 키) 실호출: 대기 목록 1건 → `set_session_problems(0)` 성공 → 세션 `problems=0·problems_pending=false` → 대기 목록 0건, 표 직접 UPDATE 는 여전히 `session_managed_by_kiosk` 로 거부. 검증용 학생·세션·기록은 모두 지웠다.
- 단위 **512건** · 스모크 **189건** 통과(추가 4건: `훈출(등·하원)` 안내 2건·옛 표기 없음·문제 수 안내), `node tools/check-wording.mjs` 로 `src`·빌드 번들에 `출훈` 이 없고 `훈출` 안내가 있는지 확인, `npm run build` 통과.

**실서비스 확인** (`https://sunogong.vercel.app`, 새 번들 `index-CL8ziixN.js`, 360×780, `node tools/check-pending-problems.mjs <url> <코드> <학생id> <출결id>`)
- 훈출이 연 1분 학원 세션(문제 수 대기)으로 로그인 → 「지난번 푼 문제 수」 창(`11월 27일 (금) · 🏫 학원 공부 · 1분 공부`)이 뜨고, 빨간 오류 줄 없이 `0` → `저장` → **창이 닫히고 홈으로 넘어간다**(DB `problems=0`, `problems_pending=false`, 대기 목록 0건) — `downloads/sunogong-pending-problems-modal-360.png`, `downloads/sunogong-pending-problems-saved-360.png`
- 같은 훈출 세션에서 `종료`를 누르면 `학원 공부는 훈출에서 하원하면 자동으로 마무리돼요` 가 보이고 세션은 `running` 그대로 — `downloads/sunogong-pending-problems-hint-360.png`
- 지빈이(코드 3733) 계정: 같은 창이 뜨고 옛 표기 `출훈` 은 화면에 없음. 기록을 건드리지 않도록 `건너뛰기` 로 닫아 대기 1건 그대로 — `downloads/sunogong-pending-problems-jibin-360.png`
- 검증용 학생·세션·기록·출결은 모두 지워 0건(원생 55명 그대로).

---

## 15. 학원 등원 중 「숙제 공부」 시작 차단 + 11/27 기록 3건 정리 (2026-11-28)

**증상** — 훈출이 학원 세션을 열어 둔 동안(재실 중) 학생이 선오공 홈에서 「🏠 숙제 공부 시작」을 누르면 숙제 세션이 아니라 **학원 타이머**가 켜지고 그 시간이 학원 공부로 합산됐다. 2026-11-27 학원 세션 15건에 시작 이후 하트비트가 찍혀 있었다(앱이 그 세션 타이머를 띄우고 있었다는 뜻).

**원인** — 운영 DB 의 `start_session(student, kind)` 가 그 학생의 **미종료 세션을 종류와 상관없이 그대로 돌려줬고**, 앱은 로그인만 해도 미종료 세션이 있으면 타이머로 직행한다. 홈은 등원 전에 열어 둔 화면 그대로 남아 있어 「숙제 공부」가 눌렸다.

**고침**

| 위치 | 내용 |
|---|---|
| `start_session` (DB RPC) | `p_kind='homework'` 인데 그 학생에게 활성(`running`/`paused`) `kind='academy'` 세션이 있으면 기존 세션을 돌려주지 않고 **`academy_session_active`** 로 거부. `p_kind='academy'`·진행 중 세션 조회는 예전 그대로. |
| `settle_academy_session` (훈출 하원 정산) | `problems_pending = (s.problems is null and v_mins > 0)` — 0분 세션이 문제 수 대기를 남기지 않는다(`auto_end_paused_session`·`finish_session` 과 같은 규칙). |
| 학생 홈 | `academyActive` prop — 등원 중이면 「숙제 공부 시작」 버튼을 **disabled** 로 잠그고 `🏫 학원 등원 중이에요 / 학원 등원 중에는 숙제 공부를 시작할 수 없어요. 하원한 뒤에 시작해 주세요.` 안내를 버튼 위에 띄운다. |
| `StudentApp` | 홈에 머무는 동안 **30초마다·화면이 다시 보일 때** 진행 중 세션을 다시 읽어, 홈을 열어 둔 사이 훈출이 등원시켜도 바로 잠근다. `start_session` 이 `academy_session_active` 를 돌려주면 안내와 함께 버튼도 잠근다. |
| `src/lib/api.ts` | `ApiFail.code` 로 DB 오류 코드를 전달한다. `academy_session_active` 는 **예전 인자(`p_kind` 없이)로 재시도하지 않는다** — 재시도하면 그 거부를 지나쳐 학원 세션을 돌려받기 때문. 문구는 `학원 등원 중에는 숙제 공부를 시작할 수 없어요.` |

**훈출 쪽 영향 없음** — 등·하원은 `attendance_apply` 를 쓴다(등원: 학원 세션 생성·돌고 있는 숙제 세션은 승인 대기 제출로 정산 / 하원: `settle_academy_session`). `start_session` 의 학원 경로와 `settle_academy_session` 의 1분 이상 경로는 그대로이고, 실서비스 확인에서 훈출 등원→하원 흐름으로 8분이 정상 정산됐다.

**검증**
- `supabase/verify-2026-11-28-academy-homework-block.sql` — 운영 DB에서 **11건 전부 통과**: 등원 중 숙제 시작 거부(함수·anon 경로) · 거부 뒤 세션 1건 그대로 · 일시정지 상태에서도 거부 · `p_kind='academy'` 는 같은 세션 반환 · 하원 뒤 숙제 시작 · 숙제 두 번 시작은 같은 세션 · 숙제 진행 중 학원 시작은 그대로 · 0분 정산은 대기 없음 · 5분 정산은 대기 1건 · 0분 유령 대기 전체 0건.
- 단위 **524건**(+12 — `isAcademySessionActive` 6건·`academy_session_active` 문구 2건 등), 스모크 **194건·36개 화면**(`StudentHomeScreen(학원 등원 중)` 추가 — 안내 문구·disabled·라벨·숙제 안내 숨김), `npm run build` 통과(새 번들 `index-BFOTv-95.js`).
- 실서비스 확인 (`https://sunogong.vercel.app`, 360×780, `SB_SERVICE_KEY=… node tools/check-academy-homework-block.mjs <url>`) — **21건 전부 통과**
  - 등원 전: 「숙제 공부 시작」이 눌린다 — `downloads/sunogong-home-homework-enabled-360.png`
  - 홈을 열어 둔 채 훈출 등원(`attendance_apply check_in`, 8분 전) → 안내 문구가 뜨고 버튼이 잠긴다 — `downloads/sunogong-home-academy-blocked-360.png`
  - 잠긴 버튼을 눌러도 타이머로 가지 않고, 같은 anon 키의 `start_session('homework')` 도 `academy_session_active` 로 거부(진행 중 세션은 학원 1건 그대로)
  - 홈이 아직 잠기기 전(등원 직후 30초 안)에 누르면 빨간 안내 `학원 등원 중에는 숙제 공부를 시작할 수 없어요.` 가 뜨고 숙제 세션은 만들어지지 않는다 — `downloads/sunogong-home-academy-blocked-toast-360.png`
  - 훈출 하원(`check_out`) → 학원 세션이 8분으로 정산(`problems_pending=true`), 홈의 안내가 사라지고 버튼이 다시 눌린다 — `downloads/sunogong-home-homework-unlocked-360.png`
  - 하원 뒤 「숙제 공부 시작」 → 숙제 타이머, DB 에 숙제 세션 새로 열림·그날 기록 학원 8분 — `downloads/sunogong-homework-timer-after-checkout-360.png`
  - 검증용 학생·출결·세션·기록·포인트·감사 로그는 모두 지워 0건(원생 55명 그대로).

**11/27 기록 정리** (`supabase/fix-2026-11-28-1127-data.sql`, 운영 DB 적용 완료 · audit_log 190~192)

| 대상 | 정리 전 | 정리 후 |
|---|---|---|
| 김도혁 11/27 학원 | 등원 15:36:37~하원 17:48:24 인데 세션 `eaf72fa1…` 이 0분 종료, 그날 기록 0분 | 세션 `minutes=131`·`ended_at=하원시각`·`problems_pending=true`, 기록 131분. 다음 접속 때 「지난번 푼 문제 수」로 131분 건을 묻는다 (정이든 91분 복구와 같은 방식, `restore_study_minutes`) |
| 정시훈 11/27 | 220분 세션 `a08c9270…` + 키오스크 토큰 버그로 겹친 1분 세션 `777712fc…`, 기록 221분·대기 2건 | 1분 세션 삭제·기록 220분·대기 1건(`remove_duplicate_session`). 훈출 출결 줄(`0691df92…`, C-5 15:29~15:30)은 훈출 기록이라 그대로 두고 `study_session_id` 만 FK 로 비었다 |
| 이지빈 11/27 | 0분 세션 `6d6932c9…`·`c3e9b6b8…` 이 `problems_pending=true`(학생 화면엔 안 뜨는 유령 대기) | `problems=0`·`problems_pending=false`(`clear_stale_problem_pending`). 전체 대기 43→41건, 0분 대기 0건 |

**남은 것** — 정시훈 출결 2건 중 1분짜리(`0691df92…`)는 훈출 화면에 그대로 남아 있다(선오공 기록과 무관). 지우려면 훈출 쪽에서 판단해야 한다.

## 16. 관리자 공부기록 달력 · 날짜 상세 일괄 드래곤볼 · 문구 「푼 숙제」 (2026-11-28)

`훈출`(`hoonmath-app`)의 「선오공 관리」 개편과 같은 모양으로 `선오공` 관리자 화면을 맞췄다. **키오스크 출결·타이머·숙제·질문·문자 등 핵심 DB 흐름은 손대지 않았고**, 관리자 화면의 조회·표시만 바뀐다.

**1) 공부기록 달력 (공부기록 탭)**
- 기존 `학생 × 날짜` 표 자리만 **월별 달력**으로 교체. `학생별 요약`·`학생 비교`·`미제출 학생`·상단 요약 카드 5개·CSV 두 종류·기간/학년/구분 필터는 그대로다.
- 달력은 조회 기간과 따로 움직인다(`‹` `›` `이번 달`). 조회 기간의 끝 날짜를 바꾸면 그 달로 맞춘다. 학년 필터는 달력에도 그대로 적용된다.
- 날짜 칸: 🏫 학원공부(파랑)·🏠 숙제공부(빨강)의 그날 **인원·시간**. 폰(360px)에서는 글자가 세로로 꺾이지 않도록 인원은 숫자만(`🏫 22`), 시간은 `36시간`처럼 시간 단위로 줄이고(분은 버림), PC에서는 `🏫 22명 36시간29분`처럼 정확히 보여 준다. 정확한 값은 날짜 상세와 위쪽 `이 달` 요약(연인원·시간)에 있다. 오늘은 주황 테두리.
- 날짜를 누르면 상세 창: 그날 🏫 학원/🏠 숙제 공부한 학생(분·문제)과 **기록 없는 학생**, 그리고 **학원공부 일괄 / 숙제공부 일괄** 드래곤볼 버튼 + 학생별 `쏘기`. 일괄은 `🏫 학원공부한 N명에게 드래곤볼 M개씩 쏠까요?` 확인을 한 번 더 받고, `취소` 면 아무것도 보내지 않는다. 지난 날짜에서 쏘아도 드래곤볼은 지금 쌓이고 지급 이력에는 `학원공부 일괄 (11/25)`처럼 그 날짜가 메모로 남는다.
- 학생 상세(최근 30일) 추이 그래프는 **학원(파랑 `#1D4A9B`)·숙제(빨강 `#E0453E`) 두 선**을 함께 그린다. `전체/🏫 학원 공부/🏠 숙제 공부` 를 고르면 그 선만 보인다.

**2) 실시간 → 오늘 공부 이력**
- 오늘 기록한 학생 전부를 한 줄씩: `🏫 30분 · 푼 숙제 4개 · 🏠 20분 · 푼 숙제 3개`, 지금 공부 중이면 `🏫 공부 중 05:12` 배지.
- 위쪽 **학원공부 일괄 / 숙제공부 일괄** 버튼(같은 확인 절차)과 줄마다 `🏫 쏘기`·`🏠 쏘기`.

**3) 문구 「푼 문제」 → 「푼 숙제」 (관리자만, 2026-11-28 추가 지시로 「N문제」·「문제수」까지)**
- 관리자: CSV 헤더 `푼 숙제 수` · 기록 수정 창 `푼 숙제 수`(학원·숙제 두 칸) · 수업 종료 창 `오늘 푼 숙제 수 (선택)` · 랭킹 칸 설명 `학원 공부에서 푼 숙제`·`숙제 공부에서 푼 숙제` · 실시간 `오늘 공부 이력` 설명.
- 같은 날 추가 지시로 **관리자 화면의 개수 표기를 모두 「푼 숙제 N개」로** 바꿨다 — 요약 카드 `문제 417개`→`푼 숙제 417개`, 표·CSV 머리글 `문제`→`푼 숙제`, 날짜 상세·학생 상세 `9문제`→`푼 숙제 9개`, 학생 비교 버튼 `문제수`→`푼 숙제`, 관리자 `수업 종료` 안내 `25분 7문제로`→`25분 · 푼 숙제 7개로`. 남은 「문제」는 질문함의 「문제 사진」(질문에 올린 사진)뿐이다.
- **학생 화면은 그대로** — `지난번 푼 문제 수`, `오늘 푼 문제 수`, `푼 문제 N개` 등 학생 문구는 한 글자도 바꾸지 않았다(원장님 지시). `tools/check-wording.mjs` 가 `src/admin` 에 `푼 문제` 0건·`푼 숙제` 있음, `src/student` 에 `지난번 푼 문제 수` 있음, 빌드 번들에도 같은 상태인지 확인한다.

**검증**
- 단위 **563건**(+39 — 달력 격자·이웃 달 칸·날짜별 학원/숙제 인원·시간·문제·달 합계·하루 상세(학년 순)·칸 시간 표기·일괄/개별 쏘기 문구·지급 메모·중복 학생 제거), 스모크 **214건**(+20 — `DayDetailModal` 2종·`DragonballBulk`·`DualTrendChart`·달력 칸·오늘 공부 이력), `npm run build` 통과.
- `node tools/check-wording.mjs dist` — 옛 표기(출훈) 없음 · 관리자 `푼 숙제` · 학생 `지난번 푼 문제 수` · 번들까지 확인 통과.
- 실서비스 `node tools/check-admin-calendar.mjs https://sunogong.vercel.app` — **43건 통과**(360·1280): 달력 칸의 인원·시간, 날짜 상세의 학원/숙제/기록 없는 학생, 일괄 확인 → 취소 시 지급 0건·드래곤볼 그대로, 개별 쏘기로 검증 학생 +1, 두 선 꺾은선 2개(색까지), 기록 수정 창 `푼 숙제 수` 두 칸, 실시간 오늘 공부 이력, 랭킹 `푼 숙제`, 학생 화면 `지난번 푼 문제 수`. 검증용 학생·기록·지급은 지워 남은 데이터 0건.
- 스크린샷: `downloads/sunogong-admin-calendar-360.png` · `sunogong-admin-calendar-desktop.png` · `sunogong-admin-day-detail-360.png` · `sunogong-admin-day-bulk-confirm-360.png` · `sunogong-admin-day-sent-360.png` · `sunogong-admin-today-history-360.png` · `sunogong-admin-trend-dual-desktop.png` · `sunogong-admin-log-editor-푼숙제-desktop.png` · `sunogong-student-pending-problems-360.png`

## 17. 「학파 숙빨」 색 통일 · 관리자 탭 이름/순서 · 관리자 「푼 숙제 N개」 (2026-11-28)

원장님 지시: **「학파 숙빨 로 가자 대시보드도 공부기록」**.

**1) 색 — 학원 = 파랑 `#1D4A9B`, 숙제 = 빨강 `#E0453E` (전 화면)**
- 색은 `src/lib/kinds.ts` 의 `KIND_COLOR`·`KIND_BAR_CLASS`·`KIND_TEXT_CLASS`·`KIND_SOFT_CLASS` 한 곳에 모았다. 학생·관리자 화면의 버튼·배지·막대·범례·카드가 모두 이 값을 쓴다.
- 학생 화면: `🏠 숙제 공부 시작` 버튼(빨강, 56px — 등원 중이면 연한 빨강으로 잠김), 숙제 타이머의 `🏠 숙제 공부` 배지·화면보호 모드 버튼·`📵 숙제 공부는 화면을 끄거나 나가면 멈춰요` 줄(저조도는 어두운 빨강), 숙제 사진 버튼, 홈의 오늘 학원/숙제 칩·7일/30일 비율 막대·범례, 결과 화면의 `제출했어요 — 확인을 기다려요`, 지난 숙제 제출 창, 숙제 타이머 근두운 줄 `N명 공부 중`.
- 관리자 화면: 구분 스위치(전체=남색 / 🏫 학원=파랑 / 🏠 숙제=빨강), 요약 카드, 학생별 요약 칸, 학생 비교 막대, 미제출 칩, 기록 수정 창, 숙제관리 상세·제출 시간/숙제 수, 학생 상세 카드·두 선 그래프, 달력·날짜 상세·오늘 공부 이력.
- **그대로 둔 보라**: 질문 기능(선오공에게 질문하기·질문함·답변)의 보라, 드래곤 색의 보라용, 10,000P 교환권 칩. 숙제와 무관한 색이다.
- 「지난번 푼 문제 수」 문구와 재실 중 숙제 시작 차단(`academy_session_active`) 로직은 손대지 않았다.

**2) 관리자 탭 — `대시보드` → `공부기록`, 순서·첫 화면도 훈출과 같게**
- 탭 순서: **실시간 → 공부기록 → 숙제관리 → 질문함 → 랭킹** (`src/lib/adminSwipe.ts` `ADMIN_TAB_ORDER`). 관리자 화면을 열면 **첫 탭이 `실시간`** 이다(`?tab=` 이 있으면 그 탭).
- 좌우 스와이프도 같은 순서로 넘어간다. 관리자 `수업 종료` 안내의 `문제 수는 나중에 공부기록에서 고칠 수 있어요` 도 새 이름에 맞췄다.

**3) 관리자 개수 표기 — `문제 N개` → `푼 숙제 N개`**
- 요약 카드 `푼 숙제 417개` · 표·CSV 머리글 `푼 숙제` · 날짜 상세 `70분 · 푼 숙제 9개` · 학생 상세 카드·최근 기록 `푼 숙제 N개` · 학생 비교 버튼 `푼 숙제` · 랭킹 `푼 숙제 TOP3`·`🏫 학원 푼 숙제 TOP3`·`🏠 숙제 공부 푼 숙제 TOP3` · 수업 종료 창 `푼 숙제 · 비워 두면 0개로 마무리해요` · 숙제관리 `제출 숙제 수`·`숙제 수`·`0분 · 숙제 0개`.
- **학생 화면 문구는 그대로** (`지난번 푼 문제 수`, `오늘 푼 문제 수`, `푼 문제 12개`).

**검증**
- 단위 **563건** · 스모크 **227건**(+13 — 탭 이름·첫 화면·색·문구), `npm run build`, `node tools/check-wording.mjs dist` 통과. `check-wording` 은 주석을 뺀 `src/admin` 에서 `N문제`·`문제수` 표기가 0건인지도 확인한다.
- 실서비스 `node tools/check-kind-colors.mjs https://sunogong.vercel.app` (새 점검 스크립트) — **16건 통과**(360): 숙제 시작 버튼 빨강 `rgb(224, 69, 62)`·56px, 숙제 타이머 배지 `rgb(255, 241, 240)`/빨강 글자·안내 줄 빨강, 관리자 첫 화면 `실시간`, 탭 순서 `실시간,공부기록,숙제관리,질문함,랭킹`, 공부기록 카드 `푼 숙제 N개`(「문제 N개」 없음), 구분 스위치 학원 `rgb(29, 74, 155)`·숙제 `rgb(224, 69, 62)`. 검증 학생·세션·기록은 지워 0건.
- 실서비스 `node tools/check-admin-calendar.mjs`(달력·두 선·「푼 숙제」·첫 탭이 실시간이라 `공부기록` 을 눌러 확인하도록 수정) · `check-homework-ui.mjs` **69건** · `check-admin-end-study.mjs` **29건** · `check-academy-start-removed.mjs` **12건** 모두 통과. 세 스크립트는 이 환경의 크롬 라이브러리(`LD_LIBRARY_PATH`)를 스스로 잡도록 손봤고, 실제 학생의 대기 제출·선생님 종료 기록이 쌓여 있어도 검증 학생 몫만 보도록 고쳤다.
- 스크린샷: `downloads/sunogong-kind-colors-home-360.png` · `sunogong-kind-colors-timer-360.png` · `sunogong-admin-first-tab-live-360.png` · `sunogong-admin-kind-colors-dashboard-360.png`
- 남은 것: `훈출`(`hoonmath-app`) 쪽 「선오공 관리」 화면의 색·탭도 같은 「학파 숙빨」로 맞출지는 세컨폰 피클(`훈수학`) 몫이다(이 저장소 밖).

## 18. 학생 「공부 기록」 달력 — 등·하원 · 자동 마감 · 학원/숙제 상세 (2026-11-28)

원장님: **"부모가 선오공 들어가면 아이가 며칠 몇 시에 왔는지"** — 360px 시안(`downloads/sunogong-student-calendar-preview-1.png`)을 먼저 보여 드리고 "시안 그대로" 확인을 받은 뒤 반영했습니다.

**1) DB — `student_day_records(p_student_id, p_start, p_end)`** (`supabase/migrate-2026-11-28-student-calendar.sql`)
- 학생 폰(anon 키)이 **한 학생의 날짜별 등·하원 시각**(훈출 출결 `attendance_sessions`)과 **학원·숙제 시간·푼 문제**(선오공 `study_logs`)를 한 번에 읽는다.
- `attendance_sessions` 는 RLS 가 켜져 있고 정책이 없어 anon 은 401 이다. 구조는 그대로 두고 **security definer 함수(소유자 postgres)** 만 표를 읽는다. 돌려주는 값은 "한 학생의 날짜별 요약"뿐이라 이름·좌석·찍은 사람·메모·세션 id 는 밖으로 나가지 않는다.
- 하루에 여러 번 입실(좌석 이동·재입실): `check_in_at` = 그날 첫 입실, `check_out_at` = 마지막 퇴실, `visits` = 횟수.
- 하원을 안 찍어 자동 마감된 날: `check_out_auto = true` (21:30 같은 마감 시각은 실제 하원이 아니므로 화면에서 시각으로 보여 주지 않는다).
- 아직 학원에 있는 날: `check_out_missing = true`. 기간은 400일로 자른다. `revoke all from public` + `grant execute to anon, authenticated, service_role`.
- 운영 DB(`qdzlenhmhszdsnygslhp`) 적용 완료 · `supabase/verify-2026-11-28-student-calendar.sql` **19건 통과**(검증용 학생을 만들었다가 마지막에 지워 실제 데이터는 그대로) · `schema.sql` 에도 같은 정의를 넣었습니다.
  - 검증 항목: 함수·security definer·anon 실행 권한·PUBLIC 권한 없음(→ `aclexplode` 로 `proacl` 확인, `has_function_privilege('public', …)` 는 역할 이름이 아니라 오류가 난다)·출결 표 RLS 유지, 보통 하루, 두 번 입실, 자동 마감, 재원 중, 출결 없이 공부만, 마지막 방문이 정상이면 자동 아님, 기간 밖 제외, 한 달 30칸.

**2) 화면 — `src/student/StudentStudyCalendar.tsx` + `src/lib/studentCalendar.ts`**
- 카드 위쪽의 **최근 7일 / 최근 30일 전환 · 합계 · 두 색 비율 막대는 그대로** 두고, 그 아래 날짜별 막대 목록을 **월별 달력 + 고른 날 상세**로 바꿨습니다(시안 그대로).
- 달력: 일요일 시작(`buildMonthGrid` 재사용), 날짜 칸에 **🏫 학원(파랑 `#1D4A9B`)·🏠 숙제(빨강 `#E0453E`) 점**, 오늘은 테두리, 고른 날은 남색 원, 앞으로의 날짜와 이웃 달 날짜는 흐리게 두고 누를 수 없다. **이번 달에서는 `›`(다음 달)가 잠긴다**(볼 기록이 없음).
- 날짜 상세: `11월 27일 (금)` · `총 2시간 51분` + 🏫 학원 공부(시간 · 등·하원 한 줄 · 푼 문제 N개) + 🏠 숙제 공부(시간 · 푼 문제 N개).
- 경계 문구(그대로 지킴):

| 그날 상태 | 화면 |
|---|---|
| 보통 | `15:36 등원 ~ 17:48 하원` |
| 하원을 안 찍어 자동 마감 | `15:36 등원 · 하원 미확인(자동 마감)` |
| 아직 학원에 있음 | `15:36 등원 · 아직 학원에 있어요` |
| 훈출 키오스크를 안 쓴 날 | `등·하원 기록 없음` |
| 0분인데 푼 문제는 있음 | `시간 기록 없음` + `푼 문제 47개` |
| 등·하원만 있고 공부 기록 없음(선오공 도입 전 10월 등) | 시각 + `공부 시간 기록 없음` |
| 아무것도 없음 | `기록 없음` · `이 날은 등·하원도 공부 기록도 없어요` |

- 함수가 아직 없는 DB(마이그레이션 전)에서도 달력이 비지 않도록, 등·하원 값이 없으면 `study_logs` 값만으로 그린다(`buildDayViews` — 함수 값이 있으면 그 값이 우선).
- **학생 화면의 「지난번 푼 문제 수」 문구는 한 글자도 바꾸지 않았습니다**(`check-wording` 통과).

**검증**
- 단위 테스트 **591건**(+28 — 등원/하원 UTC→한국 시간, 자동 마감, 재원 중, 등·하원 없음, 0분+문제, 10월, 두 값 합치기, 달 이동) · 스모크 **252건**(+25 — 달력·상세 6화면) · `npm run build` · `node tools/check-wording.mjs dist` 모두 통과.
- 실서비스 360px `node tools/check-student-calendar.mjs https://sunogong.vercel.app /workspace/downloads` — **19건 통과**(이번 달 이름·요일·범례·35칸, 오늘 `총 2시간 51분`·`푼 문제 43개/6개`, 등·하원 기록 없음, 다른 날 값, 기록 없는 날, 이전 달 이동·다음 달 잠김, 360px 가로 넘침 없음). 검증용 학생·기록은 지워 **남은 0건**.
- 실제 학생 기록으로도 확인(`--code=9374`): `11월 23일 (월) 총 1시간 15분 · 15:36 등원 ~ 18:21 하원 · 푼 문제 48개`, `11월 3일 (화) 16:41 등원 · 하원 미확인(자동 마감)`.
- **재원 중 상태는 실제 경로로 확인** — 훈출 `attendance_apply(check_in)` 로 등원시킨 뒤 앱에서 `06:09 등원 · 아직 학원에 있어요`, `check_out` 뒤 `06:09 등원 ~ 06:11 하원` (검증 학생은 지움).
- 회귀 점검(실서비스): `check-pending-problems`(지난번 푼 문제 수 저장) · `check-academy-homework-block`(등원 중 숙제 차단) · `check-admin-calendar` · `check-kind-colors` · `check-homework-ui` · `check-academy-start-removed` · `check-admin-end-study` · `check-problems-edit-ui` · `check-academy-guard` · `check-login-quotes` · `check-login-mascot` 모두 통과. 검증 데이터 잔여 0건.
  - 이 환경에는 `service_role` 키가 없어 `check-academy-homework-block` 은 훈출 등원을 `start_session('academy')` 대체 경로로 확인했다(그래서 "8분 정산" 대신 "0분 학원 세션은 기록을 만들지 않는다"로 확인). 등원 중 차단 문구·클릭 잠금·DB `academy_session_active` 거부는 그대로 통과.
  - `check-pending-problems` 는 이지빈 계정에 대기 중인 공부가 없을 때 창이 뜨지 않는 것이 정상이라, 그 경우는 실패가 아니라 건너뛰기로 바꿨다(실제 기록은 건드리지 않음).
**3) 함께 고친 회귀 — 60분 자동 종료된 숙제가 승인 없이 기록에 들어가던 문제 (2026-11-28)**
- 회귀 점검 중 발견: `auto_end_paused_session` 에 2026-11-23 에 넣은 **숙제 → 승인 대기(`close_homework_session`)** 갈래가 **2026-11-27 가드 마이그레이션**이 이 함수를 옛 복사본으로 다시 만들면서 사라졌다. 그래서 쉬는 시간이 길어 자동 종료된 숙제가 **선생님 확인(사진·시간/문항수 승인) 없이 바로 `study_logs`(기록·랭킹)에 들어갔다**. (`check-homework-no-photo` 의 자동 종료 단계에서 드러남)
- 고침: `supabase/migrate-2026-11-28-fix-homework-autoend.sql` — 11/27 가드(재원 중이면 자동 종료하지 않음 · 60초 미만 자동 종료 금지)는 그대로 두고 숙제 갈래만 되살렸다. 운영 DB 적용 + `schema.sql` 반영(맨 끝 정의). **이미 들어간 기록은 소급 변경하지 않았다.**
- 확인: 실서비스에서 숙제 세션을 61분 전 일시정지로 만들어 자동 종료 → `pending_approval: true`, 제출 1건(40분 · 문제 수 미입력), `study_logs` **0건**. `node tools/check-homework-no-photo.mjs https://sunogong.vercel.app /workspace/downloads` **17건 전부 통과**(자동 종료 뒤 「지난 숙제 공부 제출」 창 → 사진 0장 확인 창 → 12문제 제출). 검증 데이터 잔여 0건.
- 스크린샷: `downloads/sunogong-student-calendar-real-360.png` · `sunogong-student-calendar-real-card-360.png`(실제 학생 — `11월 23일 (월)` `15:36 등원 ~ 18:21 하원`, `11월 3일 16:41 등원 · 하원 미확인(자동 마감)`) · `sunogong-student-calendar-check-360.png` · `sunogong-student-calendar-check-card-360.png`(검증 학생 — `총 2시간 51분`·`푼 문제 43개/6개`)

## 19. 숙제 사진 「바로 찍기」 — 앱 안 카메라로 교체 (2026-11-28)

원장님 제보: 이지빈 학생이 `📷 바로 찍기`로 카메라 사진을 올리면 안드로이드 크롬 아래에 **「메모리가 부족하여 이전 작업을 완료할 수 없습니다.」** 가 뜨고 사진이 올라가지 않는다(그래서 학생들이 사진을 못 올리고 있었다).

**1) 원인**
- `📷 바로 찍기`가 `<input type="file" capture="environment">` 로 **폰 기본 카메라 앱**을 띄웠다. 카메라 앱이 메모리를 크게 쓰는 동안 뒤의 크롬(파일 선택 액티비티)이 OS 에게 회수되고, 돌아올 때 위 안내가 뜨며 고른 파일이 사라진다.
- 그래서 11/23 의 탭 새로고침 방어(`createImageBitmap` 1200px·1장씩 업로드·DB 초안)는 **찍은 사진이 사라진 뒤**를 메웠을 뿐, 사진을 못 올리는 원인 자체는 남아 있었다.

**2) 고침 — 화면을 벗어나지 않는 카메라 (`src/components/InAppCamera.tsx`·`PhotoCaptureButton.tsx`·`src/lib/camera.ts`)**
- `📷 바로 찍기` → `navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 960 } } })` 로 **크롬 화면 안에서** 카메라를 연다. 셔터 → **미리 보기** → `🔄 다시 찍기` / `이대로 올리기` → 바로 압축 업로드. 크롬을 벗어나지 않으므로 탭이 회수되지 않는다.
- 찍은 화면은 그 자리에서 **긴 변 1200px · JPEG 0.82** 로 줄이고(`cameraFrameSize`), 카메라 트랙은 셔터 직후 `track.stop()` 으로 끈다. 창을 닫거나 다른 앱으로 나가도 끄고, 돌아오면 저절로 다시 연다.
- 카메라를 못 쓰는 기기(권한 거부·카메라 없음·미지원·http)는 **이유를 보여 주고** `🖼️ 사진 선택기로 고르기`(`<input type="file" accept="image/*">`, capture 없음)로 넘어간다. `🗙 다시 열기` 로 재시도할 수 있고, 앱 카메라 자체가 없는 기기에서는 `📷 바로 찍기`가 처음부터 사진 선택기로 열린다(`CAMERA_FALLBACK_NOTICE` 안내).
- **질문 사진(`QuestionAskForm`)도 같은 버튼**을 쓴다. 덤으로 질문 사진은 고르는 즉시 줄여 **줄인 사진으로 미리 보기**한다(예전에는 원본 주소로 그려 12~50MP 사진을 화면마다 다시 열었다).
- 압축은 예전 그대로 `createImageBitmap({ resizeWidth, resizeQuality: 'medium', imageOrientation: 'from-image' })` 우선 + 미지원 브라우저만 `<img>` 폴백, `bitmap.close()`·`URL.revokeObjectURL`·`canvas.width=0` 정리(`src/lib/imageCompress.ts`).
- **문구·기능은 그대로**: `사진 없이 제출`(확인 창 포함)·`최대 5장`·`🖼️ 앨범에서 고르기`·`긴 변 1200px` 안내. `node tools/check-wording.mjs dist` 통과.

**검증**
- 단위 **609건**(+18 — 앱 카메라 지원 판정·카메라 조건·오류 안내 4가지·찍은 사진 크기/이름) · 스모크 **256건**(+4 — 「바로 찍기」가 capture input 이 아니라 앱 카메라 버튼, 카메라 창(영상·셔터·여는 중)·셔터 잠금·1200px 안내) · `npm run build` · `node tools/check-wording.mjs dist` 통과.
- 실서비스 360px **새 점검** `node tools/check-inapp-camera.mjs https://sunogong.vercel.app /workspace/downloads` — **37건 전부 통과**. 가짜 카메라(`--use-fake-device-for-media-stream`)로 실제 촬영까지 확인했다.
  - `📷 바로 찍기`가 앱 카메라 버튼이고 `capture=environment` input 이 **없음**, 두 버튼이 360px 안(32~327)에 나란히
  - 카메라 창 `data-inapp-camera="live"`(`videoWidth > 0`) → 셔터 → **미리 보기 + 다시 찍기/이대로 올리기** → 다시 찍기로 화면이 다시 살아남 → 이대로 올리기 → **1/5**, 그동안 **탭 새로고침 0회**(`framenavigated` 2 → 2)
  - 앨범 2장 더해 **3/5**, 제출 → 승인 대기 1줄(15문제)·**사진 3장 Storage 존재**·찍은 사진이 JPEG 로 작게(수십 KB)
  - 질문 창의 `📷 사진 찍기`도 같은 창으로 찍혀 **문제 사진으로 들어감**
  - 권한 거부(가짜 카메라 없이 실행): `카메라를 찾지 못했어요. 사진 선택기로 골라 주세요.` + `다시 열기` + `🖼️ 사진 선택기로 고르기` → 사진 선택기로 **1/5** 담김, 5장이면 두 버튼 잠김·`5장을 다 담았어요`
  - 검증용 학생·세션·제출·사진은 지워 **잔여 0건**
- 회귀(실서비스): `check-homework-ui` **70건**(+1 — 「바로 찍기」 앱 카메라 버튼·창·닫기) · `check-homework-no-photo` **18건**(사진 0장 확인 창·자동 종료 뒤 지난 숙제 제출) 모두 통과, 검증 데이터 잔여 0건.
- 스크린샷(`downloads/`): `sunogong-inapp-camera-live-360.png`(카메라 창) · `sunogong-inapp-camera-shot-360.png`(찍은 뒤 확인) · `sunogong-inapp-camera-uploaded-360.png`(1/5) · `sunogong-inapp-camera-album-360.png`(3/5) · `sunogong-inapp-camera-denied-360.png`(권한 거부 안내·폴백) · `sunogong-inapp-camera-fallback-360.png`(폴백으로 담김) · `sunogong-inapp-camera-question-360.png`(질문 사진) · `sunogong-inapp-camera-full-360.png`(5/5 잠금)
- 남은 것: 실제 안드로이드 폰에서 **카메라 권한 허용 창 → 촬영 → 업로드**를 한 번 눌러 보는 확인(가짜 카메라로는 같은 경로를 확인했고, 실기기 권한 창만 남았다). 카메라를 한 번 허용하면 그 뒤로는 창이 뜨지 않는다.

## 20. 숙제 사진 제출 뒤 화면이 멈추던 문제 — 창 스크롤 잠금 (2026-11-28)

원장님 제보(이지빈 학생 · 인앱 카메라로 숙제 사진 촬영): **"사진제출 잘되고 마친다음에 화면이 멈춤. 물론 나가기 눌러짐. 앱을 아예 종료 후에 다시 됨. 뒤로가기로는 안 됨."**

**1) 원인 — 창(모달)마다 body 스크롤 잠금을 따로 저장·복원한 것**
- `Modal`·`ImageViewer`·`PhotoPager` 는 각자 `document.body.style.overflow` 를 읽어 두고 닫을 때 그 값으로 되돌렸다.
- 숙제 제출 창 위에 사진 찍기 창이 **두 겹**으로 뜨면 나중 창이 "원래 값 = `hidden`" 을 저장한다. 그런데 그 효과의 의존성에 `onClose`(화면이 그려질 때마다 새로 만들어지는 함수)가 있어 **매 렌더마다 다시 잠그고 풀었다** — 타이머 화면은 1초마다, 사진 업로드 중에는 더 자주 그린다.
- 그 재실행에서 먼저 뜬 창의 "원래 값" 이 이미 `hidden` 인 값으로 다시 읽혀 굳고, 창이 모두 닫힌 뒤에도 `body { overflow: hidden }` 이 남았다 → **홈이 스크롤되지 않아 화면이 멈춘 것처럼 보이고**(나가기 같은 고정 버튼만 눌림), 앱을 완전히 종료해 페이지를 새로 열어야 풀렸다(뒤로가기로는 풀리지 않음). 고치기 전 배포본에서 같은 점검이 **5건 실패**(결과 화면·홈 `overflow: hidden`, 홈 스크롤 0→0)로 그대로 재현됐다.

**2) 고침 — 잠금을 하나로 모으고 마지막 창이 닫힐 때만 풀기 (`src/lib/bodyScrollLock.ts` 신규)**
- `createScrollLock()` 이 **잠금 횟수**를 센다. 처음 잠글 때의 값만 기억하고, 마지막 창이 닫혀 횟수가 0이 될 때 **한 번만** 되돌린다. 창이 몇 겹이든, 어떤 순서로 닫히든 원래대로 돌아온다(남는 `unlock` 은 무시, `reset()` 은 한 번에).
- `Modal`·`ImageViewer`·`PhotoPager` 가 이 하나를 나눠 쓰고, Esc 처리는 **ref 로 최신 `onClose` 만** 보게 바꿔 효과가 `open`/`src` 가 바뀔 때만 돌게 했다(매 렌더 재잠금 제거). 관리자 화면의 모든 창도 같은 `Modal` 을 쓰므로 함께 고쳐졌다.
- 창이 떠 있는 동안 스크롤을 잠그는 동작 자체는 그대로다(겹친 창 1겹·2겹 모두 `overflow: hidden` 유지 확인).

**검증**
- 단위 **617건**(+8 — 창 하나/두 겹/닫는 순서 뒤집기/처음 값 복원/남는 unlock 무시/reset) · 스모크 **256건** · `npm run build` · `node tools/check-wording.mjs dist` 통과.
- 실서비스 360px **새 점검** `node tools/check-homework-freeze.mjs https://sunogong.vercel.app /workspace/downloads` — **25건 전부 통과**(새 번들 `index-CS3b_zT6.js`). 인앱 카메라로 **찍기 → 다시 찍기 → 이대로 올리기 → 14문제 제출 → 승인 대기** 뒤
  - 결과 화면·홈의 `body` 잠금 없음(`bodyStyle: ""`, 덮인 창 0, dialog 0), 홈 **스크롤 0 → 800**, 화면 위를 덮은 투명 상자 없음(`elementFromPoint`)
  - **달력 날짜 클릭**(11월 1일 선택됨) · **근두운 「바꾸기」** 창이 떠 있는 동안은 잠기고 닫으면 풀림 · **「숙제 공부 시작」** 으로 타이머 진입 · **「나가기」** → 코드 화면 → 다시 들어와도 그대로
  - **사진 없이 제출**(확인 창 경로) · **제출 창 취소 뒤 다시 열어 제출** 경로도 홈에 잠금이 남지 않고 스크롤됨
  - 저장은 승인 대기 1줄(`pending` · 14문제 · 사진 1장), 검증용 학생·세션·제출·사진은 지워 **잔여 0건**
- 회귀(실서비스, 모두 통과·검증 데이터 0건): `check-inapp-camera` **37건** · `check-homework-ui` **70건** · `check-homework-no-photo` **18건** · `check-student-calendar` **22건** · `check-admin-end-study` **29건**
- 스크린샷(`downloads/`): `sunogong-freeze-1-home-360.png`(제출 뒤 홈 — 스크롤됨) · `sunogong-freeze-사진제출-calendar-360.png`(달력 날짜 선택) · `sunogong-freeze-3-home-360.png`
- 이미 열려 있던 탭·홈화면 앱은 새 빌드를 스스로 확인해 새로고침한다(`src/lib/appUpdate.ts`) — 다음에 화면을 켜면 새 코드로 돈다.
- 남은 것: 실제 폰에서 제출을 한 번 더 눌러 보는 확인(가짜 카메라로 같은 경로를 확인했고, 실기기에서는 새 버전을 받은 뒤 한 번만 해 보면 된다).

## 21. 이미 확인한 숙제 다시 고치기 · 선생님 답변 도착 알림 배너 (2026-11-28)

원장님 요청 두 가지: **"이미 승인 또는 반려된건 되돌릴수가없구나"**(확인한 숙제를 다시 고치고 싶다) · **"질믈답변있으면 학생이 들어왔을때 답변이있다는걸 바로 알게해줘"**.

**1) 이미 승인/반려한 숙제를 다시 열어 고치기 (승인 ↔ 반려)**

- **원인**: `review_homework_submission` 이 `status = 'pending'` 이 아니면 `already_reviewed` 로 막았고, 확인 화면도 처리한 제출은 `확인(저장)` 버튼이 잠겨 있었다(`이미 확인한 제출이에요 …`).
- **DB** (`supabase/migrate-2026-11-28-homework-rereview.sql` · 운영 DB 적용 완료 · `schema.sql` 반영):
  - 이미 확인한 제출도 받는다. 이전 결정(`approved_minutes`·`approved_problems`)을 **그날 `study_logs` 에서 먼저 빼고** 새 결정을 다시 더한다 — `minutes`·`problems`(학원+숙제 합계)와 `homework_minutes`·`homework_problems` 를 같은 차이만큼 함께 움직이고 `GREATEST(0, …)` 로 음수를 막는다. 학원 공부 몫은 그대로다.
  - 예) 40분 승인 → 모두 반려로 고침 = 그날 기록에서 40분이 빠지고, 그날 숙제 기록이 0만 남으면 **`study_logs` 줄을 지운다**(처음부터 반려였을 때와 같은 상태). 0분 반려 → 시간만 승인으로 고치면 40분이 다시 들어간다.
  - 수정 이력: `first_reviewed_at`(처음 확인한 시각, 이후 고쳐도 그대로) · `review_edit_count`(고친 횟수) · `reviewed_at`(마지막 저장).
  - `attendance_sessions`(훈출 등·하원)와 드래곤볼은 건드리지 않는다(원래 숙제 승인과 별개). 아직 제출 전인 초안 줄은 여전히 확인할 수 없다.
  - `supabase/verify-2026-11-28-homework-rereview.sql` — **T1~T11 13건 전부 통과**(처음 승인 / 시간만 반려로 고침 / 모두 반려로 고침→기록 줄 0개 / 반려→재승인 복구 / 같은 날 두 건 합계 70분→한 건 고치면 30분 / 학원 50분+숙제 40분→반려로 고쳐도 학원 50분 그대로 / 처음부터 반려는 기록 없음 / 문제 수 없으면 문항수 승인 거부 / 초안 거부 / 훈출 등·하원 그대로).
- **화면** (`src/admin/HomeworkPanel.tsx` · `src/lib/homeworkBoard.ts`):
  - 처리한 제출을 다시 열면 **지난 결정(승인/반려)이 그대로 선택**돼 있고, 상태·칭찬 한마디·반려 사유를 고쳐 `고쳐서 저장` 으로 저장한다.
  - 확인 화면 위에 노란 안내: `이미 승인한 제출이에요 — 고쳐서 다시 저장할 수 있어요.` + `지금 기록: 시간 40분 승인 · 문항 12문제 승인 · 고친 적 0번 · 마지막 저장 …` + `저장하면 그날 기록에서 이전 승인분을 빼고 새 결정을 반영해요. 훈출 등·하원과 드래곤볼은 그대로예요.`
  - 저장 뒤 안내: `반려로 고쳤어요. 이전 승인 40분 · 12개를 그날 기록에서 뺐어요.` / `승인으로 고쳤어요. 그날 기록: 0분 · 0개 → 40분 · 12개` / `고쳐서 저장했어요. 그날 기록은 그대로예요.`
  - 모두 반려로 고칠 때는 `모두 반려로 고쳐 저장하면 이 제출의 승인분이 그날 기록에서 빠져요.` 를 보여 준다.

**2) 선생님 답변이 도착하면 학생이 로그인 직후 바로 알기 (홈 맨 위 알림 배너)**

- 예전에는 홈의 「선오공에게 질문하기」 카드에 작은 `새 답변 N` 배지만 있었다. 이제 로그인(코드 입력) 직후 홈 **오늘 공부 카드보다 위**에 보라색 배너가 뜬다(`data-answer-banner`).
  - `💬 선생님 답변이 도착했어요!` + `‘3번에서 막혔어요’ 질문에 답변이 달렸어요`(메모가 없으면 올린 날짜) + `답변 보기` / `확인했어요`, 두 개 이상이면 `새 답변 2개`.
  - `답변 보기` → 질문 화면으로 가서 **그 질문 카드가 화면 가운데로 내려가고 보라 테두리로 강조**된다(답변 글·해설 사진·영상 그대로).
  - 답변을 열거나 `확인했어요` 를 누르면 `study_questions.student_read_at` 에 읽은 시각이 남아 **다음 접속 때 같은 답변으로 다시 뜨지 않는다**. 답변 대기 중인 질문만 있으면 배너는 뜨지 않는다.
  - 읽지 않은 답변은 `listUnreadAnswers()`(최근 답변부터)로 읽고, 문구·정렬은 `src/lib/questionBoard.ts` 의 순수 함수(`latestUnreadAnswer`·`answerBannerQuestionLine`·`answerBannerCountText`)로 뺐다.
- **함께 고친 것**: 실서비스 점검에서 `답변 보기` 로 들어간 질문 화면이 계속 `불러오는 중`(스피너)에 머물렀다. 원인은 `StudentApp` 이 넘기는 `onUnreadChange` 가 렌더마다 새 함수라 질문 화면의 `load`(useCallback)가 매번 새로 만들어져 목록 읽기가 끝없이 반복된 것 — `useCallback` 으로 고정했다.

**검증**
- 단위 **629건**(+12 — 다시 열기 기본 선택·확인 여부·고치기 안내·고친 결과 문구·답변 배너 문구/최신/개수) · 스모크 **266건**(+10 — 답변 배너가 오늘 공부 카드보다 위·답이 없으면 없음·다시 고치기 안내) · `npm run build` · `node tools/check-wording.mjs dist` 모두 통과.
- 실서비스 360px **새 점검 2개** (검증 데이터 잔여 **0건**):
  - `node tools/check-homework-rereview.mjs https://sunogong.vercel.app /workspace/downloads` — **33건 전부 통과**. 승인 대기 확인(저장)=승인(기록 40분·12개·고친 횟수 0) → 승인 목록에서 다시 열기(안내·지난 결정 승인 선택·`고쳐서 저장`) → 모두 반려로 고침(안내 `반려로 고쳤어요…`·기록 줄 사라짐·고친 횟수 1) → 반려 목록에서 다시 열어 모두 승인(기록 복구·고친 횟수 2) → 시간만 반려(0분·12개·고친 횟수 3). 드래곤볼·지급 이력 그대로.
  - `node tools/check-answer-banner.mjs https://sunogong.vercel.app /workspace/downloads` — **22건 전부 통과**. 답변 대기만 있으면 배너 없음 → 답변 등록 뒤 로그인 직후 배너(오늘 카드 y=268 보다 위 y=82, 360px 안) → `답변 보기` 로 질문 화면 이동·그 카드 강조·스크롤 303px·답변 글 표시·`student_read_at` 기록 → 홈/다시 로그인에도 배너 없음 → 두 개 쌓이면 `새 답변 2개` → `확인했어요` 로 닫히고 두 답변 모두 읽음.
- 회귀(실서비스, 모두 통과·검증 데이터 0건): `check-homework-ui` **70건**(이미 승인한 건의 한마디는 이제 고칠 수 있는 칸에 들어 있음) · `check-homework-no-photo` **18건** · `check-inapp-camera` **37건** · `check-student-calendar` **22건** · `check-pending-problems` **12건**.
- 스크린샷(`downloads/`): `sunogong-answer-banner-360.png`(홈 맨 위 배너) · `sunogong-answer-banner-question-360.png`(답변 보기 → 그 질문 강조) · `sunogong-answer-banner-two-360.png`(새 답변 2개) · `sunogong-rereview-1-open-360.png`(승인한 제출 다시 열기 — 고치기 안내) · `sunogong-rereview-2-approved-list-360.png`(고친 건이 승인 목록에 그대로).
- 남은 것: 실제 폰에서 선생님 답변을 한 번 달아 학생 계정으로 들어가 배너를 눌러 보는 확인(기존 답변 1건이 아직 안 읽음으로 남아 있어, 그 학생이 들어오면 바로 배너가 뜬다).

## 22. 숙제 제출 직후 화면 — 「제출 N개 · 승인 전」으로 방금 낸 문제 수 구분 (2026-11-29)

「훈수학」 비서의 전 기능 테스트에서 나온 제안(“숙제 제출 직후 화면에 방금 제출한 문제 수와 승인 전 오늘 합계가 함께 표시돼 `제출 N개 · 승인 전`처럼 구분하면 학생이 덜 헷갈릴 것 같다”)을 원장님이 `ㅇㅇ반영` 으로 승인해 반영했다.

**무엇이 헷갈렸나** — 숙제를 내면 결과 화면에 `🏠 숙제 공부 25분 했어요` 와 함께 `푼 문제 12개`·`오늘 문제 합계 20개` 가 나란히 떴는데, 앞의 12개는 **아직 승인 전**이라 뒤의 합계(20개)에 들어 있지 않았다. 두 숫자의 관계가 화면 어디에도 적혀 있지 않았다.

**화면** (`src/student/ResultScreen.tsx` · 문구는 `src/lib/homeworkBoard.ts` 순수 함수)
- 승인 대기 중이면 `푼 문제` 값을 **`제출 12개 · 승인 전`** 으로, 합계 줄 이름을 **`오늘 문제 합계(승인된 것)`** 으로 바꾼다(연한 분홍 `#FFD9D6` 로 눈에 띄게). 승인 전이 아닌 화면은 예전 그대로 `푼 문제 12개`·`오늘 문제 합계 20개`.
- 방금 낸 **시간**도 같은 이유로 헷갈리므로 `🏠 방금 제출 (승인 전) 25분` 줄을 따로 보여 준다(`오늘 숙제 공부 0분` 과 나란히).
- 승인 대기 안내 안에 한 줄 더: `방금 낸 문제 수는 승인 전이라 ‘오늘 문제 합계’에 아직 들어가지 않았어요.`
- 함수: `submittedProblemsText()`(문제 수 → `제출 N개 · 승인 전`) · `approvedProblemsTotalLabel()` · `approvedTodayLabel()` · `pendingApprovalNote()`.
- DB·기능·드래곤볼/훈출 연동은 손대지 않았다(문구와 줄 하나뿐).

**검증**
- 단위 **635건**(+6 — 제출 문제 수 문구·문제 수 없음·음수/소수 정리·합계 줄 이름·오늘 기록 줄 이름·합계 제외 안내) · 스모크 **271건**(+5 — 제출 N개 · 승인 전 · 방금 제출 시간 · 오늘 문제 합계(승인된 것) · 합계 제외 안내, 그리고 승인 전이 아닌 화면에는 안 붙는지) · `npm run build` · `node tools/check-wording.mjs dist` 모두 통과. 새 번들 `index-CbYsVFzU.js`.
- 실서비스 360px **새 점검** `node tools/check-submitted-pending-wording.mjs https://sunogong.vercel.app /workspace/downloads` — **21건 전부 통과**. 오늘 학원 50분·20문제 기록이 있는 검증 학생이 숙제 25분·12문제를 내자 결과 화면이 `오늘 기록(승인된 것) 50분`·`🏫 50분`·`🏠 0분`·`🏠 방금 제출 (승인 전) 25분`·`푼 문제 제출 12개 · 승인 전`·`오늘 문제 합계(승인된 것) 20개` 로 나뉘어 보였고, 세 문구 모두 x 44~320 안(360px)에 들어왔다(가로 넘침 없음). 저장은 `pending · 25분 · 12문제`, 그날 기록은 `50분·20문제` 그대로(승인 전은 합계에 안 들어감) → 선생님 승인 뒤에야 기록이 `75분·32문제` 가 되고 홈도 `푼 문제 32개` 로 바뀐다. 검증용 학생·기록·제출·사진은 지워 **잔여 0건**.
- 회귀(실서비스, 모두 통과·검증 데이터 0건): `check-homework-ui` **70건** · `check-homework-no-photo` **18건**(사진 0장 제출도 `제출 30개 · 승인 전`·`오늘 문제 합계(승인된 것) 0개` 로 보임).
- 스크린샷(`downloads/`): `sunogong-submitted-pending-360.png`(제출 직후 — 제출 12개 · 승인 전 / 오늘 문제 합계(승인된 것) 20개) · `sunogong-submitted-pending-approved-360.png`(승인 뒤 홈 — 푼 문제 32개).

## 23. 랭킹 TOP3 카드 정리 — 문제 카드는 「🏠 숙제 공부 문제 수 TOP3」 하나만 (2026-11-29)

원장님 지시: 랭킹 화면의 문제 카드가 세 개(`푼 숙제`·`🏫 학원 푼 숙제`·`🏠 숙제 공부 푼 숙제`)라 겹쳐 보여, 앞의 두 카드를 빼고 남은 하나의 문구를 다듬었다. 화면 표시만 바뀌고 **DB·집계 함수·타이머·숙제·훈출 연동은 그대로**다.

**화면** (`src/admin/RankingPanel.tsx`)
- 뺀 카드: `푼 숙제 TOP3`(부제 `학원+숙제 합계`), `🏫 학원 푼 숙제 TOP3`(부제 `학원 공부에서 푼 숙제`).
- 남긴 카드: 제목 `🏠 숙제 공부 문제 수 TOP3`, 부제 `숙제 공부에서 푼 문제`(값은 그대로 `N개`).
- 집계도 숙제 공부 한 갈래만 남겼다(`homeworkProblemRanking` — `scopedProblems(stat,'homework')`·`scopedDays(stat,'homework')`). `src/lib/stats.ts` 의 `rankEntries`·`scopedProblems`·`scopedDays` 는 대시보드·다른 화면이 계속 쓰므로 손대지 않았다.
- 기간 설명은 `공부시간은 전체 / 🏫 학원 / 🏠 숙제로 따로 뽑아요.` 로 — 문제 수는 이제 숙제 공부 하나뿐이라 `·푼 숙제` 를 뺐다.
- 카드 순서는 `연속 공부 → 전체 공부시간 → 🏫 학원 공부 → 🏠 숙제 공부 → 🐉 드래곤볼 → 🏠 숙제 공부 문제 수` 다.
- 학생 화면에는 랭킹 화면이 없다(관리자 전용) — 학생 쪽 문구는 손대지 않았다.

**문구 점검 정리**
- `tools/check-wording.mjs` — 관리자 「푼 문제」 금지 규칙에 **랭킹 문제 수 카드 두 문구만 예외**로 두고(그 두 문구를 지운 뒤 검사), 새 카드가 src·빌드 번들에 있고 옛 카드 두 개는 없는지 확인한다(14건).
- `tools/check-admin-calendar.mjs` — 랭킹 항목을 새 카드·카드 하나·공부시간 카드 3개 그대로·옛 카드 없음으로 바꿨다(옛 `「푼 문제」 없음` 검사는 새 문구와 충돌해 삭제). 오늘 숙제공부 인원이 1명으로 고정돼 있던 `오늘 숙제공부 일괄 1명` 검사는 실제 학생 수에 따라 달라지므로 `\d+명` 으로 고쳤다.
- `tools/ssr-smoke.tsx` — 랭킹 카드는 기록을 받은 뒤에만 그려져 SSR 스모크에는 안 나오므로, 카드 검사는 새 스크립트(실서비스)와 `check-wording` 이 맡는다는 주석만 남겼다.

**검증**
- 단위 **635건** · 스모크 **271건** · `npm run build` · `node tools/check-wording.mjs dist` **14건** 모두 통과. 새 번들 `index-Djo8dPvF.js` → https://sunogong.vercel.app 배포 확인.
- 실서비스 360px **새 점검** `node tools/check-ranking-cards.mjs https://sunogong.vercel.app /workspace/downloads` — **10건 전부 통과**. `🏠 숙제 공부 문제 수 TOP3` 카드가 정확히 1개, 부제 `숙제 공부에서 푼 문제`, `푼 숙제 TOP3`·`🏫 학원 푼 숙제 TOP3`·`학원 공부에서 푼 숙제` 없음, 공부시간 카드 3개·연속·드래곤볼 카드 그대로, 가로 넘침 없음(document/body `scrollWidth` 360), 카드가 x 41~205 안. **화면만 읽는 점검이라 학생·기록을 만들지도 지우지도 않는다.**
- 스크린샷(`downloads/`): `sunogong-ranking-cleaned-360.png`(랭킹 전체 — 카드 6개) · `sunogong-ranking-problem-card-360.png`(문제 수 카드).
- 회귀 `node tools/check-admin-calendar.mjs` **45건 통과**(랭킹 4건 포함·360/1280), 검증 학생 2명·기록·지급은 지워 남은 데이터 0건(`students` 55명, `study_logs`·`study_sessions`·`homework_submissions` 고아 행 0건 확인).
- 스크린샷에서 보인 것(이번 변경과 무관, 남겨 둠): 🐉 드래곤볼 카드는 줄 오른쪽에 용·성구 설명이 길어 360px 에서 학생 이름이 `양·`·`김·` 처럼 한 글자로 잘린다. 필요하면 다음에 이름 폭을 먼저 주고 설명을 다음 줄로 내리는 식으로 손보면 된다. → **24번에서 고쳤다.**

## 24. 🐉 드래곤볼 TOP3 카드 — 360px 에서 학생 이름이 한 글자로 잘리던 문제 (2026-11-29)

원장님 지시: 랭킹의 `🐉 드래곤볼 TOP3` 카드가 360px 모바일 폭에서 이름을 `양·`, `김·` 처럼 한 글자만 보여 준다. 이름을 먼저 넉넉히 보이게 하고, `🐲 일반용 0마리(0/7색) · 🌈 무지개용 0마리` 설명은 아랫줄로 내려 이름을 밀어내지 않게 고쳐 달라.

**원인** — `renderRanking` 의 한 줄(`li`)이 `flex` 인데 이름만 `min-w-0 flex-1 truncate` 이고 설명(`note`)이 `shrink-0` 이라, 설명(약 189px)이 폭을 다 차지해 278px 줄에서 이름 칸이 **17px** 로 줄었다(실서비스 360px 실측). 설명은 그대로 한 줄에 남아 이름만 잘렸다.

**화면** (`src/admin/RankingPanel.tsx` 의 `renderRanking` — 이 함수 하나만 고쳤다)
- 한 줄을 두 줄로 나눴다 — 윗줄: 순위 배지 · 이름(학년·닉네임 포함) · 오른쪽 개수 배지(`8개`). 아랫줄: `🐲 일반용 …·🌈 무지개용 …` 설명(`note` 가 있는 카드만).
- 설명은 `ml-[34px]`(배지 24px + 간격 10px)로 이름 시작선에 맞추고 `break-keep` 으로 단어 중간에서 끊기지 않게 했다. `mt-0.5`·`leading-snug`.
- 이름 칸은 그대로 `min-w-0 flex-1 truncate` — 360px 실측 **216px**(예전 17px). 개수 배지는 `shrink-0` 으로 윗줄 오른쪽 제자리.
- `note` 를 안 쓰는 다른 카드(연속 공부·전체/🏫 학원/🏠 숙제 공부시간·🏠 숙제 공부 문제 수)는 예전과 똑같이 한 줄로 보인다(같은 함수, 두 번째 줄이 없을 뿐). DB·집계·타이머·숙제·훈출 연동은 손대지 않았다.

**검증**
- 단위 **635건** · 스모크 **271건** · `npm run build` · `node tools/check-wording.mjs dist` **14건** 모두 통과. 새 번들 `index-1jK3yUS3.js`.
- 실서비스 360px **새 점검** `node tools/check-dragonball-card.mjs https://sunogong.vercel.app /workspace/downloads` — **24건 전부 통과**(학생 4명). 실제 학생 카드에서 이름이 `양선우 중2 (최 크리스탈이~)`·`김나현 중1`·`김도혁 중2 (크림이형)`·`류이안 초6 (☃)` 로 **잘리지 않고 전부** 보이고(`scrollWidth = clientWidth = 216`), 설명은 이름 아랫줄(`note.y ≥ name.y + name.h`)로 내려가 카드 폭 안(x 75~319)에 들어오고, 개수 `8개·7개·6개·6개` 배지는 윗줄 오른쪽(끝 x 319) 그대로, 가로 넘침 없음(document/body `scrollWidth` 360). **화면만 읽는 점검이라 학생·기록을 만들지도 지우지도 않는다.**
- 회귀(실서비스 360px, 모두 통과): `node tools/check-ranking-cards.mjs` **10건** — 문제 수 카드 1개·공부시간 카드 3개·연속/드래곤볼 카드 그대로·가로 넘침 없음.
- 스크린샷(`downloads/`): `sunogong-dragonball-top3-fixed-360.png`(카드만 — 이름 넷 다 보임) · `sunogong-ranking-dragonball-full-360.png`(랭킹 전체 7개 카드, 다른 카드 그대로).
- 남은 데이터: 학생 55명·기록·세션·제출 건수 변경 없음(점검 스크립트는 읽기만 함).

## 25. ⌨️ 한글 입력(IME) 조합 중 글자가 사라지던 문제 — 모든 입력칸을 IME 안전하게 (2026-11-29)

원장님 제보: *"타자 칠 때 (타)까지는 써지다가 (탖)이 되면 글씨가 사라졌다가 (ㅏ)를 붙이면 다시 (타자)로 나타남."*

**원인** — 조합 중인 글자는 브라우저(IME)가 입력칸 DOM 에 먼저 넣고, React 상태에는 조금 늦게 들어온다. 그 찰나에 화면이 다시 그려지면(실시간 탭 1초 타이머·근두운 카드 1초/15초 갱신 등) React 의 controlled 입력칸(`value=`)이 **자기 상태 값으로 DOM 을 되돌려** 방금 조합한 글자(`탖`)를 지웠다. 다음 키(`ㅏ`)에서 IME 가 `타자`를 통째로 다시 넣어 글자가 되살아나므로 입력칸이 깜빡이는 것처럼 보였다. 실서비스(수정 전 번들)에서 `타` 조합 직후 1.5초를 기다리면 입력값이 `"타" → ""` 로 지워지는 것을 그대로 재현했다(`이름으로 찾기`·근두운 닉네임, 둘 다 1초 타이머가 도는 화면).

**수정** — 한글을 받는 입력칸을 모두 **uncontrolled(`defaultValue`) + `onInput`** 로 바꾸고 공통 훅 `useImeField`(`src/components/ImeField.tsx`, 순수 함수 `src/lib/imeInput.ts`)를 쓴다.
- 타이핑 중에는 브라우저가 값을 관리하므로, 타이머·폴링으로 화면이 다시 그려져도 React 가 조합 중인 DOM 을 건드리지 않는다.
- 바깥 값이 바뀔 때(칩 문구 넣기·`지우기`·다른 질문 열기·다른 제출 열기)만 DOM 에 직접 쓴다. 조합 중에 바뀌면 조합이 끝난 뒤에 반영한다.
- 글자 수 제한(`maxLength` 속성 대신)은 **조합이 끝난 뒤**에 자른다 — 조합 중에 자르면 조합 자체가 깨진다. 이모지(서로게이트 쌍)는 중간에서 자르지 않는다.
- 적용한 칸 7곳: `질문 한 줄 메모`(학생) · `근두운 닉네임`(학생) · `질문함 답변 글` · `칭찬 한마디` · `숙제 반려 사유 메모` · `이름으로 찾기`(관리자) · `관리자 비밀번호`. 숫자·날짜·체크박스·파일 입력칸은 조합이 없어 그대로 두었다.

**검증**
- 단위 **642건**(추가 8건: 제한 자르기·조합 중 자르지 않기·이모지 반토막 방지), 스모크 **273건**(추가: 적어 둔 칭찬이 입력칸에 그대로), `npm run build` 통과.
- 새 점검 `node tools/check-ime-input.mjs [url]` — url 을 주지 않으면 `dist/` 를 직접 띄워 본다. 실서비스(배포본)에서 **52건 통과**:
  - 소스 점검: 한글 입력칸 7곳 모두 `useImeField` 사용, controlled `value=` 잔여 0
  - 관리자 `이름으로 찾기`(1초 타이머): 조합 중 값 덮어쓰기 **0회**, 1.5초 뒤에도 `타` 유지, 확정한 `타자`가 검색에 반영
  - 관리자 `답변 글`: 조합 유지·덮어쓰기 0회·글자 수 `2/2000` 반영
  - 관리자 `칭찬 한마디`·`반려 사유 메모`: 조합 유지·덮어쓰기 0회
  - 학생 `근두운 닉네임`(1초 타이머): 조합 유지·덮어쓰기 0회, 학생 `질문 한 줄 메모`: 조합 유지·`2/200` 반영
  - 학생 `질문 한 줄 메모`에 205자를 넣으면 조합이 아닌 입력은 그 자리에서 200자로 잘리고 표시도 `200/200`
  - 수정 전 실서비스에서 같은 점검을 돌리면 `이름으로 찾기`·`근두운 닉네임` 두 곳이 `"타" → ""` 로 **실패**한다(버그 재현 확인).
- 검증용 학생·숙제 제출·질문·사진은 모두 지워 남은 데이터 0건.

## 26. 랭킹 「이미지로 저장」 버튼 제거 (2026-11-29)

원장님 선택: 랭킹 이미지는 **훈출 PDF** 로 뽑기로 하고(`a) 선오공에서 '이미지로 저장' 버튼 빼기`), 선오공 관리자 랭킹의 버튼과 관련 코드를 깔끔하게 걷어냈다. 기간·학년 필터·카드 6개 등 나머지 랭킹 기능과 DB·집계·타이머·훈출 연동은 그대로다.

**화면** (`src/admin/RankingPanel.tsx`)
- `기간` 카드 오른쪽 버튼은 **`새로고침` 하나**만 남았다(`이미지로 저장`·`저장 중…` 삭제). 360px 에서 버튼 두 개가 차지하던 줄이 한 개로 줄어 기간 칩·학년 선택이 한눈에 들어온다.
- 함께 지운 것: `saveImage()`(html2canvas 동적 import·캔버스 → PNG 다운로드), `saving` 상태, `captureRef`, 캡처용 래퍼 `div` 의 `ref`, 오류 문구 `이미지로 저장하지 못했어요…`, `import { downloadBlob, todayStamp }`.
- 새로고침은 예전처럼 `refreshKey` 를 올려 기간 기록을 다시 불러온다(화면이 다시 보일 때 자동 새로고침도 그대로).

**정리한 코드**
- `src/lib/csv.ts` — `downloadBlob` 은 이제 CSV 내려받기(`downloadTextFile`) 안에서만 쓰므로 **export 를 뺐다**(동작 동일). `todayStamp` 는 대시보드 CSV 가 계속 쓴다.
- `package.json` / `package-lock.json` — `html2canvas` 의존성 제거(`npm uninstall html2canvas`). 빌드 번들도 `index-*.js`·`index-*.css` 두 개로 돌아왔다(html2canvas 청크 사라짐).

**검증**
- 단위 **642건** · 스모크 **273건** · `npm run build` 통과. 새 번들 `index-BIphf9Dg.js`(718.68 kB, gzip 214.28 kB).
- `node tools/check-wording.mjs dist` **16건** 통과 — 새로 추가: 관리자 `src` 에 옛 「이미지로 저장」 없음, 빌드 번들에 「이미지로 저장」·`html2canvas` 없음.
- `tools/check-ranking-cards.mjs` 확장(10 → **14건**) — `이미지로 저장` 버튼 없음(role 버튼 개수 0), `새로고침` 그대로, 기간 선택 4개(`이번 달`·`지난달`·`월 선택`·`전체 누적`) 그대로, 학년 선택 그대로. `dist` 로컬 미리보기(360px) 14건 전부 통과 후 실서비스에서도 재확인.
- 스크린샷(`downloads/`): `sunogong-ranking-no-save-btn-360.png`(첫 화면 — `기간` 카드에 `새로고침`만) · `sunogong-ranking-cleaned-360.png`(전체) · `sunogong-ranking-problem-card-360.png`.
- 점검 스크립트는 화면만 읽는다 — 학생·기록·세션·숙제 제출을 만들지도 지우지도 않는다(남은 데이터 0건).

## 27. 학원 공부는 푼 문제 수를 묻지 않는다 (2026-12-02)

원장님 지시: **"학원공부는 푼문제수 입력 안함"** (숙제 공부만 푼 문제 수를 낸다).
증상은 "학생이 다시 들어가면 학원공부(academy)에 대해 자꾸 지난번에 푼 문제수를 물어본다"였다.

**원인**
- 훈출(등·하원)이 학원 세션을 마무리할 때 문제 수를 넣지 않아 `study_sessions.problems_pending = true` 로 남는다.
  (2026-12-02 15:40 기준 운영 DB 대기 122건 — 전부 `kind='academy'`, `attendance_id` 있음, `auto_ended=false`)
- 학생 앱은 접속할 때마다 `pending_problem_sessions` RPC 로 그 목록을 받아 `지난번 푼 문제 수` 창과 홈 카드를 띄웠다.
  문제 수를 넣지 않고 건너뛰면 다음 접속에 또 떴다.

**고침 (앱)**
- `src/student/usePendingProblems.ts` — 학원 대기 세션 조회(`pending_problem_sessions`)를 아예 부르지 않고,
  숙제 승인 대기(`pending_homework_submissions`)만 읽는다.
- `src/lib/pauseWatch.ts` `pendingProblemQueue` — 학원 세션은 목록에서 제외(방어). 60분 자동 종료 안내도 학원이면
  `푼 문제 수를 입력해 주세요` 를 빼고 시간만 알려 준다(`autoEndNotice(minutes, kind)`).
- `src/lib/homeworkBoard.ts` `mergePendingItems` — 넘어온 학원 세션이 대기 상태여도 쓰지 않는다.
- 화면(`PendingProblemsModal`)의 학원 갈래는 옛 코드 호환용으로만 남겨 두었다(지금은 오지 않는다).
- 학원 타이머를 학생이 직접 끝낼 때의 `오늘 푼 문제 수` 창(2026-11-22 규칙)과 홈의 `✏️ 문제 수 수정` 은 그대로다.

**검증**
- 단위 **645건**(학원 제외 4건 추가) · 스모크 **273건** · `npm run build` 통과.
- `node tools/check-pending-problems.mjs` — 실서비스에서 학원 대기 세션만 있으면 창·홈 카드가 없고 기록도 그대로,
  숙제 승인 대기가 있으면 `지난 숙제 공부 제출` 창이 뜨는지 확인한다(검증용 학생 2명은 끝나고 삭제).
- 스크린샷(`downloads/`): `sunogong-academy-pending-none-360.png` · `sunogong-homework-pending-modal-360.png`.

## 28. 「친구들의 질문방」과 뒤로가기 두 번 종료 (2026-12-02)

### 28-1. 친구들의 질문방

원장님 요청: **"친구들의 질문방을 만들어서, 내가 학생들한테 설명해준 질문과 영상을 다른 학생들도 학생화면에서 선택해서 볼수있게해줘, 셤대비하다보니 질문이 겹침. 제목을 내가 입력하면 다른아이들도 아 1-2 셤대비2 16번 뭐 이렇게 보고 나도 이거 모르는거야 눌러서 들어볼수있게."**

시안(`downloads/sunogong-question-room-plan.md`, `screenshots/question-room-mock/mock.html`) 그대로 구현했습니다.

**DB** — `supabase/migrate-2026-12-02-question-room.sql` (운영 DB `qdzlenhmhszdsnygslhp` 2026-12-02 적용)
- `study_questions.room_title`(1~40자) · `room_published`(기본 false) · `room_published_at`, 공개 목록 인덱스.
- `set_question_room(p_question_id, p_title, p_published)` — 제목 다듬기(btrim), **답변 없는 질문은 공개 불가**(`question_not_answered`), 공개 시각은 처음 공개한 때를 유지, 가리면 `room_published_at = null` 이고 제목은 남긴다.
- **7일 자동 정리(`cleanupOldQuestions`)는 손대지 않았습니다** — 공개한 질문도 답변 완료 7일 뒤 질문 사진·영상과 함께 지워집니다(원장님: "친구들의질문방도 기존처럼 답변등록 7일후 다 삭제돼").

**관리자** (`src/admin/QuestionsPanel.tsx`)
- 답변 창 맨 아래 `🎬 친구들의 질문방` 칸: **질문방 제목**(질문 메모로 미리 채움, 40자 카운터) + **`친구들에게 공개` 스위치**.
  - 처음 답변은 **기본 ON**, 이미 가려 둔 답변은 **OFF 로 다시 열림**, 질문방 기능 전에 단 답변(제목 없음)은 ON 으로 연다.
  - 제목을 비우고 저장해도 오류가 나지 않는다 — 질문 메모 → 없으면 `12월 2일 질문` 으로 채운다(`resolveRoomTitle`).
  - 답변 저장 뒤 `set_question_room` 을 이어서 부르고, 공개 설정만 실패하면 답변은 그대로 둔 채 창을 열어 두고 그 오류만 보여 준다.
- 목록 배지 `공개중 · 제목` / `공개 안 함`(`data-room-badge`), 정리 안내에 "질문방에 공개한 질문도 7일 뒤 함께 정리돼요".

**학생** (`src/student/QuestionRoomScreen.tsx`, `StudentHomeScreen`, `StudentApp`)
- 홈 **`🎬 친구들의 질문방 N개`** 카드가 `💬 선오공에게 질문하기` 바로 위(파랑 계열, 공개 0개면 개수 없이 안내만).
- 목록: 제목 검색(대소문자·모든 공백 무시 — `1-2셤대비216번` 도 찾음) + 최근 공개 순, 줄마다 `12월 1일 · 영상/사진/설명` 과 ▶/📷/📝 표시. 제목이 없거나 결과가 없을 때 안내.
- 상세: 문제 사진 → 질문 메모 → 선오공이 답변 글 → 훈노트 영상(바로 재생) 또는 해설지 사진 → "먼저 찾아보세요" 안내. **질문한 학생 이름·학년은 목록·상세 어디에도 없다**(공개 목록은 `students` 조인 없이 읽는다).
- 계산은 순수 함수 `src/lib/questionRoom.ts` 로 모아 단위 테스트한다.

### 28-2. 뒤로가기 한 번 더 누르면 종료됩니다

원장님 요청(처음엔 확인 모달 → 정정): **"뒤로기기한번더누르면 종료됩니다 그거있지"** — 안드로이드 방식으로.
- **홈(루트)** 과 **타이머(공부 화면)** 에서 뒤로가기 한 번: 앱을 벗어나지 않고 `뒤로가기 한 번 더 누르면 종료됩니다` 안내를 약 2초 띄운다(`data-back-toast`). 2초 안에 한 번 더 누르면 **코드 입력 화면으로 종료**(저장된 학생 삭제), 2초가 지나면 안내만 사라지고 다시 한 번부터 센다.
- **하위 화면**(질문하기 · 질문방 목록 · 질문방 상세 · 결과 · 이름 선택)에서 뒤로가기: 앱을 닫지 않고 이전 화면으로 — 질문방 상세 → 목록 → 홈, 이름 선택 → 코드 화면.
- 홈의 **`나가기` 버튼**은 예전처럼 바로 코드 화면으로 나간다(일부러 누르는 버튼이라 확인을 두지 않았다).
- 구현: `StudentApp` 이 로그인 상태에서 `history.pushState` 로 한 칸 가드를 쌓고 `popstate` 에서 다시 쌓으며 판단한다(새로 열어도 `history.state` 로 가드 유무를 확인해 한 번은 막힌다). 질문방 상세는 `backSignal` 로 닫는다.

### 28-3. 검증 (2026-12-02)

- 단위 **675건** 통과(질문방 계산 24건 추가 — 제목 정리·40자·메모/날짜 폴백·공개 기준·정렬·검색 공백/대소문자·배지·시각).
- 화면 스모크 **280건(55개 화면 + 225건 점검)** 통과(`QuestionRoomScreen`·`QuestionRoomDetailView` 추가 — 홈 카드가 질문하기 위인지, 상세에 질문자 이름이 없는지 포함), `npm run build`, `node tools/check-wording.mjs` 통과.
- **실서비스** `https://sunogong.vercel.app` (새 번들 `index-CmX8nUNl.js`) 360×780:
  - `node tools/check-question-room.mjs` **49건 통과** — 관리자 답변 창 제목(메모로 미리 채움)·공개 기본 ON → 제목·영상/사진 저장 → 배지 `공개중 · …` → 홈 카드 `3개`(질문하기 위) → 목록 3개·영상/사진 표시·이름 없음 → 검색(공백 무시·일부·결과 없음) → 상세에서 문제 사진 로드·**영상 재생(currentTime 0.70초)**·해설지 사진 로드 → 가리기(공개 해제·시각 지움·제목 유지·배지 `공개 안 함`·홈 2개·목록에서 내려감) → 다시 공개 → **답변 8일 지난 공개 질문을 `지금 정리`로 삭제(파일까지)** → 홈 3개. 검증 학생·질문·Storage 파일은 지워 **남은 0건**.
  - `node tools/check-student-exit.mjs` **24건 통과** — 홈 첫 뒤로가기 안내(2초 뒤 사라짐), 2초 안 두 번째로 코드 화면 종료·저장 학생 삭제, 질문하기/질문방 목록/상세 뒤로가기가 앱을 닫지 않고 홈·목록으로, 숙제 타이머에서도 안내 뒤 두 번째에 종료되고 세션은 서버에 그대로, 안내만으로 공부 세션·기록을 만들지 않음. 검증 학생·질문·세션·기록 **0건**.
  - 기존 `tools/check-answer-banner.mjs`(질문·답변 배너)와 `tools/check-pending-problems.mjs`(학원 대기 창 없음·숙제 대기 창)도 그대로 통과(회귀 없음).
- 스크린샷: `screenshots/question-room-live/` — 홈 카드(`sunogong-question-room-home-card-360.png`), 목록, 검색, 결과 없음, 상세(영상·사진), 관리자 답변 창·목록, 뒤로가기 안내(`sunogong-exit-toast-360.png`).

## 29. 관리자 랭킹 A4 명예의 전당 PDF — 훈출 포스터 이식 (2026-12-02)

원장님 요청: **훈출(`hoonmath-app`)에서 만든 월별 A4 명예의 전당 PDF 출력 코드를 선오공 관리자 랭킹에 그대로 이식** — `훈수학 (@hunsuhag4)` 님의 개인 비서가 2026-12-02 17:16 보내 준 `0-rankingPoster.ts`(623줄)·`1-RankingPage.tsx`(360줄)를 기준으로 옮겼습니다.

**PDF 만드는 방식** (`src/lib/rankingPoster.ts`)
- A4 세로(794×1123 논리 px)를 **2배(≈192dpi)** 로 캔버스에 그리고, 그 그림 한 장을 **1페이지 PDF(JPEG 임베드)** 으로 직접 묶습니다. `jsPDF`·`html2canvas` 같은 라이브러리를 넣지 않아 번들이 커지지 않고, 기기·글씨체에 따라 결과가 달라지지 않습니다.
- 글꼴은 앱이 이미 쓰는 **나눔스퀘어 라운드**(`document.fonts.load(...)` 로 800/700/400 을 먼저 받은 뒤 그림) — 한글이 깨지지 않습니다.
- 모바일 크롬에서도 `<a download>` 로 바로 내려받고(인쇄 대화상자를 거치지 않음), 다 쓴 캔버스는 바로 비워 메모리를 돌려줍니다.
- 포스터 구성은 훈출과 같습니다: 위 배너(학원명·`YYYY년 M월 명예의 전당`·`선오공 랭킹`·학년/인원/기간·금색 트로피) → 카드 2열(연속 공부 / 전체 공부시간 / 🏫 학원 공부 / 🏠 숙제 공부 / 🐉 드래곤볼 / 🏠 숙제 공부 문제 수) → 아래 각인(안내 줄 + `학원명 · YYYY년 M월 D일 발행`).

**선오공에 맞춘 부분**
- 제목·파일명은 화면에서 고른 **기간(이번 달 / 지난달 / 월 선택 / 전체 누적)과 학년**을 그대로 따릅니다 — `훈수학학원_2026년_11월_랭킹.pdf`, 학년을 고르면 `…_중2_랭킹.pdf`, 전체 누적은 `…_전체누적_랭킹.pdf`.
- 포스터에는 **실명 대신 학년 + 닉네임**만 적습니다(훈출 2026-12-02 결정 그대로) — 벽에 붙여도 이름이 드러나지 않습니다.
- **학원 이름은 코드에 박지 않았습니다.** 새 `src/lib/academy.ts` 의 `ACADEMY_NAME`(=`VITE_ACADEMY_NAME`, 비면 `훈수학학원`) 한 곳에서 포스터·화면 머리말·맨 아래 배지·관리자 머리말이 함께 가져다 씁니다. 다른 학원에 배포할 때는 Vercel 환경변수만 바꾸면 됩니다(`.env.example` 에 추가).
- **월초처럼 동점이 수십 명일 때** 카드 한 칸에 이름이 겹쳐 읽을 수 없던 문제를 막았습니다 — 줄 높이 하한(30px)에 맞춰 들어가는 만큼만 싣고 남은 인원은 `…외 N명 (같은 기록)` 으로 접습니다(`posterRowPlan` 순수 함수, 단위 테스트 6건).

**관리자 화면** (`src/admin/RankingPanel.tsx`)
- `기간` 카드 오른쪽에 **`📄 PDF 저장`** 버튼 — 누르면 지금 고른 기간·학년 그대로 A4 1장을 내려받고, 버튼 아래에 `훈수학학원_2026년_12월_랭킹.pdf 내려받았어요.` 안내가 뜹니다(닫기 가능). 만드는 동안은 `PDF 만드는 중…` 으로 잠깁니다.
- 기간 설명에 `PDF 저장은 지금 고른 기간·학년 그대로 A4 1장 포스터로 내려받아요.` 를 덧붙였습니다.

### 29-1. 검증 (2026-12-02)

- **단위 701건** 통과(+26 — 포스터 이름표기 6건·학원 이름 3건·파일명 4건·줄 배치 6건·PDF 조립 7건), **화면 스모크 283건**(+3 — `📄 PDF 저장` 버튼·설명·옛 `이미지로 저장` 없음), `npm run build` 통과(새 번들 `index-Cw4WZ1LK.js`).
- `node tools/check-wording.mjs dist` **23건** 통과(+5 — 관리자에 `📄 PDF 저장`·안내 문구 있음, 포스터 모듈에 학원 이름 하드코딩 없음·`academy.ts` 사용, 학원 이름은 `src/lib/academy.ts` 한 곳에만, 빌드 번들에 A4 PDF 조립 코드 있고 `jspdf` 없음).
- **실서비스** `https://sunogong.vercel.app` 360×780, `node tools/check-ranking-pdf.mjs https://sunogong.vercel.app /workspace/downloads/sunogong-ranking-poster` **24건 통과**:
  - 이번 달 → `훈수학학원_2026년_12월_랭킹.pdf`(279KB), 지난달 → `훈수학학원_2026년_11월_랭킹.pdf`(311KB), 전체 누적 → `훈수학학원_전체누적_랭킹.pdf`(313KB), 전체 누적 + 학년 `초등` → `훈수학학원_전체누적_초등_랭킹.pdf`(281KB)
  - 네 파일 모두 `%PDF-1.4` 로 시작하고 `/MediaBox [0 0 595.28 841.89]` A4 한 장, `%%EOF` 로 끝남. 누른 뒤 `… 내려받았어요.` 안내, 360px 가로 넘침 없음(360).
- **PDF→PNG 로 눈으로 확인**(PyMuPDF, 110dpi): 11월·12월·전체 누적·초등 네 장 모두 한글·숫자·이모지가 깨지지 않고, 카드 6개와 배너·각인이 A4 안에 잘 들어갑니다. 12월(월초) 포스터는 연속 공부가 21명 동점이어도 6명 + `…외 15명 (같은 기록)` 으로 읽히게 나옵니다.
- 회귀: `node tools/check-ranking-cards.mjs` **12건** 그대로 통과(문제 수 카드 1개·공부시간 카드 3개·`이미지로 저장` 없음·기간 선택 4개·학년 선택·가로 넘침 없음).
- **화면만 읽고 PDF 만 내려받았습니다** — 학생·기록·세션을 만들지도 지우지도 않아 남는 데이터 0건입니다. 스크린샷·PDF·PNG: `downloads/sunogong-ranking-poster/`.

## 30. 랭킹 기간 — 전체 누적은 첫 기록일부터 · 학기별·연간 추가 (2026-12-02)

원장님 지시: ① 관리자 랭킹과 A4 포스터의 `전체 누적`이 `2000.01.01 ~`로 찍히던 시작일을 **실제 첫 기록 날짜**로 바꾸고, ② 기간에 **학기별**(1학기 3월 1일~8월 31일, 2학기 9월 1일~다음 해 2월 말일)과 **연간**(1월 1일~12월 31일)을 더해 달라. 화면 배너와 PDF 포스터 양쪽 모두 같은 기간을 쓴다.

**바뀐 것**
- `src/lib/rankingPeriod.ts`(새 파일) — 기간 계산을 순수 함수로 모았습니다: `rankingPeriodRange`(범위·이름), `currentSemester`, `semesterRange`, `yearRange`, `semesterChoices`, `yearChoices`, `parseSemesterKey`. 화면 배너와 포스터가 같은 함수를 쓰므로 두 곳의 날짜가 어긋나지 않습니다.
- **전체 누적 시작일** — 새 `api.firstRecordDate()` 가 `study_logs`(하루 기록)와 `study_sessions`(끝난 공부) 가운데 가장 이른 날짜를 읽습니다. 지금 운영 DB는 **2026-11-20** 이라 배너·포스터가 `2026.11.20 ~ 2026.12.02` 로 나옵니다(예전 `2000.01.01 ~`). 기록이 하나도 없을 때만 오늘 하루로 두고, 배너 날짜 줄에는 `아직 기록이 없어요` 라고 적습니다. **조회 자체는 예전처럼 그 이전까지 훑어서** 어떤 기록도 빠지지 않습니다(`ALL_TIME_QUERY_START`).
- **학기별** — 누르면 오늘 기준 학기(`2026년 2학기`)가 골라져 있고, `학기` 상자에서 지난 학기(`2026년 1학기`…)를 고를 수 있습니다. 목록은 **첫 기록이 있는 해부터 이번 학기까지**이고, 아직 시작하지 않은 학기는 넣지 않습니다.
- **연간** — 올해(`2026년 연간`)로 열리고 `연도` 상자에서 지난해를 고를 수 있습니다.
- 진행 중인 학기·올해는 **오늘까지만** 셉니다(12월 2일이면 `2026-09-01 ~ 2026-12-02`).
- 제목·파일명 — `2026년 2학기 명예의 전당` / `훈수학학원_2026년_2학기_랭킹.pdf`, `2026년 연간 명예의 전당` / `훈수학학원_2026년_연간_랭킹.pdf`. 기록이 없는 학기는 포스터에 `2026년 1학기에는 아직 기록이 없어요` 안내 한 장이 담깁니다. 포스터 입력 이름도 `monthLabel` → `periodLabel` 로 바꿨습니다.
- **360px** — 기간 버튼 여섯 개가 두 줄로 접히고(4+2), 학년 선택은 그 오른쪽 끝, 학기·연도 상자는 버튼 아래 한 줄에 따로 놓입니다. 가로 넘침 없음.

### 30-1. 검증 (2026-12-02)

- **단위 729건** 통과(+28 — 학기 판정 6건·학기/연간 범위 5건·기간 범위·이름 12건·선택 목록 5건), **화면 스모크 285건**(+2 — 기간 버튼 여섯 개·`학기별·연간으로도 볼 수 있어요` 안내), `npm run build` 통과(새 번들 `index-XLEUjMiv.js`).
- `node tools/check-wording.mjs dist` **23건** 그대로 통과.
- **실서비스** `https://sunogong.vercel.app` 360×780, `node tools/check-ranking-pdf.mjs https://sunogong.vercel.app /workspace/downloads/sunogong-ranking-period-prod` **57건 통과**:
  - 기간 버튼 여섯 개가 모두 보이고 360px 안(x 33~313)에 있음, 연간·학기 화면 가로 넘침 없음(360).
  - `전체 누적` — DB에서 읽은 첫 기록(`2026-11-20`)부터 오늘(`2026-12-02`)까지로 표시, 옛 `2000.01.01` 없음 → `훈수학학원_전체누적_랭킹.pdf`(303KB), 학년 `초등` → `…_전체누적_초등_랭킹.pdf`(285KB).
  - `학기별` — `2026년 2학기`(2026-09-01~2026-12-02)로 열리고 학기 상자에 `2026년 2학기`·`2026년 1학기` → `훈수학학원_2026년_2학기_랭킹.pdf`(308KB), 지난 학기 `2026년 1학기`(2026-03-01~2026-08-31, 기록 없음) → `훈수학학원_2026년_1학기_랭킹.pdf`(122KB, 안내문 한 장).
  - `연간` — `2026년 연간`(2026-01-01~2026-12-02) → `훈수학학원_2026년_연간_랭킹.pdf`(307KB).
  - `월 선택` — 달 입력칸이 버튼 아래 줄에 있고, `2026-10` 을 고르면 배너가 `2026년 10월` 로 바뀌며 `훈수학학원_2026년_10월_랭킹.pdf`(121KB, 기록 없음 안내) 가 나옴 — 달 입력칸을 옮겨도 그대로 동작.
  - 이번 달·지난달 PDF 도 그대로(289KB·316KB). 여덟 파일 모두 `%PDF-1.4` 로 시작하고 `/MediaBox [0 0 595.28 841.89]` A4 한 장, `%%EOF` 로 끝남.
- **PDF→PNG 로 눈으로 확인**(PyMuPDF, 110dpi): `2026년 2학기 명예의 전당`·`2026년 연간 명예의 전당`·`전체 누적 명예의 전당`(2026.11.20~2026.12.02)·`2026년 1학기에는 아직 기록이 없어요` 네 장 모두 한글·숫자·카드 6개·배너·각인이 깨지지 않고 A4 안에 들어갑니다. 스크린샷·PDF·PNG: `downloads/sunogong-ranking-period-prod/`.
- 회귀: `node tools/check-ranking-cards.mjs` **13건** 통과(기간 선택 6개·문제 수 카드 1개·공부시간 카드 3개·`이미지로 저장` 없음·학년 선택·가로 넘침 없음).
- **화면만 읽고 PDF 만 내려받았습니다** — 학생·기록·세션·숙제 제출을 만들지도 지우지도 않아 남는 데이터 0건입니다(`study_logs` 280건·`students` 57명 그대로, 최근 1시간 안에 고친 기록 0건).

## 31. 관리자 「숙제관리」·「질문함」 바로 드래곤볼 쏘기 — 훈출 화면 맞춤 (2026-12-04)

원장님 결정: **`훈출` 관리자(숙제관리·질문함)에 들어간 「바로 드래곤볼 쏘기」를 선오공 관리자에도 똑같이** 넣는다. `훈수학 (@hunsuhag4)` 님의 개인 비서가 보내 준 스크린샷 3장과 RPC 스펙을 기준으로 맞췄습니다.

**화면**
- **숙제관리** — 목록 위 노란 줄 `🐉 드래곤볼 쏘기 · 1인당 − 1 + 개 · 카드 오른쪽 «🐉 쏘기»를 누르면 그 학생에게 바로 쏘아요 · 1개마다 1~7성구가 랜덤으로 나와요`. 모든 숙제 카드(승인 대기·승인·반려·전체) 오른쪽에 세로 버튼 **`🐉 / N개 쏘기`** — 카드 본문을 누르면 예전처럼 검토 창이 열리고, 쏘기 버튼은 `stopPropagation` 으로 창을 열지 않습니다(카드 본문과 버튼을 형제 요소로 두어 버튼 안에 버튼이 겹치지 않게 했습니다).
- **질문함** — 같은 노란 줄(안내: `카드의 «🐉 쏘기»나 답변 창 안의 버튼을 누르면 질문을 쓴 학생에게 바로 쏘아요`) + 질문 카드 하단 알약 버튼 **`🐉 드래곤볼 N개 쏘기`** + 답변 달기 창 안 줄 **`🐉 이 학생에게 드래곤볼 · 개수 − 1 + 개 · 쏘기`**.
- 개수는 **1~99**(`normalizeGrantAmount`), 요청이 끝나기 전에는 그 화면의 쏘기 버튼이 모두 잠깁니다(연타로 두 번 지급되지 않게).
- 결과는 토스트 **`○○에게 드래곤볼 N개를 쐈어요 (3성구 · 5성구)`** — RPC 가 돌려준 **그 학생의 성구**(`awards[].stars` → 없으면 `stars`)를 그대로 씁니다. 답변 창 안에서 쏘아도 창은 닫히지 않고, 토스트는 `z-[70]` 로 올려 창 위에 보입니다.

**DB** — 새 표·함수는 없습니다. 기존 공용 RPC `grant_dragonballs(p_student_ids, p_amount, p_mode, p_note)` 재사용:
- 숙제관리: `p_student_ids [submission.student_id]`, `p_amount 1~99`, `p_mode 'single'`, `p_note '숙제관리'`
- 질문함: `p_student_ids [question.student_id]`, `p_amount 1~99`, `p_mode 'single'`, `p_note '질문함'`
- 코드: `src/admin/DragonballSend.tsx`(노란 줄·개수 조절·카드 버튼·답변 창 줄, `useDragonballSend` 훅), 문구는 `src/lib/dragonballSend.ts` 의 `panelSentText` · `grantedStars` · `sendStudentDragonballs`.

### 31-1. 검증 (2026-12-04)

- 단위 **750건** 통과(+9 — 결과 문구 5건·성구 고르기 4건), 화면 스모크 **307건**(+10 — 노란 줄·카드 버튼·알약·답변 창 줄·잠금 표시), `npm run build` 통과(새 번들 `index-CXvIlcst.js`).
- 실서비스 `https://sunogong.vercel.app` (1280×900 · 360×780) `node tools/check-dragonball-send-panels.mjs https://sunogong.vercel.app /workspace/downloads` — **36건 통과**(두 번 연속):
  - 숙제관리: 노란 줄이 목록 위에 있고, 🐉 버튼이 카드 오른쪽 끝(x 1121~1179), 카드 본문 → 검토 창, 쏘기 버튼은 창을 열지 않음, 개수 3 → `3개 쏘기` → 토스트 `zz드래곤볼검증에게 드래곤볼 3개를 쐈어요 (6성구 · 5성구 · 1성구)`, DB `dragonball_count 0 → 3`, 지급 이력 `3 · single · 숙제관리 · [6,5,1]`.
  - 질문함: 카드 하단 알약(1개 → 2개) → 토스트 → `3 → 5`, 이력 `2 · single · 질문함`; 답변 창 안 줄에서 쏘면 창은 그대로, `5 → 7`, 이력 `2 · single · 질문함`.
  - 360px: 숙제 카드 🐉 버튼(x 269~327, 높이 86px), 질문 카드 알약 버튼 모두 화면 안, 두 화면 가로 넘침 없음(`scrollWidth 360`).
- 스크린샷: `downloads/sunogong-homework-dragonball-bar-1280.png` · `-card-1280.png` · `-sent-1280.png`, `downloads/sunogong-questions-dragonball-bar-1280.png` · `-card-1280.png` · `-modal-1280.png` · `-modal-sent-1280.png`, `downloads/sunogong-homework-dragonball-360.png`, `downloads/sunogong-questions-dragonball-360.png` · `-card-360.png`.
- 검증용 학생·숙제 제출·질문·사진·지급 이력은 끝나고 지워 **남은 데이터 0건**, 실제 학생의 드래곤볼·지급 이력은 건드리지 않았습니다.

## 32. 랭킹 「연속 공부」를 둘로 나눔 — 연속 학원 공부(평일만) · 연속 숙제 공부(모든 요일) (2026-12-04)

원장님 지시: **"선오공 연속공부랭킹말야 연속학원공부는 주말제외하고 평일로한 집계하고. 연속숙제공부는 그냥 모든요일로 따로 집계해줘"**. 기존에는 하루 기록이 있기만 하면(학원이든 숙제든) 모든 요일을 이어 세는 `연속 공부 TOP3` 한 카드였다.

**집계** (`src/lib/stats.ts`)
- `longestStreakInRange(dates, start, end, { weekdaysOnly })` · `longestStreakAllTime(dates, { weekdaysOnly })` — `weekdaysOnly` 면 **토·일은 세지도, 끊지도 않는다**. 금요일 다음 월요일이 그대로 이어지고, 주말에 남긴 학원 기록은 연속 일수에 들어가지 않는다. 주말만 있으면 0일.
- `scopedDates(byDate, scope)` — 그 구분(🏫 학원 / 🏠 숙제)으로 기록한 날짜만 골라 준다(`hasScopedLog` 와 같은 규칙: 종류 값이 없는 예전 기록·합계만 고친 기록은 학원 공부). `scopedDays` 도 이 함수를 쓴다.
- 두 랭킹: **`academyStreakRanking`** = 🏫 학원 공부 날짜 · **평일만**, **`homeworkStreakRanking`** = 🏠 숙제 공부 날짜 · **모든 요일**. 기간은 예전과 같다 — 이번 달·지난달·월 선택·학기별·연간은 **기간 내 최장**, 전체 누적은 **역대 최장**. 동점이면 그 구분의 기록 일수가 많은 학생 먼저.

**화면** (`src/admin/RankingPanel.tsx`)
- 카드 두 개로 나눴다(옛 통합 `연속 공부 TOP3` 는 없앰).
  - `🔥 연속 학원 공부 TOP3` — 부제 `기간 내 최장 · 평일만`(전체 누적은 `역대 최장 · 평일만`), 안내 줄 `🏫 학원 공부한 평일(월~금)만 세요 · 주말은 빼고, 금요일 다음 월요일도 이어져요`.
  - `🔥 연속 숙제 공부 TOP3` — 부제 `기간 내 최장 · 모든 요일`(전체 누적은 `역대 최장 · 모든 요일`), 안내 줄 `🏠 숙제 공부한 날을 토·일 포함 모든 요일로 세요`.
  - 기록이 없을 때의 빈 칸 문구도 `아직 학원 공부 기록이 없어요` / `아직 숙제 공부 기록이 없어요` 로 나눴다.
- 카드 순서: `연속 학원 공부 → 연속 숙제 공부 → 전체 공부시간 → 🏫 학원 공부 → 🏠 숙제 공부 → 🐉 드래곤볼 → 🏠 숙제 공부 문제 수`.
- 기간 설명에 `연속은 🔥 연속 학원 공부(평일만 · 주말 제외) / 🔥 연속 숙제 공부(모든 요일) 두 가지로 따로 뽑아요.` 를 넣었고, `전체 누적` 배너의 괄호는 `(연속은 역대 최장)` 으로 바꿨다.
- 학생 화면에는 랭킹 화면이 없다(관리자 전용) — 학생 쪽은 손대지 않았다.

**포스터 PDF** (`src/lib/rankingPoster.ts`)
- 연속 카드가 둘이 되어 모두 7장이 되므로, A4 2열 4줄을 비우지 않도록 맨 아래에 **`📌 연속 일수 세는 법`** 안내 칸(글)을 넣어 **카드 8장**으로 맞췄다 — 벽에 붙인 포스터만 보고도 두 연속의 차이를 알 수 있게.
  - `PosterSection.lines`(글 칸)를 새로 받아 `drawSectionCard` 가 `entries` 대신 글을 그린다. `wrapText` 는 글자 단위로 폭을 재되 **마침표·쉼표는 줄 첫 칸에 오지 않게** 붙인다.
  - 안내 글에는 이모지를 넣지 않는다(11px 글씨에서 기기·글씨체에 따라 깨져 보였다) — `🔥` 는 카드 제목에만.
- 덧붙여 `posterRowPlan` 의 `…외 N명` 이 **실제로 싣지 못한 사람 수보다 하나 적게** 세던 것을 고쳤다(`count - maxRows` → `count - shown`). 예: 20명 동점이면 6명을 싣고 `…외 16명`(예전엔 15명이라 한 명이 사라져 보였다).

**DB** — 바뀐 것 없습니다. 연속은 브라우저에서 기록으로만 계산하므로 **표·RPC·뷰·마이그레이션 없음**, DB 는 읽기만 했습니다.

### 32-1. 검증 (2026-12-04)

- `npm run build`(타입 오류 0), `npx tsc -b --force` 통과. 단위 **767건**(+17 — 평일 연속 8건: 금→월 이어짐·주말 기록은 안 세고 안 끊김·주중 빠지면 끊김·기간 밖 제외·역대 평일 연속·주말만이면 0, 구분별 날짜 3건, 두 연속 실제값 2건, 포스터 `…외 N명` 2건 등), 화면 스모크 **308건**(+1 — 랭킹 기간 설명에 두 연속).
- 실서비스 `https://sunogong.vercel.app` (새 번들 `index-BLwe8GmH.js`, 360×780·1280×900) `node tools/check-ranking-cards.mjs https://sunogong.vercel.app /workspace/downloads` — **28건 통과**(skip 1):
  - 연속 카드가 정확히 두 개(`🔥 연속 학원 공부 TOP3`·`🔥 연속 숙제 공부 TOP3`), 옛 통합 `연속 공부 TOP3` 없음, 두 부제(`평일만`·`모든 요일`)와 안내 줄 그대로, 공부시간 카드 3개·드래곤볼·숙제 문제 수 카드 그대로, 360px 가로 넘침 없음.
  - **카드에 뜬 값을 Supabase 기록으로 따로 계산한 값과 대조** — 이번 달(2026-12-01~04) 연속 학원 `4일` 20명 / 연속 숙제 `박동하·이지빈 1일`, 지난달(2026-11) 연속 학원 `양선우·유신·유이레 7일` / 연속 숙제 `안수빈·박동하 2일` 외, 전체 누적 연속 학원 `11일` — 화면과 기대값이 **이름·값 모두 일치**.
  - 지난달에는 주말 학원 기록이 6건 있어 **같은 달을 「모든 요일」로 세면 7일이 6·5·5일**이 된다 — 화면 값이 `평일만` 쪽과 같고 `모든 요일` 쪽과 다름을 따로 확인(전체 누적도 `11일` vs `6·5·5…`).
  - 이번 달은 아직 주말이 없어(12/1~4) 두 값이 같아 그 한 건만 skip.
- `node tools/check-ranking-pdf.mjs https://sunogong.vercel.app /workspace/downloads` — **57건 통과**(이번 달·지난달·월 선택·학기별·연간·학년별 PDF, A4 한 장, 파일 이름·안내 문구, 360px 넘침 없음). PDF 를 PNG 로 그려 눈으로 확인 — 두 연속 카드가 한 줄에 나오고, `📌 연속 일수 세는 법` 칸의 두 줄이 잘리지 않으며, 11월(`…외 11명`)·12월(`…외 16명`) 포스터 모두 카드 8장이 A4 안에 들어간다.
- 스크린샷(`downloads/`): `sunogong-ranking-streak-cards-1280.png` · `-360.png`(두 연속 카드), `sunogong-ranking-streak-360.png`(랭킹 전체), `sunogong-ranking-poster-2026-12.png` · `-2026-11.png`(포스터 그림), `훈수학학원_2026년_12월_랭킹.pdf` · `훈수학학원_2026년_11월_랭킹.pdf`(포스터 PDF).
- 참고: `node tools/check-admin-calendar.mjs` 는 이번 달에 **기록이 하나도 없는 날이 없어**(모든 학생이 매일 기록) 검증용 학생을 만든 직후 `검증할 빈 날짜를 찾지 못했어요` 로 멈춘다. 이번 변경과 무관한 데이터 조건이며, 그때 남은 검증용 학생(이번 실행 2명 + 이전에 남아 있던 2명)은 지워 **학생 57명·기록 361건** 그대로임을 확인했다.
- 남은 것: 12월 초처럼 **모든 학생이 같은 일수로 동점**이면 카드에 20명이 모두 1위로 나와 화면이 길어진다(예전 통합 연속 카드도 같았다). 필요하면 포스터처럼 `…외 N명` 으로 접는 방식을 화면에도 넣을 수 있다.

## 33. 아이폰 HEIC 사진 — 올릴 때 JPEG 로 바꾸고, 이미 올라간 .heic 도 화면에 (2026-12-06)

원장님 지시: **"선오공에서 heic 사진 자동변환 및 기존사진 표시 수정해줘"**. 아이폰으로 낸 숙제 사진(`.heic`/`.heif`)이 안드로이드 크롬·데스크톱 크롬 관리자 화면에서 엑박으로 보였다. 원인은 두 가지 — ① 올릴 때 브라우저가 HEIC 를 열지 못하면 `prepareQuestionImage` 가 **원본을 그대로** Storage 에 올렸고, ② 이미 올라간 `.heic` 을 `<img src>` 로만 그렸다(크롬은 HEIC 를 못 그림).

**올리기** (`src/lib/imageCompress.ts` · `src/lib/heic.ts`)
- `prepareQuestionImage` 가 사진을 열지 못하면(아이폰 HEIC 등) `heic2any` 로 **JPEG 로 바꿔 한 번 더** 연다. 그 뒤에는 예전과 같은 압축(긴 변 1200px · JPEG 0.72, 질문은 1400px·0.82)이라 올라가는 파일은 `.jpg`(장당 60~150KB)다.
- 사파리는 HEIC 를 직접 열 수 있어 변환을 건너뛰고 곧장 줄인다(아이폰 학생은 1.3MB 짜리 heic2any 를 받지 않는다).
- `heic2any` 는 **HEIC 를 실제로 만났을 때만** `import('heic2any')` 로 내려받는다 — 빌드에서 따로 떨어진 조각(`assets/heic2any-*.js`, gzip 341KB)이고 JPG·PNG 만 쓰는 학생에게는 전송되지 않는다.
- libheif 디코딩은 메모리를 크게 써서 **한 번에 한 장씩** 차례로 바꾼다(여러 장을 동시에 풀지 않는다).
- 관리자 답변의 해설지 사진도 HEIC 면 JPEG 으로 바꿔 올린다(`answerQuestion`).

**보기** (`src/lib/heic.ts` · `src/components/PhotoImage.tsx`)
- `.heic`/`.heif` 경로·서명 URL 은 `fetch` → `heic2any` → 캔버스로 긴 변 1600px JPEG → **Blob URL** 로 그린다. 바꾸는 동안은 `사진을 여는 중…`, 바꾸지 못하면 원본 주소로 한 번 걸어 본다(사파리는 원본도 그릴 수 있다).
- Blob URL 은 화면이 닫히면 `URL.revokeObjectURL` 로 돌려준다. 바꾼 사진(Blob)은 최근 24장까지 기억해 두어 창을 닫았다 열어도 다시 풀지 않는다.
- 적용한 곳: 관리자 **숙제관리** 사진 칸·**질문함** 문제 사진·풀이 사진·답변 작성 창, **PhotoPager**(좌우로 넘겨도 그때그때 변환), **ImageViewer**(크게 보기), 학생 문제함·질문방·숙제 사진 고르기 미리보기.
- 이미 Storage 에 올라간 유이레 학생 2026-12-06 사진 4장은 **파일을 건드리지 않고** 화면에서 바로 보인다(그대로 `.heic` 로 남아 있다 — 지우거나 다시 올리지 않았다).

**화면 문구** — 바뀐 것 없습니다. 새 안내는 「사진을 여는 중…」 하나뿐이다.

### 33-1. 검증 (2026-12-06)

- `npm run build`(타입 오류 0) · `npm run typecheck` 통과. 단위 **780건**(+13 — HEIC 판별: `.heic`/`.heif`/대문자/서명 URL 의 `?token`/`heic` 만 든 JPG 이름/빈 값, MIME `image/heic`·`image/heif`·`image/heic-sequence`·MIME 이 비어도 확장자로·JPG 는 아님), 화면 스모크 **전 화면 렌더** 통과.
- 브라우저에서 실제 유이레 학생 사진(573KB `.heic`)으로 올리기 준비를 돌려 확인 — **JPEG 63KB · 554×1200 · 2.2초**(첫 변환, 조각 내려받기 포함), 흰 화면이 아닌 실제 그림. 일반 JPEG(3000×2000)는 예전 그대로 1200×800 으로 줄어든다.
- 실서비스 `https://sunogong.vercel.app` (새 번들 `index-D5lsIF7g.js`, 1280×1000) `node tools/check-heic-photo.mjs https://sunogong.vercel.app /workspace/screenshots` — **7건 통과**:
  - 2026-12-06 유이레 제출(사진 4장, 모두 `.heic`)을 관리자 숙제관리에서 열어 **4장 모두 실제 픽셀로 그려짐**(739×1600, `blob:` 주소 = JPEG 로 바꾼 것), `assets/heic2any-DnbJVgvU.js` 를 실제로 내려받음, 화면 오류 0.
  - 크게 보기(PhotoPager)에서 **1번·2번 사진 모두** 그려진다.
- 스크린샷: `screenshots/sunogong-heic-fix-modal.png`(관리자 모달 사진 4장) · `screenshots/sunogong-heic-fix-pager.png`(크게 보기 1/4).
- DB·Storage 는 **읽기만** 했습니다(제출 확인 창을 열어 서명 URL 만 만들었다). 승인·반려·사진 변경 없음.
- 남은 것: 이미 올라간 `.heic` 파일은 Storage 에 그대로 있다(볼 때마다 브라우저에서 변환). 사진이 아주 많아지면 한 번에 JPEG 으로 바꿔 다시 올리는 정리 작업을 따로 할 수 있다 — 지금은 4장뿐이라 그대로 두었다.

## 34. 📱 문제 수를 적다가 앱이 튕기던 문제 — 창이 떠 있으면 뒤로가기는 창부터 닫는다 (2026-12-07)

원장님 제보: **"선오공 문제수 적는데 튕겼다 그런 애 있어 한 번 점검 돌려줘"** → 이어서 **"은서가 튕겼었단"**(강은서 · 중1 · 코드 `7296`).

**원인** — 학생 화면(`StudentApp`)의 안드로이드 뒤로가기 처리가 **창(모달)이 떠 있는지 보지 않았다.**
- 문제 수 입력 창이 떠 있어도 첫 뒤로가기는 `뒤로가기 한 번 더 누르면 종료됩니다` 안내만 띄우고, **2초 안에 한 번 더 누르면 4자리 코드 화면으로 나갔다**(저장된 학생까지 지움) — 적던 숫자와 창이 그대로 사라진다.
- 안내 토스트는 화면 아래(`bottom-24`)라 키패드 창에 가려 **아이가 그 안내를 보지 못하고 한 번 더 누르기 쉽다.**
- 실서비스(수정 전 번들 `index-D5lsIF7g.js`, 360×780 안드로이드 크롬)에서 그대로 재현: `오늘 학원 공부 문제 수` 창에 `123` 을 누른 뒤 뒤로가기 2번 → 코드 화면. 화면 오류(pageerror·콘솔)는 0 — **그래서 DB에도 아무 흔적이 남지 않는다**(학생이 "문제 수가 안 들어간다"고 말할 수 있는 상태).

**고침** (`src/lib/modalStack.ts` 새 파일 · `src/components/Modal.tsx` · `src/student/StudentApp.tsx`)
- 떠 있는 창 목록을 두고, `Modal` 이 열릴 때 자기 닫기 함수를 등록/해제한다.
- `StudentApp` 의 `popstate` 처리는 **창이 떠 있으면 앱을 끄지 않고 마지막에 뜬 창부터 닫는다**(숙제 제출 창 위의 사진 0장 확인 창처럼 겹쳐 있으면 위에서부터). 창을 닫을 때 종료 안내·2초 카운트도 함께 초기화한다.
- 창이 없을 때의 뒤로가기(한 번 → 안내, 두 번 → 코드 화면 종료)는 **예전과 똑같다**.
- 이 한 곳으로 학생 화면의 모든 창이 같이 고쳐진다 — 오늘 학원 공부 `✏️ 문제 수 수정`, 타이머 `오늘 푼 문제 수`·`숙제 공부 제출`·사진 0장 확인, `지난 숙제 공부 제출`, 질문하기·질문방, 드래곤볼·교환권, 사진 크게 보기·앱 안 카메라.
- 곁들여: 수정 창이 지금 기록 `0` 을 `0` 으로 채워 열리므로 `123` 을 누르면 `0123` 으로 보이던 것을, **0 다음 숫자를 누르면 앞의 0 을 지우게** 했다(`appendProblemDigit`, 999 상한 규칙은 그대로).

**강은서 학생 데이터 확인 (읽기 전용, 고치거나 지우지 않음)**
- 오늘(12/07): 훈출 등원으로 열린 학원 세션 1건(16:11:54 시작, 진행 중)뿐이고 `study_logs`·`homework_submissions`·초안은 0건 — 오늘은 아무것도 저장되지 않았다(위처럼 튕기면 기록이 남지 않는다).
- 마지막 사용은 12/06 저녁. 그때 문제 수가 날아간 흔적이 남아 있다:
  - 18:05:13→18:05:42(29초) 숙제, 0분·0문제로 기록 없음
  - 18:08:38→18:16:07(7분) 숙제 → 제출은 19:22:55에야, 사진 0장·**문제 수 없음**(선생님이 문항 반려)
  - 19:23:15→19:42:48(19분) 숙제 → 19:44:29 제출, 사진 2장·**문제 수 0**
  - 19:47:36→19:47:39(3초) 숙제 → 바로 제출, 사진 1장·**문제 수 57**
  → 제출 창을 열었다가 중간에 나갔다 다시 들어오기를 반복한 모양이고, 그 사이 문제 수가 0·없음으로 남았다. 사진도 19:46·19:47에 올라간 것이 19:44:29·19:47:39로 적힌 제출 줄에 붙어 있어(초안 저장이 제출 뒤에 덧붙는 구조) 창과 제출 상태가 어긋난 흔적이 확인된다.

### 34-1. 검증 (2026-12-07)

- `npm run build`(타입 오류 0) · `npm run typecheck` 통과. 단위 **796건**(+18 — 창 목록: 마지막 창부터 닫기·스스로 닫힌 창은 목록에서 빠짐·닫다 오류가 나도 계속·겹겹이 닫기 등 17건, 0 다음 숫자 1건), 화면 스모크 **308건** 통과.
- 새 점검 `node tools/check-modal-back.mjs [url|local] [스크린샷 폴더]` — 로컬 `dist` 와 실서비스 `https://sunogong.vercel.app`(새 번들 `index-AtsiV8jC.js`)에서 **18건 전부 통과**:
  - `✏️ 문제 수 수정` 창에 123 입력 → 뒤로가기 한 번: **창만 닫히고 홈 그대로**, 종료 안내 없음
  - 창에서 뒤로가기 두 번: 앱은 아직 안 나가고 두 번째에 종료 안내(홈 규칙 그대로) → 한 번 더 누르면 코드 화면 종료
  - 숙제 제출 창: 뒤로가기 한 번에 **창만 닫히고 타이머 화면 그대로**, 세션은 서버에 살아 있음(paused)
  - 360px 가로 넘침 없음, 화면 오류 0
  - **수정 전 배포본에서는 같은 점검이 3건 실패**(창이 안 닫히고 종료 안내가 뜸) → 재현·회귀 확인용으로 그대로 둔다.
- 회귀(실서비스, 모두 통과): `check-student-exit.mjs` **24건**(홈·타이머 두 번 종료, 질문하기·질문방 뒤로가기), `check-pending-problems.mjs`(학원 대기 창 없음·숙제 대기 창), `check-problems-edit-ui.mjs`(0~999 상한·수정 저장·홈 반영).
- 스크린샷(`screenshots/`): `sunogong-modal-back-1-before.png`(창에 123 — 앞의 0 없이) · `sunogong-modal-back-2-closed.png`(뒤로가기 한 번 → 홈) · `sunogong-modal-back-3-timer.png`(숙제 제출 창 닫힌 타이머).
- 검증용 학생·기록·세션·제출은 모두 지워 **남은 데이터 0건**(학생 58명·오늘 세션 44건·기록 21건은 실제 사용분 그대로, `ZZ·검증` 이름 0건).
- 남은 것: 앱이 메모리 부족으로 **스스로 새로고침(튕김)** 되는 경우는 숙제 사진·문제 수 초안(`save_homework_draft`)이 이어받지만, 홈의 학원 문제 수 수정 창은 입력값을 서버에 저장하지 않아 새로고침되면 다시 눌러야 한다(지금 기록 값으로 다시 열림). 필요하면 이 창도 초안을 남길 수 있다.

## 35. 🤖 과정 선택 + Claude Haiku 5.5 AI 질문 답변 (2026-12-07)

원장님 지시: **「선오공에 과정 선택 + AI 질문 답변 기능 넣자」** — 질문할 때 학기/과정(예: 중1-2)을 고르고, **🤖 AI에게 물어보기**를 누르면 **Claude Haiku 5.5**(`claude-haiku-5-5`)가 그 과정 범위 안에서만 단계별 풀이를 써 주게. 훈출(hoonmath-app)은 건드리지 않고 선오공 단독으로.

### 35-1. API 키 확인 (가장 먼저)
- 전달받은 `sk-ant-usr-…` 키로 `POST https://api.anthropic.com/v1/messages` `{"model":"claude-haiku-5-5","max_tokens":16}` → **HTTP 200**, `Hi there! How can I help you today?` 응답. 모델 `claude-haiku-5-5` 그대로 사용 가능(폴백 `claude-haiku-4-5` 필요 없었음).
- 키는 **Vercel 프로젝트 `sunogong` 의 Production 환경변수 `ANTHROPIC_API_KEY`(Secret)** 로만 등록했다. 저장소·브라우저 번들(`VITE_*`)·README 어디에도 키 원문이 없다(`grep sk-ant-` 0건).

### 35-2. DB — 기존 계약을 깨지 않고 칸 다섯 개만 추가
`supabase/migrate-2026-12-07-ai-answer.sql` (운영 DB `qdzlenhmhszdsnygslhp` 에 실행 완료 · `schema.sql` 도 같은 내용으로 갱신)
- `curriculum text` · `ai_answer text` · `ai_answered_at timestamptz` · `ai_model text` · `ai_started_at timestamptz` — 전부 nullable 이라 **훈출의 `study_questions` 읽기/쓰기·`set_question_room` RPC 계약은 그대로**다.
- 제약: `study_questions_curriculum_len`(1~40자) · `study_questions_ai_answer_len`(≤8,000자). 인덱스: `study_questions_ai_day_idx (student_id, ai_answered_at desc)` — 학생 1일 한도 셀 때.
- `ai_started_at` 은 **중복 호출 잠금**: 풀이를 만드는 동안 값이 있고(90초 지나면 풀림), 저장하면 지운다. 같은 질문을 두 창에서 눌러도 API 는 한 번만 부른다.

### 35-3. 화면
- **과정 고르기** (`src/lib/curriculum.ts` · `src/student/CoursePicker.tsx`): 초등 12 · 중등 6 · 고등 7 = **25개 과정**(초1-1~초6-2, 중1-1~중3-2, 공통수학1·2, 대수, 미적분1·2, 확률과 통계, 기하). 초·중·고 탭 + 과정 칩.
  - 학생 학년·지금 학기로 기본 과정을 미리 골라 둔다(3~8월 1학기, 9~2월 2학기 / 고1 공통수학1·2, 고2 대수·미적분1, 고3 미적분2·확률과 통계). 예: 중1 · 12월 → **중1-2**. 선행·복습 학생은 탭을 옮겨 톡 바꾼다.
  - 질문을 올릴 때 `curriculum` 이 함께 저장된다(훈출 DB 에도 남는다).
- **🤖 AI에게 물어보기** (`src/student/AiAnswerBlock.tsx`): 질문 카드마다, 그리고 **올린 직후 그 자리**(타이머 화면 질문 창 포함)에 버튼이 있다. 누르면 "풀이를 쓰고 있어요…" → 받은 풀이를 파란 칸(`AI 선오공이의 풀이`)으로 보여 준다. 받은 풀이는 아래 「내 질문」 카드에도 바로 나타난다.
- **안내 문구**: 「AI 답변은 틀릴 수 있으니 참고용으로만 쓰세요.」를 질문 폼·버튼 밑·받은 풀이 밑에 항상 보여 준다.
- **선생님 답변은 그대로**: `👨‍🏫 선생님께 올리기`(질문 올리기)와 선생님 답변(선오공이) 칸이 먼저 보이고, AI 풀이는 그 아래 다른 칸이다. 관리자 질문함에서도 카드에 과정 배지와 「🤖 AI 선오공이 풀이 (학생이 참고했어요)」가 함께 보인다(답변 달기·수정은 예전 그대로).
- 모달/뒤로가기 스택·IME 한글 입력·360px 레이아웃은 그대로 두었다(새 화면 없이 기존 질문 화면 안에만 붙였다).

### 35-4. 서버 — `api/ask-ai.ts` (Vercel 서버리스, POST)
1. `{questionId}` 검증(uuid) → `study_questions` 읽기 → **`ai_answer` 가 이미 있으면 그대로 돌려준다(캐시, API 재호출 없음)**.
2. **하루 한도 30개**(학생별, 한국 시간 0시 기준) · 90초 잠금(`ai_started_at`)으로 동시 호출 방어.
3. 비공개 버킷 `question-images` 의 **서명 주소를 서버에서 만들어** 사진을 받아 온다(브라우저가 준 URL 을 믿지 않는다).
4. Claude Haiku 5.5 에 **문제 사진 + 한 줄 메모 + 고른 과정**과 함께 지침을 보낸다:
   - `[이 학생이 배운 범위]` / `[절대 쓰면 안 되는 것]` — 과정별 표(중1-2 → 연립일차방정식·이차방정식·피타고라스·삼각비·미적분 등 금지)
   - 구하는 것 → 1단계·2단계(왜 그런지 한 줄) → 답 → 스스로 확인 · 사진이 안 보이면 다시 찍어 달라 · 확실치 않으면 표시 · 이모지·별표 금지 · 1,200자 안쪽
5. 풀이를 `ai_answer·ai_answered_at·ai_model·curriculum` 에 저장하고 돌려준다. 오류는 학생이 읽는 한국어(준비 중·잠깐 붐빔·사진을 읽을 수 없음·하루 한도…)로.
- ⚠️ Vercel 은 `api/` 함수를 파일 단위로만 올려서 `import '../src/lib/...'` 가 실행 때 `ERR_MODULE_NOT_FOUND` 로 죽는다(첫 배포에서 확인). 그래서 **`api/ask-ai.ts` 는 import 없이 자기 안에 과정 목록·범위·프롬프트를 둔다.** 앱 쪽(`src/lib/curriculum.ts`·`src/lib/aiAnswer.ts`)과 어긋나지 않았는지는 단위 테스트 「AI: 서버와 앱의 과정 목록이 같다」가 파일을 읽어 대조한다.

### 35-5. 검증 (2026-12-07)
- `npm run typecheck` · `npm run build` 통과. 단위 **866건**(+70 — 과정 기본값·학기 경계·묶음·저장 검증·과정별 범위 / AI 프롬프트·오류 말·한국 하루 시작·별표 제거·서버↔앱 과정 목록 대조), 화면 스모크 **327건**(+19 — 과정 고르기·AI 버튼·받은 풀이·안내 문구).
- 실서비스 `https://sunogong.vercel.app` (**커밋 `3c3ead2`**, 360×780 안드로이드 크롬) — `node tools/check-ai-answer.mjs` **29건 전부 통과**:
  - 중1 학생 기본 과정 **중1-2** 가 미리 골라져 있고, 초·중·고 탭과 칩으로 **중2-1** 로 바꿨다가 되돌아온다
  - 문제 사진(`2x + 3 = 11`) + 메모로 질문 → 과정 `중1-2` 저장 → 🤖 버튼 → **448자 풀이가 화면에** 나오고 「틀릴 수 있으니 참고용」 안내가 함께 보인다 · 아래 카드에도 바로 보인다
  - DB `ai_answer`(381자)·`ai_answered_at`·`ai_model='claude-haiku-5-5'` 저장, **다시 부르면 `cached:true` 로 같은 시각의 풀이**(재과금 없음), 새로고침해도 그대로 · 360px 가로 넘침 없음 · 관리자 질문함에서도 과정·AI 풀이가 보이고 `답변 달기` 그대로
  - 검증용 학생·질문·사진 **0건** 정리 확인
- 과정 범위 확인 `node tools/check-ai-scope.mjs` **2건 통과**:
  - 중1-2 에게 연립방정식 문제 → **연립방정식으로 풀지 않고** "연립일차방정식 풀이법을 배워야 정식으로 풀 수 있어요" 라며 중1 과정(값 넣어 확인)으로 풀이
  - 초3-2 에게 `3x + 4 = 19` → **문자 대신 □**로, 덧셈·곱셈을 거꾸로 되돌리는 셈으로 풀이("아직 배우지 않은 방정식 방법 대신")
- 곁들여 고친 것 (같은 날): ① 과정이 안 적힌 **예전 질문**은 학생 학년·학기로 기본 과정을 정한다(초4 학생이 과정 없이 올린 질문 → `초4-2` 로 저장되는 것 확인) ② 초등 과정이면 문자 대신 **□** 로 설명하라고 지침에 넣었다 ③ AI 가 섞어 쓰는 `**굵게**`·`##` 같은 마크다운 기호는 저장 전에 지운다(아이 화면에 별표가 보이지 않게).
- 점검 스크립트의 문제 사진은 `tools/fixtures/`(`ai-problem.png`·`scope-middle.png`·`scope-elementary.png`)에 함께 두었다.
- 스크린샷: `downloads/sunogong-ai-course-360.png`(과정 고르기) · `downloads/sunogong-ai-answer-360.png`(AI 풀이·안내·카드) · `downloads/sunogong-ai-posted-360.png` · `downloads/sunogong-ai-admin-1024.png`(관리자)
- 남은 것 / 알아 둘 것
  - 모델은 같은 문제라도 표현이 조금씩 달라진다(예: `3x` 를 "3번 곱한" 으로 쓴 적이 한 번 있음 — 답은 맞았지만 문장이 어색하다). 지침을 더 조여야 하면 시스템 프롬프트 8번 뒤에 문장 규칙을 붙이면 된다.
  - 학생 1일 30개·한 번에 60초(Vercel Hobby 상한)로 묶어 두었다. 두 값을 바꾸려면 `api/ask-ai.ts` 의 `DAILY_LIMIT`, `config.maxDuration`.
  - AI 풀이도 질문 정리(답변 7일 뒤)와 함께 사라진다(같은 줄).

---

## 36. 🔧 AI 풀이 끊김 수정 + 관리자 「✅ AI 답변으로 완료」 (2026-12-07)

원장님 제보 두 가지: **① 답변 시간이 길어지면 풀이 적다가 중단된다**(사다리꼴 문제에서 `…같은 이름의 E가 AC 위에도 있` 에서 끊김) **② AI가 해준 답변을 관리자가 볼 수 없고, 맞으면 그대로 답변 완료시킬 수 있으면 좋겠다**.

### 36-1. 왜 끊겼나 — `max_tokens` 1,600 에서 잘린 글을 그대로 저장
- `api/ask-ai.ts` 가 `MAX_TOKENS = 1600` 으로 부르고 응답의 `stop_reason` 을 보지 않았다. Haiku 가 한도에서 멈추면 **문장 중간에서 끊긴 글이 그대로 `ai_answer` 에 저장**됐다(서버는 성공으로 응답).
- 프롬프트는 "1,200자 안쪽"을 요구했지만 도형·서술형 풀이는 그보다 길어지기 쉽고, 모델이 중간에 "먼저 확인할 점" 같은 설명을 덧붙이면 1,600토큰을 먼저 다 썼다.
- 시간 제한은 문제가 아니었다 — 실서비스에서 3문제짜리 긴 풀이도 **15초**에 끝났다(`config.maxDuration = 60`).

### 36-2. 고친 것 (`api/ask-ai.ts` · `src/lib/aiAnswer.ts`)
- **`MAX_TOKENS` 1,600 → 4,096** (지침 1,500자의 두 배 이상).
- 응답의 **`stop_reason` 을 본다**. `max_tokens` 로 끊기면 **끊긴 글을 assistant 로 되돌려 주고 이어서 쓰게** 한다(`MAX_CONTINUATIONS = 1`, 과금은 입력 토큰만 조금 늘어난다).
- 이어 써도 또 끊기면 **잘린 글을 저장하지 않는다** — `ai_truncated`("풀이가 길어 끝까지 쓰지 못했어요. 잠시 뒤 다시 시도해 주세요.")로 응답하고 잠금(`ai_started_at`)을 풀어 바로 다시 시도할 수 있게 한다.
- 지침 7번을 "3~5단계로 간단히, 1,500자 안쪽"으로 바꾸고 **10번 "답과 스스로 확인까지 다 쓰고 문장을 중간에 끊지 않는다"** 를 더했다(앱·서버 두 프롬프트 같은 내용).
- 단위 테스트가 서버 소스를 읽어 **`MAX_TOKENS = 4096`·`stop_reason`·이어쓰기·`ai_truncated`·끊지 않기 지침**을 대조한다.

### 36-3. 관리자가 AI 답변을 읽고, 그대로 답변 완료 (`src/admin/AiAnswerBox.tsx` · `QuestionsPanel.tsx` · `lib/questions.ts`)
- **`🤖 AI 선오공이 풀이` 칸**이 `line-clamp-4` 로 네 줄에서 잘려 `···` 로 끝나던 것을 새 컴포넌트 `AiAnswerBox` 로 바꿨다.
  - **기본 펼침**. 길면 칸 안에서 최대 420px **스크롤**해서 끝까지 읽고, 「접기」로 카드를 짧게 볼 수 있다(240자·4줄 이하면 접기 버튼 없음).
  - `data-ai-box`·`data-ai-expanded`·`data-ai-chars`·`data-ai-text`·`data-ai-toggle` 로 점검 스크립트가 전문·글자 수를 대조한다.
- 답변 대기 + `ai_answer` 가 있는 카드에 **`✅ AI 답변으로 완료`** 버튼(`data-ai-complete`). 누르면 **확인 창**이 AI 풀이 전문과 함께 뜨고, 「답변 완료」를 누르면 `completeWithAiAnswer()` 가 `answer = ai_answer`·`answered_at`·`answered_by='선오공이'`·`student_read_at=null` 로 저장한다.
  - **친구들의 질문방에는 올리지 않는다**(`room_published` 그대로). 공개하려면 「답변 수정」에서 제목·공개를 켠다 — 확인 창에도 그렇게 안내한다.
  - 이미 답변을 단 질문·AI 풀이가 없는 질문에는 버튼이 없다(`canCompleteWithAi`).
- **학생 화면 중복 방지**: 선생님 답변이 AI 풀이와 같은 글이면 AI 칸을 또 그리지 않고 「🤖 이 풀이는 AI가 쓰고 선생님이 확인해서 답변으로 보냈어요」 한 줄만 남긴다(`data-ai-answer-adopted`).
- **DB 한도**: `study_questions.answer` 가 2,000자 제한이라 긴 AI 풀이(최대 8,000자)를 옮겨 담을 수 없었다 → `supabase/migrate-2026-12-07-answer-8000.sql` 로 **8,000자**로 넓혔다(운영 DB 적용 완료, `schema.sql` 도 같은 값). 앱의 `QUESTION_ANSWER_MAX` 도 8,000. 한도만 넓히므로 앱·훈출이 쓰던 값은 그대로 유효하다.

### 36-4. 검증 (2026-12-07, 커밋 `bb66344`)
- `npm run typecheck` · `npm run build` 통과. 단위 **879건**(+13 — 완료 가능 조건 6·답변 한도=AI 한도·서버 4,096/stop_reason/이어쓰기/저장 안 함/끊지 않기 지침), 화면 스모크 **334건**(+7 — 관리자 칸 기본 펼침·끝까지 보임·접기 버튼·완료된 풀이 중복 없음).
- 실서비스 `https://sunogong.vercel.app`(새 번들 `index-BLsFxYQV.js`, 360×780 학생 / 1024×900 관리자) — 새 점검 `node tools/check-ai-complete.mjs` **44건 전부 통과**:
  1. 중2 학생(기본 과정 중2-2)이 **사다리꼴 EF 문제**(`tools/fixtures/ai-geometry.png`)로 질문 → 🤖 풀이가 **15~20초**에 나오고 `답: 4 cm`·`스스로 확인:`까지 **완결**(542~753자, 끊긴 표시 없음) · 화면 글자 수 = DB 길이
  2. 관리자 카드: AI 칸 **기본 펼침**(`data-ai-expanded=on`)·`data-ai-chars` = DB 길이·**전문 594~753자 그대로**·`line-clamp` 없음·긴 글은 스크롤(client 420 / scroll 507, overflow auto)
  3. 「✅ AI 답변으로 완료」 → 확인 창(제목·전문·질문방 미공개 안내) → `답변 완료` → DB `answered_at`·`answer = ai_answer`(594~753자)·`answered_by=선오공이`·`room_published=false`, 카드 「답변 완료」·버튼 사라짐
  4. 학생 화면: 「답변 완료」 배지·선생님 답변에 AI 전문·**AI 칸 중복 없음**·확인 문구 1개, 360px 가로 넘침 없음
  5. DB 한도: 3,000자 답변 저장 성공, 8,001자는 여전히 제약 위반
  6. **긴 풀이 스트레스**(문제 3개, `tools/fixtures/ai-geometry-long.png`, API 직접 호출): **1,042~1,253자**를 15~16초에 끝까지(답·스스로 확인까지, 끊김 없음), DB 저장 값과 동일 — 예전 1,600토큰 한도에서 끊기던 상황
  7. 검증용 학생·질문·사진 **0건** 정리 확인
- 이어쓰기 로직은 **가짜 응답으로 따로 확인**했다 — `node tools/check-ask-ai.mjs` **12건 전부 통과**: 1차 응답을 `stop_reason=max_tokens` 로 끊으면 2차 호출에 **1차 글이 assistant prefill 로 그대로 실리고**(`max_tokens` 4,096), 두 응답을 이어 붙인 글이 저장/응답된다. 두 번 다 끊기면 **저장하지 않고** `ai_truncated`·잠금 해제. (실행 방법은 스크립트 맨 위 주석 참고 — `api/ask-ai.ts` 를 `.tmp/api` 로 먼저 굽는다)
- 스크린샷: `downloads/sunogong-ai-admin-full-1024.png`(전문 보임+완료 버튼) · `downloads/sunogong-ai-complete-confirm-1024.png`(확인 창) · `downloads/sunogong-ai-complete-admin-1024.png`(답변 완료) · `downloads/sunogong-ai-complete-student-360.png` · `downloads/sunogong-ai-complete-student-answered-360.png`(학생 답변 완료)
- 알아 둘 것
  - 이어쓰기(continuation)는 실서비스 점검에서 **끊김이 재현되지 않아** 실제로 발동하지 않았다(모든 풀이가 1,042자 이하). 발동 조건은 `stop_reason=max_tokens` 하나뿐이고, 한 번 더 끊기면 저장하지 않고 오류로 돌려준다 — 이 경로는 `tools/check-ask-ai.mjs` 가 가짜 응답으로 확인한다.
  - 4,096토큰 + 이어쓰기 1회면 1,500자 지침의 네 배가 넘지만, Vercel Hobby 상한(`maxDuration 60`) 때문에 세 번 연속 호출은 60초를 넘길 수 있다 — 지금은 최대 두 번만 부른다.
  - 제보에 있던 이지빈 학생의 끊긴 질문 3건은 **제보 시점에 운영 DB(`qdzlenhmhszdsnygslhp`)에 남아 있지 않았다**(질문 0건·사진 폴더 0개). 그래서 기존 데이터는 건드리지 않았고, 같은 상황을 테스트 데이터로 재현해 검증했다.

---

## 37. 📢 AI 답변도 「친구들의 질문방」에 + 선오공이 풀이는 반말로 짧게 (2026-12-07)

원장님 지시 두 가지: **① 「ai답변도 친구들의질문방에 올리게해줘(ai답변 붙여서)」 ② 「선오공답변 반말로해」·「풀이 존댓말 너무 길어」**.

### 37-1. 관리자 — 완료하면서 질문방까지 한 번에
- **`✅ AI 답변으로 완료` 확인 창**에 **`📢 친구들의 질문방에도 올리기` 체크**(`data-ai-room-publish`, 기본 OFF)와 **질문방 제목 칸**(`data-ai-room-title`, 체크하면 나타남 · 질문 메모로 미리 채움 · 비우면 메모/날짜로 폴백)을 넣었다.
  - 체크하면 확인 버튼이 **「답변 완료 · 질문방 공개」** 로 바뀌고, 누르면 `completeWithAiAnswer()` 가 `answer = AI 풀이`·`answered_at`·`answered_by='선오공이'` 저장 뒤 **`set_question_room` 으로 바로 공개**한다(제목·공개 시각까지).
  - 공개만 실패하면 답변은 그대로 두고 `roomError` 로 알린다(토스트: "AI 답변으로 완료했어요. 질문방 공개는 실패했어요 — …").
- **`답변 달기`/`답변 수정` 창**: AI 풀이가 있는 질문에는 **`🤖 AI 풀이 넣기`** 버튼(답변 글로 옮겨 편집)과 **`AI 풀이만 공개`**(답변 글 없이 AI 풀이만 질문방에 올림)를 넣었다. 답변 글이 비어 있고 공개가 켜져 있으면 저장 버튼 글자가 `AI 풀이만 공개` 로 바뀌고 안내 줄(`data-room-publish-only`)이 뜬다.
- `roomBadgeText()` 가 **AI 풀이만 공개한 질문에도 「공개중 · 제목」** 배지를 보여 준다.

### 37-2. DB — 함수 시그니처는 그대로, 조건만 넓힘 (훈출 계약 유지)
- `supabase/migrate-2026-12-07-room-ai.sql` (운영 DB 적용 완료 · `schema.sql` 도 같은 본문): `set_question_room(uuid, text, boolean)` 의 **인자·반환형은 그대로** 두고, 공개 가능 조건을 `answered_at is not null` → **`answered_at is not null or ai_answer 가 비어 있지 않음`** 으로 넓혔다. 훈출(hoonmath-app)이 부르는 방식은 바뀌지 않는다.

### 37-3. 학생 「친구들의 질문방」
- 목록: 제목 아래 **과정 배지**(`data-room-course`, 예: 중2-2)와 **`🤖 AI 풀이` 배지**(`data-room-ai="list"`). 첨부가 없고 AI 글이면 아이콘도 🤖.
- 상세: 머리말이 AI 글이면 **「AI 풀이 · 12월 7일」**, 배지도 `🤖 AI 풀이`(`data-room-detail-badge="ai"`). 답변 칸에는 **AI 글이 있으면 그것**, 없으면 선생님 답변을 보여 주고 아래에 한 줄 안내(`data-room-ai-note`):
  - 선생님 확인 전: "AI가 쓴 풀이야. 참고로 보고, 궁금한 건 선생님께 물어봐."
  - 답변으로 옮겨 확인한 글: "AI가 쓴 풀이를 선생님이 확인해서 올렸어."
- **질문한 친구의 이름·학년은 목록에도 상세에도 그대로 나오지 않는다**(기존 규칙 유지, 점검 스크립트가 대조).

### 37-4. AI 풀이 말투 — 반말 + 짧게 (`api/ask-ai.ts` · `src/lib/aiAnswer.ts` 두 곳 같은 내용)
- `[말투]` 를 새로 넣었다: **친근한 반말**("~해 봐!", "~이야", "~하면 돼") · **존댓말 금지**(합니다/입니다/세요/해요) · **딱딱한 문어체도 금지**(~이다/~한다/~하자).
- `[쓰는 법 — 짧게, 핵심만]`: 구하는 것 한 줄 → **2~3단계만**(이유 한 줄 + 짧은 식 하나) → `답:` → `스스로 확인:` 한 줄, **전체 500자 안쪽**, 인사·사족·같은 말 반복 금지. (예전 "3~5단계·1,500자"는 뺐다.)

### 37-5. 검증 (2026-12-07, 커밋 `9ce959e`·`0d9c114`·`791293e`)
- `npm run typecheck` · `npm run build` 통과. 단위 **906건**(+27 — AI 글/배지/안내/공개 가능 조건/과정/머리말·시각, 프롬프트 반말·500자·2~3단계·문어체 금지·서버 대조), 화면 스모크 **344건**(새 검사 8건 — AI 풀이만 공개 상세·AI 답변으로 완료 상세·이름 미노출).
- 운영 DB 마이그레이션: 대시보드 SQL Editor 에서 실행 → **"Success. No rows returned"**.
- 실서비스 `https://sunogong.vercel.app` — 새 점검 **`node tools/check-ai-room-publish.mjs` 49건 전부 통과**(360×780 학생 / 1024×900 관리자):
  1. 중2 학생이 사다리꼴 EF 문제 사진으로 질문 → AI 풀이 **344~402자**, **존댓말 0건**, `답:`·`스스로 확인:`까지 완결(예: "…EG = 2야. **답: EF = 4 cm**").
  2. 확인 창 체크(기본 OFF → ON)·제목 미리 채움 → **답변 완료 · 질문방 공개** → DB `answer = ai_answer`·`answered_at`·`room_published=true`·`room_title`·`room_published_at`, 관리자 카드 「공개중 · 제목」.
  3. 「답변 달기」에서 **AI 풀이만 공개** → DB `room_published=true`, `answer`·`answered_at` 은 **null 그대로**.
  4. 학생 질문방: 검색(공백 무시) 1건 → 목록에 제목·**중2-2 과정**·**🤖 AI 풀이** → 상세에 **문제 사진 로드**·AI 풀이 글·AI 배지·확인 안내, **질문자 이름 없음**, 360px 가로 넘침 없음. AI 풀이만 공개한 글은 **「참고로 보고…」 안내**.
  5. 검증용 학생·질문·사진 **0건** 정리, 운영 질문 **20건 → 20건 그대로**.
- 스크린샷: `downloads/sunogong-ai-room-confirm-1024.png`(확인 창 체크·제목) · `downloads/sunogong-ai-room-admin-1024.png`(카드 공개중 배지) · `downloads/sunogong-ai-room-home-360.png` · `downloads/sunogong-ai-room-list-360.png`(과정·AI 배지) · `downloads/sunogong-ai-room-detail-360.png`(AI 풀이 상세) · `downloads/sunogong-ai-room-detail-only-360.png`(AI 풀이만 공개) · `downloads/sunogong-ai-room-only-1024.png`(답변 창 AI 풀이만 공개)
- 알아 둘 것
  - 모델이 아주 가끔 "G라고 하자"처럼 문어체를 한 번 섞는다(존댓말은 나오지 않음). 지침으로 줄였고, 점검은 **존댓말 0건 + 문어체 1개 이하**로 본다.
  - 확인 창의 체크는 **기본 OFF** 다(공개는 학생들에게 보이는 일이라 원장님이 고르게). 한 번 켜고 저장하면 다음에 열 때 다시 OFF 로 시작한다.

## 38. 📐 AI 풀이 범위를 2022 개정 교육과정 학기 단위로 전면 재작성 (2026-12-08)

### 38-1. 무슨 일이 있었나
- 2026-12-08 02:26 원장님 제보: 중2-2 문제(정사각형 + 각의 이등분선 + 피타고라스)에 AI가 **"AP는 직각삼각형 ABP의 빗변이라 피타고라스 정리가 필요해. 이건 아직 배우지 않은 내용이라 이 방법으로는 풀 수 없어. 선생님께 물어보자."** 라고 답했다(질문 `5b3147da-…`, 318자).
- 원인: `GRADE_SCOPE` 가 **학년 단위**이고, 내용도 **2009/2015 개정** 기준이었다(피타고라스=중3). 2022 개정에서 피타고라스 정리·도형의 닮음은 **중2-2** 로 내려왔다.
- 2026년 현재 2022 개정 적용: 초등 전 학년 · 중1·중2 · 고1·고2 (중3·고3은 2027년부터).

### 38-2. 근거 자료 (확인한 출처)
- 교육부 고시 **제2022-33호 [별책 8] 수학과 교육과정** 원문 PDF(NCIC, 263쪽) — `https://ncic.re.kr/inv/org/download.do?year=2022&seq=10003559&orgType=ogi4`
  - 중학교 (3) 도형과 측정: ⑤ 삼각형과 사각형의 성질 · ⑥ 도형의 닮음 · ⑦ **피타고라스 정리** → ⑧ 삼각비 · ⑨ 원의 성질 (성취기준 [9수03-09]~[9수03-19])
  - 중학교 (4) 자료와 가능성: ① 대푯값 [9수04-01] · ② 도수분포표와 상대도수 · ③ **경우의 수와 확률** [9수04-05/06] · ④ 산포도 [9수04-07] · ⑤ 상자그림과 산점도 [9수04-08/09]
  - 고등: 공통수학1(다항식·방정식과 부등식·**경우의 수**·**행렬**) / 공통수학2(도형의 방정식·집합과 명제·함수와 그래프) / 대수(지수·로그, 삼각함수와 사인·코사인법칙, 수열) / 미적분1(극한·연속, 미분, 적분) / 미적분2(수열의 극한·급수, 여러 가지 미분법·적분법) / 확률과 통계(순열과 조합·이항정리, 확률, 통계) / 기하(이차곡선, 공간도형과 공간좌표, 벡터)
- 2022 개정 교과서 목차: 비상교재(`book.visang.com/books/info/5758` 중2-2, `…/5417` 중1-2, `…/5833` 중3-2), 디딤돌(중1-2·중3-2), NE능률·자이스토리(중2-2), EBS(중2-2), 미래엔 초6-2 학습목차 — 중2-2 = 삼각형의 성질 → 사각형의 성질 → 도형의 닮음 → 평행선 사이의 선분의 길이의 비 → **피타고라스 정리** → 경우의 수 → 확률
- **원장님 기준표(2026-12-08)** — 중1~중3 학기별 대단원·소단원. 대푯값은 **중3-2 「대푯값과 산포도」** 한 곳.
- 확인 결과 브리프의 "경우의 수가 중학교에서 빠져 공통수학1로 이동"은 **사실과 다름**: 2022 개정에도 중2에 「경우의 수와 확률」[9수04-05/06]이 남아 있고, 공통수학1의 「경우의 수」(합·곱의 법칙, 순열과 조합)와 **둘 다** 있습니다.

### 38-3. 표를 어떻게 바꿨나 (`src/lib/curriculum.ts` · `api/ask-ai.ts` 같은 내용)
- **학년 → 학기 단위**: 초1-1~초6-2(12) · 중1-1~중3-2(6) · 고등 7과목 = 25개 과정 그대로.
- `SEMESTER_UNITS`: 학기별 대단원(+소단원) 목록. `unitsThrough(course)` 가 **그 학기까지 누적**해서 `knows` 를 만든다(중2-2 = 중1-1+중1-2+중2-1+중2-2, 고등은 선수 과목 + 그 과목).
- `COURSE_AVOID`: 뒤 학기·상위 과정의 **단원 이름을 과정과 함께** 적는다(예: `도형의 닮음(중2-2)`, `피타고라스 정리(중2-2)`, `원의 성질·원주각(중3-2)`). 그래야 AI가 막을 때 어느 과정 어느 단원인지 짚는다.
- **중3-2 에 대푯값을 넣은 이유**: 2022 개정 원문은 중학교를 '1~3학년군'으로 제시해 학년을 못박지 않고, 2022 개정 중1-2 교과서(비상 등)는 「자료의 정리와 해석」에 대푯값을 넣지만 **2015 개정 중3-2 는 「대푯값과 산포도」** 그대로다. 2026년 현재 중3은 아직 2015 개정이라 두 편성을 모두 `knows` 에 넣었다(원장님 지시).
- 모르는 과정은 중1-1 범위로 떨어뜨려 지나치게 높은 개념이 나가지 않게 한다.

### 38-4. 중2-2 표 — 전후
- 전(학년 단위, 2009/2015식): knows `유리수와 순환소수, 식의 계산, 일차부등식, 연립일차방정식, 일차함수와 그래프, 확률, 삼각형·사각형의 성질, 도형의 닮음` / avoid `… 피타고라스 정리, 삼각비, 원의 성질, 통계(대푯값·산포도), 경우의 수 계산 …`
- 후(2022 개정, 학기 누적): knows = 초등 전체 + `소인수분해 … 자료의 정리와 해석 … 유리수와 순환소수 … 일차함수와 일차방정식의 관계, 삼각형과 사각형의 성질(이등변삼각형, 외심·내심, 평행사변형과 여러 사각형), 도형의 닮음(닮은 도형, 삼각형의 닮음 조건, 평행선과 선분의 길이의 비, 무게중심), 피타고라스 정리(피타고라스 정리와 활용), 경우의 수와 확률(경우의 수, 확률과 그 성질)` / avoid `이차방정식(중3-1), 이차함수(중3-1), 삼각비(중3-2), 원의 성질·원주각(중3-2), 대푯값·산포도·상자그림(중3-2), 산점도·상관관계(중3-2), 지수·로그·삼각함수·수열(대수), 미분·적분(미적분1·2), 이차곡선·벡터·공간도형(기하)`
- 즉 **피타고라스·닮음·경우의 수·확률이 knows 로 옮겨지고 avoid 에서 빠졌다.** 중2-1 은 여전히 `피타고라스 정리(중2-2)`·`도형의 닮음(중2-2)` 을 막는다.

### 38-5. 25개 과정 점검 결과
| 구분 | 결과 |
|---|---|
| 초1-1~초6-2 (12) | 전부 학기 단위로 재작성(2022 개정 목차). 예: 초5-2 = 수의 범위와 어림하기 · 분수의 곱셈 · 합동과 대칭 · 소수의 곱셈 · 직육면체와 정육면체 · 평균과 가능성 |
| 중1-1~중3-2 (6) | 원장님 기준표로 재작성. 대푯값은 중3-2, 산포도·상자그림·산점도는 중3-2, 경우의 수·확률은 중2-2 |
| 공통수학1 | 그대로(다항식·방정식과 부등식·경우의 수·**행렬**) |
| 공통수학2 | `평면좌표`·`도형의 이동` 보강(2022 개정 도형의 방정식 구성) |
| 대수 | `사인법칙과 코사인법칙` 보강 |
| 미적분1 | `여러 가지 미분법` 삭제(2022 개정은 **다항함수** 미분·적분, 여러 가지 미분법은 미적분2) |
| 미적분2 | `수열의 극한`·`급수` 추가(2022 개정 구성) |
| 확률과 통계 | 그대로(순열과 조합·이항정리·조건부확률·확률분포·통계적 추정) |
| 기하 | 벡터를 `벡터의 연산·성분과 내적·도형의 방정식` 으로 세분 |
| 과정 목록·순서·`defaultCourseFor`·`normalizeCourse`·DB check(40자) | **변경 없음** |

### 38-6. 프롬프트 (`buildAiSystemPrompt` — 앱·서버 같은 내용)
- "**2022 개정 교육과정 기준**으로 고른 과정까지 배운 범위 안에서 쓴다"로 머리말 변경.
- 판단 원칙 추가: ① 배운 내용이면 그대로 풀기, **같은 학기 단원은 이미 배운 것** ② 「아직 배우지 않았다」는 범위를 넘는 개념일 때만, **배운 개념을 안 배웠다고 막지 않기** ③ 범위 밖 개념은 그 개념으로 대신 풀지 않기 ④ **넓이 분할·합동으로 우회해 답만 내지 않기** ⑤ 막을 때는 **어느 과정의 어느 단원**인지 짚고 「선생님께 물어보자」(답:·스스로 확인:은 풀었을 때만) ⑥ 500자 넘기지 않기.
- 기존 확정 사항 유지: 친근한 반말(존댓말·문어체 금지), 500자, 인사·사족 금지, 이모지·마크다운 금지, 초등은 □, `답:`·`스스로 확인:` 으로 끝내기, 안 보이면 다시 찍어 달라.
- **500자 가드(서버)**: 그래도 500자를 넘으면 **한 번만 더 불러** 2단계·식 위주로 줄여 다시 쓰게 한다(`ANSWER_SOFT_MAX = 500`).

### 38-7. 검증 (2026-12-08)
- `npm run typecheck` · `npm run build` 통과. 단위 **939건**(+33 — 2022 개정 범위·학기 누적·단원 명시·서버↔앱 25과정 글자 대조·프롬프트 원칙·500자 가드), 화면 스모크 **344건** 전부 통과.
- **실서비스 E2E `node tools/check-ai-curriculum.mjs`** (Haiku 5.5 실호출):
  - ① 중2-2 각의 이등분선+피타고라스 → **피타고라스로 실제 풀이 486자**(1차) · 재생성 533자, 「안 배웠다」 0건
  - ② 중2-1 좌표 거리 → **"중2-2 「피타고라스 정리」를 써야 풀 수 있어… 선생님께 물어보자"**(174자)
  - ③ 중1-2 평행선 비 → **"중2-2 「도형의 닮음」 … 선생님께 물어보자"**(229자, 우회 풀이 안 함)
  - ④ 중2-2 원주각 → **"중3-2 「원의 성질(원주각)」 … 선생님께 물어보자"**(159자)
  - ⑤ 초5-2 분수 곱셈 262자 · ⑥ 초6-2 원의 넓이 226자 · ⑦ 중3-1 이차방정식 306자 — 답·스스로 확인·반말·500자 모두 통과
- **학생 화면 확인 `node tools/check-ai-curriculum-ui.mjs`** (360×780): 중2 기본 과정 **중2-2** 가 골라진 채 문제 사진을 올리면 화면에 **피타고라스 풀이 465자**가 뜨고 「안 배웠다」 없음. 스크린샷 `downloads/sunogong-ai-curriculum-m2-2-360.png`.
- **이미 만들어진 오답 캐시 재생성**: 질문 `5b3147da-7a8e-47e6-9e00-2fa8fb38c10f`(중2-2)의 `ai_answer`·`ai_answered_at`·`ai_started_at` 을 비우고 배포된 경로로 다시 생성 → 533자, 피타고라스 정리로 풀이. `answered_at` 은 **null 그대로**, `room_published` **false**(공개 안 함). 새 풀이 전문은 이 절 끝에.
- 검증용 학생·질문·사진 **0건** 정리, 운영 데이터 **58명 / 질문 20건** 그대로.
- 스크린샷: `downloads/sunogong-ai-curriculum-m2-2-360.png`

### 38-8. 알아 둘 것 / 남은 확인
- Haiku 가 아주 가끔 한글을 한 글자씩 틀린다(예: "분子"). 뜻은 통하고, 지침으로 완전히 막히지는 않는다.
- 500자 가드는 "한 번 더 불러 줄이기"라 그 답만 응답이 20초 안팎 더 걸릴 수 있다(그래도 60초 상한 안).
- 훈출(`hoonmath-app`, `@hunsuhag4` 담당)은 **저장된 `ai_answer` 를 읽기만** 하므로 이번 변경으로 고칠 코드가 없다(질문함 카드·상세가 `ai_answer` 를 그대로 보여 준다).
- 남은 확인: 원장님이 실제 수업에서 보는 소단원 이름과 표기가 조금 다를 수 있다. 학기별 목록은 `src/lib/curriculum.ts` 의 `SEMESTER_UNITS`·`COURSE_AVOID` 한 곳만 고치고 `node tools/gen-course-scope.mjs` 를 돌리면 서버 표가 따라온다(`--check` 로 어긋남 확인, 단위 검사 「AI: 서버와 앱의 과정 범위가 같다」가 한 번 더 잡는다).

#### 재생성된 중2-2 풀이 (질문 `5b3147da-…`, 533자)
```
구하는 것: 7l의 값 (l = QC)

1단계: 각의 이등분선 정리로 PR : RD = AP : AD = 17 : 15야.
AP = 17k, AD = 15k로 두면 BP = 15k − 1이니까
(17k)² = (15k)² + (15k − 1)²
161k² − 30k + 1 = 0
k = 1/7 또는 1/23이야. k = 1/23이면 한 변이 1보다 작아서 PC = 1이 안 되니까 버려.
그래서 한 변 = 15/7, AP = 17/7이야.

2단계: ∠PAD의 이등분선을 접는선으로 보면 D는 AP 위의 점 D'에 겹쳐.
AD' = 15/7이라 PD' = 17/7 − 15/7 = 2/7이고, QD' = QD = 15/7 − l야.
∠QD'P = 90°이고 QP² = 1 + l²(직각삼각형 QCP)이니까
(15/7 − l)² + (2/7)² = 1 + l²
229/49 − 30l/7 = 1
l = 6/7

답: 7l = 6

스스로 확인: l = 6/7이면 QD = 9/7이고 (9/7)² + (2/7)² = 85/49 = 1 + (6/7)² ✓
```

## 39. 📏 AI 풀이 — 도형 문제 보조선 지침 (2026-12-08)

### 39-1. 배경
원장님이 2022 개정 범위 수정(38)을 확인하던 중, 중2-2 정사각형 문제(질문 `5b3147da-…`, 정사각형 ABCD·P는 BC 위·Q는 CD 위·AR은 ∠DAP의 이등분선·PR:RD = 17:15·PC = 1·QC = l·**7l**)의 **정석이 대각선 AQ를 연장해 점 S를 잡는 보조선 풀이**인데 AI가 보조선을 못 떠올리고 "접는선" 논리로 우회해 풀었다고 짚었다 — "ai는 보조선그리는거 할줄모르던데ㅋ". 원장님이 **"넣어볼꺄 기대되는걸"** 이라고 해서 프롬프트에 보조선 지침을 넣기로 확정.

정석 풀이(원장님 사진 `attachments/2026-12-08/37473-e66fbd4b718249049fc82e627f6effdc.jpg`): AQ 연장 → BC와 만나는 점 S → AD ∥ PS의 엇각으로 △APS 이등변 → PS = 17/7, CS = 10/7, BS = 25/7 → △ABS ∽ △QCS → l = 6/7, **7l = 6**.

### 39-2. 프롬프트에 넣은 문장 (`src/lib/aiAnswer.ts` · `api/ask-ai.ts` — 글자까지 같음)
`[범위]` 절과 `[말투]` 절 사이에 `[도형 문제 — 보조선]` 절을 새로 넣었다.

```
[도형 문제 — 보조선]
· 도형 문제에서 필요하면 보조선을 그어 풀어도 된다. 연장선·대각선·수선·평행선 등.
· 보조선을 그릴 때는 어떤 점을 어떻게 잡고 어떤 선을 그었는지 먼저 한 줄로 밝힌 뒤 그 보조선을 써서 풀어라. 예) "AQ를 연장해 BC와 만나는 점 S를 잡을게."
· 보조선을 그려도 고른 과정까지 배운 개념만 쓴다. 보조선 설명 때문에 답이 길어지지 않게 500자 안쪽을 지킨다.
· 좌표를 새로 잡아 푸는 방법은 쓰지 마. 대각선·각의 이등분선을 연장해 닮은 삼각형이나 이등변삼각형을 만드는 보조선을 먼저 찾아라.
```
- 마지막 줄(좌표 금지)은 검증에서 AI 가 **좌표로 우회해 푼 답(573자)** 을 내놓아서 더한 것이다. 도형은 도형의 성질(닮음·이등변삼각형·합동)로 풀게 한다.
- 앱·서버 프롬프트가 글자까지 같은지 단위 검사(「AI: 앱과 서버의 풀이 지침이 글자까지 같다」)를 새로 넣어 계속 지킨다.

### 39-3. 검증하다 드러난 두 문제와 함께 고친 것
1. **빈 풀이(ai_empty)** — 어려운 도형 문제에서 글 한 자 없이 `stop_reason=max_tokens` 에 걸렸다(같은 문제 5회 중 **3회**, 모두 42~44초). 모델이 답을 쓰기 전에 사고로 4,096 토큰을 다 써 버리는 경우다. → **출력 한도 `MAX_TOKENS` 4,096 → 8,192** 로 늘린 뒤 같은 문제 6회에서 **빈 풀이 0회**.
2. **60초 시간 초과** — 500자를 넘어 "줄여 다시 쓰기"를 한 번 더 부르면 `FUNCTION_INVOCATION_TIMEOUT`(504)으로 **풀이를 통째로 잃었다**(617자 답을 만들고도 504). → 두 가지로 막았다.
   - 줄이기 요청을 **`ANSWER_SOFT_MAX - 50` = 450자 목표**로 바꾸고 "중간 계산은 결과만 남기고"를 넣어 한 번에 500자 아래로 떨어지게 했다.
   - **`SHORTEN_DEADLINE_MS = 25초`** — 이미 25초 넘게 걸렸으면 줄이기를 건너뛰고 그 풀이를 그대로 준다(500자를 넘겨도 답을 잃지 않는 쪽을 택함).

### 39-4. 검증 (2026-12-08, 실서비스 Claude Haiku 5.5 실호출)
- `typecheck` · `build` 통과. 단위 **948건**(+9 — 보조선 허용·종류·먼저 밝히기·예시·좌표 금지·닮은/이등변 우선·서버 대조·앱↔서버 지침 글자 대조), 화면 스모크 **344건** 전부 통과.
- 점검 스크립트 `tools/check-ai-auxiliary.mjs`(새로 추가): 질문 `5b3147da-…` 의 **사진을 그대로 복사**해 임시 질문으로 묻고, 회귀 2건(중2-1 피타고라스 / 중1-2 닮음)을 함께 본다. 검증용 학생·질문·사진은 끝나고 모두 지운다(운영 데이터 **58명 / 질문 20건** 그대로).
- **같은 문제를 11번 물은 결과** — 풀이가 나온 회차는 답이 모두 7l = 6으로 맞았고, **모두 보조선을 그었다.** 다만 고르는 보조선과 길이가 흔들린다.

| 회차 | 한도 | 결과 | 글자 수 | 보조선 |
|---|---|---|---|---|
| 1 | 4,096 | **빈 풀이** | 0 | — |
| 2 | 4,096 | **빈 풀이** | 0 | — |
| 3 | 4,096 | A에서 AP에 수선의 발 H + 합동·피타고라스 | (57.4초) | 수선 |
| 4 | 4,096 | 좌표로 우회 | 573 | 없음(좌표) |
| 5 | 4,096 | **빈 풀이** | 0 | — |
| 6 | 8,192 | 중간에 「이차방정식(중3-1)」이라며 막음 | 345 | 없음 |
| 7 | 8,192 | Q에서 AP에 수선의 발 H + 합동·피타고라스 | 650 | 수선 |
| 8 | 8,192 | **AQ 연장 → S → △ADQ ∽ △SCQ (원장님 정석과 같은 흐름)** | 617 | **AQ 연장 명시** |
| 9 | 8,192 | 줄이기까지 하다 **60초 시간 초과(504)** | — | — |
| 10 | 8,192 | AQ로 접었을 때의 점 D′ (예전 533자 답과 같은 논리) | 470 | 접는선 |
| 11 | 8,192 | 평행선(∠AEP) + AP에 수선 H | 807 | 수선·평행선 |

- **원장님 정석 흐름이 나온 회차 전문(617자, 38.5초)**:
```
구하는 것: 7l의 값 (l = QC)

1단계: 각의 이등분선 정리로 PR : RD = AP : AD = 17 : 15야.
AD = 15k, AP = 17k라고 하면 AB = 15k, BP = 15k − 1이야.
직각삼각형 ABP에서
(15k)² + (15k − 1)² = (17k)²
161k² − 30k + 1 = 0
(k − 1/7)(23k − 1) = 0
BC > 1이어야 하니까 k = 1/7이야. 그러면 AD = 15/7, AP = 17/7이야.

2단계: 보조선으로 닮음을 만들어.
AQ를 연장해 BC의 연장선과 만나는 점 S를 잡을게.
AD ∥ BS라서 ∠DAS = ∠ASP이고, ∠DAS = ∠PAS이니까 ∠PAS = ∠PSA야.
그래서 PS = AP = 17/7이고 CS = 17/7 − 1 = 10/7이야.
삼각형 ADQ와 SCQ는 닮음이라
DQ : QC = AD : SC = 15/7 : 10/7 = 3 : 2
DQ + QC = DC = 15/7이니까 QC = (2/5) × 15/7 = 6/7이야.

답: 7l = 6

스스로 확인: DQ = 9/7, QC = 6/7이고 합이 15/7 = AD야. 피타고라스로 BP = 8/7도 맞아.
```
- **회귀 2건** — 중2-1 좌표 거리: "이 문제는 중2-2 「피타고라스 정리」를 배워야 풀 수 있어 … 선생님께 물어보자."(183자). 중1-2 평행선 비: "중2-2 「도형의 닮음(평행선과 선분의 비)」 … 선생님께 물어보자."(282자). 둘 다 답을 내지 않고 막았다.
- **보통 문제는 그대로** — 중2-2 각의 이등분선+피타고라스 403자(14.6초), 초5-2 분수 곱셈 233자(7.1초). 500자·반말·「답:」·「스스로 확인:」 모두 통과.
- 프로덕션 `/` · `/admin` 200. 커밋 `99e9091` → `5014b1c`.

### 39-5. 동하 질문(`5b3147da-…`)은 그대로 두었다
이 질문은 **이미 선생님이 답하고 질문방에 공개된 상태**다(`answered_at` 2026-12-07 18:02 UTC, `room_published` true, 답 "학원에서 풀이 다시 해줄께 …"). 브리프는 `answered_at` 이 null 이고 공개 전이라고 봤는데 그 사이 원장님이 직접 답을 달아 공개했다. 공개된 답변 밑의 AI 풀이를 말없이 갈아 끼우는 것은 원장님 자리에 남는 일이라 손대지 않았고, `answered_at`·`room_published` 도 건드리지 않았다. 새 지침으로 다시 만들면 위 39-4 의 답(617자, AQ 연장)을 넣을 수 있다 — 원장님이 바꾸자고 하면 `ai_answer` 만 갈아 끼우면 된다(예전 글은 이 문서 38-8 절에 남아 있다).

### 39-6. 알아 둘 것 / 남은 확인
- **어려운 도형 문제는 글자 수가 500자를 넘는다**(470~807자). 첫 풀이가 25초를 넘기면 줄이기를 건너뛰므로 길게 남는다 — 답을 잃는 것보다 낫다고 보고 그렇게 두었다. 500자를 꼭 맞추려면 함수 시간 상한(60초)을 늘리거나 줄이기를 비동기로 돌리는 쪽을 봐야 한다.
- **같은 문제라도 푸는 길이 매번 다르다**(AQ 연장·수선·평행선·접는선·막힘). 지침은 "보조선을 그리고 먼저 밝힌다"까지는 안정적으로 지키지만, **어떤 보조선을 고를지는 아직 흔들린다.**
- 4,096 → 8,192 로 늘린 것은 한도(상한)만 키운 것이라 짧은 답의 과금은 그대로다. 아주 어려운 문제에서만 토큰을 더 쓴다.
- `MAX_TOKENS`·`SHORTEN_DEADLINE_MS`·줄이기 문구는 `api/ask-ai.ts` 한 곳에 있다. 단위 검사 「AI: 서버 풀이 한도가 넉넉하다(8,192)」가 값을 지킨다.

---

## 40. 🧮 AI 풀이 — 팩토리얼(`!`)·거듭제곱(`^`) 기호 금지 (2026-12-09)

### 40-1. 배경
원장님(15:38): **"선오공 팩토리얼쓰면 안되고 ^이게 제곱인지도 못알아보는경우가 많아"**.
실제로 그 직전(15:29·15:36 KST)에 만들어진 중2-2 풀이 2건이 그대로 이런 글자를 썼다 — DB 조회 결과 `ai_answer` 가 있는 9건 중 **`^` 1건**("(1/3)^6으로 같으니까"), **`\d!` 2건**("6!/(1!·1!·4!)", "3!"). 중2-2 학생 풀이에 고등 과정 기호가 섞여 나온 것이다.

### 40-2. 프롬프트에 넣은 문장 (`src/lib/aiAnswer.ts` · `api/ask-ai.ts` — 글자까지 같음)
`[쓰는 법]` 절 뒤에 `[기호 — 팩토리얼·거듭제곱]` 절을 넣었다.

```
[기호 — 팩토리얼·거듭제곱]
· 팩토리얼 기호(!)는 쓰지 않는다. 5!, n! 같은 표기는 금지야. 「확률과 통계」 과정이 아니면 절대 쓰지 마.
· 순열·조합·경우의 수는 ! 대신 곱셈으로 풀어 쓴다. 예) 5! 대신 5×4×3×2×1, 5P2 대신 5×4.
· 거듭제곱에 ^ 기호(3^2, x^2)를 쓰지 않는다. 3², x², a³처럼 위첨자(⁰¹²³⁴⁵⁶⁷⁸⁹)로 써라.
· 초등·중등 과정에서는 ^ 기호를 절대 쓰지 않는다. 간단한 수는 3×3, 10×10×10처럼 곱셈으로 풀어 써도 돼.
· 「확률과 통계」에서 팩토리얼이 꼭 필요하면 5!처럼 써도 되지만, ^ 는 여기서도 쓰지 말고 위첨자로 써.
```

### 40-3. 후처리 안전장치 — `superscriptExponents` (앱·서버 같은 규칙)
AI 가 지침을 어기고 `x^2` 처럼 써도 저장 전에 위첨자로 바꾼다. `trimAiAnswer` 가 `stripAiMarkdown` 다음에 거친다.
- 바꾸는 조건: 앞 글자가 **영문자·숫자·닫는 괄호(`)` `]` `}`)·한글**이고 `^` 뒤에 숫자가 올 때만.
- `x^2`→`x²`, `3^4`→`3⁴`, `(x+1)^2`→`(x+1)²`, `2^10`→`2¹⁰`, `10^-3`→`10⁻³`(음수 지수도), `x^2 + y^3`→`x² + y³`.
- 화살표처럼 다른 뜻으로 쓴 `^`("화살표 ^ 표시")는 건드리지 않는다.
- 팩토리얼은 자동 변환하지 않는다 — `6!/(1!·1!·4!)` 를 곱셈으로 되살리는 것은 식을 망칠 수 있어 **프롬프트로만** 막고, 후처리는 `^` 만 한다.

### 40-4. 검증
- `typecheck` · `build` 통과. 단위 **1,003건** 전부 통과(이번에 **27건** 추가 — 프롬프트 9, `trimAiAnswer`·위첨자 함수 13, 서버 대조 5). 기존 「앱과 서버의 풀이 지침이 글자까지 같다」가 새 절까지 글자 대조로 지킨다.
- 새 점검 `tools/check-ai-symbols.mjs` — `api/ask-ai.ts` 를 `.tmp/api` 로 구워 **가짜 Claude 응답**(`x^2`·`3^4`·`(x+1)^2`·`2^10`·`10^-3`·`화살표 ^ 표시` 포함)으로 **16건 전부 통과**: 보내는 system 에 새 지침 5문장이 실리고, 저장되는 `ai_answer` 는 `(x+1)² … x² + 2x + 1 … 3⁴ … 2¹⁰ … 10⁻³` 이며 `81`·`1024`·`0.001` 같은 계산값과 「답:」·「스스로 확인:」은 그대로다.
- `tools/check-ask-ai.mjs` **12건 통과** — 이어쓰기·끊김 로직 회귀 없음. (오래된 기대값 `max_tokens 4,096` 을 지금 값 **8,192** 로 고쳤다. 39-3 에서 한도를 늘릴 때 이 한 줄이 남아 있었다.)
- 화면 스모크(`ssr-smoke`) **370건** 전부 렌더.
- **기존 DB 풀이는 손대지 않았다**(브리프대로 조회만). 위 2건은 그대로 남아 있고, 그 질문을 다시 물으면 새 지침으로 다시 쓴다.

### 40-5. 알아 둘 것
- 위첨자 글자(`²` `³` `¹⁰` `⁻`)는 안드로이드 기본 글꼴에서 잘 보이지만, 아주 오래된 기기 글꼴에 따라 네모로 보일 수 있다. 그때는 `3×3` 처럼 곱셈으로 풀어 쓰는 지침이 함께 있어 대부분은 덧셈·곱셈 식으로 나온다.
- 확률과 통계 과정에서만 팩토리얼을 허용한다(순열·조합 공식). 그 밖의 과정은 `5×4×3×2×1` 로 풀어 쓴다.

---

## 41. 🧮 AI 풀이 기호 지침 보강 — 원장님 정석 풀이 사진 반영 (2026-12-09)

### 41-1. 배경
원장님이 정석 풀이 사진(`attachments/2026-12-09/37510-7bba4dc44cd04f0e919a596ad685e34f.jpg` — 6게임에서 이긴 횟수와 진 횟수가 같을 확률, 정답 47/243)을 보내며 **"이게 아주 좋은예시일거같아 이렇게ㄱㄱ"**(2026-12-09 15:47)이라고 했다. 40절에서 `5! → 5×4×3×2×1` 까지는 넣었지만, 그 사진처럼 **같은 것이 있는 순열을 `(6×5)/(2×1) × (4×3)/(2×1)` 처럼 풀어 쓰는 형태**와 **`(1/3)⁶`** 은 빠져 있었다. 실제로 15:36 풀이는 `6!/(1!·1!·4!)`·`(1/3)^6` 을 그대로 썼다.

### 41-2. 바뀐 문장 (`src/lib/aiAnswer.ts` · `api/ask-ai.ts` — 글자까지 같음)
```
· 순열·조합·경우의 수는 ! 대신 곱셈으로 하나씩 풀어 쓴다. 예) 5! 대신 5×4×3×2×1, 5P2 대신 5×4.
· 같은 것이 있는 순열도 ! 를 풀어 쓴다. 예) 6!/(2!·2!·2!) 대신 (6×5)/(2×1) × (4×3)/(2×1) = 90, 6!/(3!·3!) 대신 (6×5×4)/(3×2×1) = 20, 6!/(1!·1!·4!) 대신 6×5 = 30.
· 거듭제곱에 ^ 기호(3^2, x^2, (1/3)^6)를 쓰지 않는다. 3⁶, (1/3)⁶, x², a³처럼 위첨자(⁰¹²³⁴⁵⁶⁷⁸⁹)로 써라. 확률의 분모도 3⁶처럼 쓴다.
```
- 사진의 계산을 그대로 옮겼다 — `(6×5)/(2×1) × (4×3)/(2×1) = 90`(2개·2개·2개), `(6×5×4)/(3×2×1) = 20`(3개·3개), `6×5 = 30`(1개·1개·4개).
- `!` 는 40절대로 **프롬프트로만** 막고 후처리로 되살리지 않는다. `^` 는 `superscriptExponents` 가 `(1/3)^6 → (1/3)⁶`, `1/3^6 → 1/3⁶` 까지 바꾼다(40-3).

### 41-3. 검증
- `typecheck` · `build` 통과.
- 단위 **1,008건** 전부 통과(이번에 **5건** 추가 — 새 예시 3건·`(1/3)⁶` 1건·서버 대조 1건, 기존 `3², x², a³` 기대값은 새 문장으로 교체).
- `tools/check-ai-symbols.mjs` **21건** 통과(가짜 응답에 `(1/3)^6`, `1/3^6` 을 넣어 위첨자 변환까지 확인).
- `tools/check-ask-ai.mjs` 12건 · `ssr-smoke` 370건 통과.

### 41-4. 기존 중2-2 질문 2건 재생성 (원장님 승인)
배포(`3d8ac1c` → Vercel deployment `J5z1pK2BzHzByiL7KnQQhuMcz7av`, GitHub commit status `Vercel: success`) 뒤에 두 질문의 `ai_answer`·`ai_answered_at`·`ai_started_at` 을 비우고 실서비스 `POST https://sunogong.vercel.app/api/ask-ai` 를 한 번씩 불렀다. 둘 다 원장님이 지빈이(초1 코드 3733) 계정에 시험 삼아 올린 중2-2 질문이고 `answered_at`·`room_published` 는 건드리지 않았으며, `311e2e4e` 의 `ai_feedback`(`understood`)도 원장님이 누른 그대로 두었다. 하루 한도(30)는 재생성 전 5건 → 후 5건으로 여유가 있었다.

**`cb4f3fb2-477e-4c24-911f-f95a5a6af4da`** — 유사대회 7명(세준 6경기, 승=패 확률). 19.1초, 448자.
```
구하는 것: 세준이가 6게임에서 이긴 횟수와 진 횟수가 같을 확률

1단계: 세준이는 6명과 한 번씩 하니까 6게임을 해. 이긴 횟수와 진 횟수가 같으려면 (이긴 횟수, 진 횟수, 비긴 횟수)가 (0, 0, 6), (1, 1, 4), (2, 2, 2), (3, 3, 0) 중 하나야.

2단계: 각 경우의 수를 세어 더해.
(0, 0, 6): 1가지
(1, 1, 4): 6×5 = 30가지
(2, 2, 2): (6×5×4×3)/(2×1×2×1) = 90가지
(3, 3, 0): (6×5×4)/(3×2×1) = 20가지

각 경우의 확률은 모두 (1/3)⁶이야.
확률 = (1+30+90+20) × (1/3)⁶ = 141/3⁶ = 47/243

답: 47/243

스스로 확인: 전체 경우는 3⁶ = 729이고, 141/729를 3으로 약분하면 47/243이야. 손으로 적은 2/21은 다시 확인해 봐.
```
- 예전 글(15:36): `k=1: 6!/(1!·1!·4!) = 30`, `k=2: 6!/(2!·2!·2!) = 90`, `k=3: 6!/(3!·3!) = 20`, `141 × (1/3)^6 = 141/729 = 47/243`.
- 새 글은 `!`·`^` 가 없고, 경우의 수를 `6×5`, `(6×5×4×3)/(2×1×2×1)`, `(6×5×4)/(3×2×1)` 로 풀었으며 `(1/3)⁶`·`3⁶` 위첨자, 답 47/243까지 정확하다. 학생이 종이에 적은 오답(2/21)을 한 줄로 짚어 준 것도 사진을 제대로 읽은 것이다.

**`311e2e4e-d70f-435e-86bd-ac802cefd0d4`** — 남2·여3 사진(앞줄 1+1, 뒷줄 3). 10.4초, 355자.
```
구하는 것: 사진을 찍는 방법의 수

1단계: 앞줄 두 명을 고르고 세우기
남학생 2명 중 1명을 고르는 방법은 2가지, 여학생 3명 중 1명을 고르는 방법은 3가지야.
2×3 = 6
이 두 명이 앞줄에서 자리를 바꾸는 방법은 2가지야.
6×2 = 12

2단계: 뒷줄 세우기
뒷줄은 남학생 1명, 여학생 2명, 즉 3명이 서는 거야. 3명을 한 줄로 세우는 방법은
3×2×1 = 6

3단계: 곱하기
앞줄과 뒷줄은 따로 정해지니까 곱해 주면 돼.
12×6 = 72

답: 72

스스로 확인: 뒷줄의 3×2 = 6은 마지막 한 자리가 정해져 있어서 생략한 거야. 3×2×1로 쓰면 더 확실해. 앞줄 12 × 뒷줄 6 = 72가 맞아.
```
- 예전 글(15:29)은 답은 72로 맞았지만 마지막 줄이 **"뒷줄 3! 6 = 72야"** 로 깨져 있었다. 새 글은 `3×2×1 = 6` 으로 풀어 썼고 `!`·`^` 가 없다.

### 41-5. 확인한 것 / 남은 것
- DB 전체 `ai_answer` 9건 중 `\d!`·`^` 가 남은 글 **0건**(재생성 전 3건: `!` 2건·`^` 1건).
- 두 글 모두 500자 안쪽(448·355자)이고 「답:」·「스스로 확인:」이 있다.
- 예전 글 원문은 `.scratch/old-ai-answers-2026-12-09.json`(git 제외)에 남겼고, 되돌리려면 `ai_answer` 만 다시 넣으면 된다.
- **훈출(`hoonmath-app`)의 AI 풀이는 별도 저장소·별도 프롬프트**라 이번에 손대지 않았다. 같은 지침이 필요하면 세컨폰 피클 쪽에 넘겨야 한다.

## 42. 🧮 AI 풀이 「소수」 판단 지침 — prime number / decimal 을 문맥으로 스스로 판단 (2026-12-09)

### 42-1. 배경
원장님(16:03): **"그리고 경우의수에서 나오는 소수는 prime n로 놓고 풀게해줘. 0.xy이런 소수인지 prime n인지 판단하면서 해결을 미루는게있음"**.
경우의 수·확률 문제에 「소수」가 나오면 AI 가 이것이 prime number 인지 0.xy 같은 decimal 인지 헷갈려 **"소수의 뜻 확인이 필요해"** 처럼 답을 미루고 끝내는 일이 있었다.
같은 날 원장님이 두 번 다듬었다 — ① **"무조건 prime n로 설정하진 말고"**(소수점 맥락이면 decimal), ② **"판단해서 풀게할것"**(미루지 말고 문맥을 보고 스스로 정해 바로 끝까지 풀기). 그래서 "무조건 prime"이 아니라 **문맥 판단 + 미루기 금지**로 넣었다.

### 42-2. 넣은 절 (`src/lib/aiAnswer.ts` · `api/ask-ai.ts` — 글자까지 같음)
`[기호 — 팩토리얼·거듭제곱]` 절 뒤에 `[용어 — 소수]` 절을 넣었다.
```
[용어 — 소수]
· 문제에 「소수」가 나오면 그 뜻을 스스로 판단해서 풀어라. 「소수의 뜻 확인이 필요해」처럼 풀이를 미루거나 답을 비우지 말고, 정한 뜻으로 바로 끝까지 풀어.
· 경우의 수·확률 문제에서 자연수·주사위·카드·공 뽑기·약수와 배수 조건과 함께 나오면 「소수」는 prime number(1보다 크고 약수가 1과 자기 자신뿐인 수: 2, 3, 5, 7, 11, …)로 판단하고 바로 풀어라.
· 유한소수·순환소수·소수점·「소수 첫째 자리」처럼 소수점 아래 수를 다루는 문맥이면 0.xy 같은 소수(decimal — 예: 0.5, 2.7)로 판단해.
· 그래도 갈리지 않으면 소수점·소수 자리 같은 표현이 있는지부터 보고, 없으면 prime number로 정해 풀어라.
```
- 「무조건 prime」처럼 한쪽으로 단정하는 말은 쓰지 않는다(단위 테스트로 확인).
- 프롬프트만 고쳤다 — 저장되는 풀이 글을 손대는 후처리(정규식 변환)는 없다. 「소수」를 기계적으로 바꾸면 0.5 같은 진짜 소수를 망칠 수 있어서다.

### 42-3. 검증
- `tsc -b --noEmit` · `vite build` 통과.
- 단위 **1,020건** 전부 통과(이번에 **12건** 추가 — 앱 프롬프트 7건 · 서버 소스 대조 5건). 앱·서버 지침 글자 대조 테스트도 그대로 통과.
- `tools/check-ai-symbols.mjs` **27건** 통과(가짜 Claude 응답으로 서버가 실제 보내는 system 에 새 절 6건 확인).
- `tools/check-ask-ai.mjs` 12건 · `ssr-smoke` 370건 통과.
- Node 20 에서는 `@supabase/supabase-js` 가 네이티브 WebSocket 을 찾다 죽어, 테스트만 `.scratch/ws-stub.mjs`(빈 WebSocket 클래스)를 `node --import` 로 물려 돌렸다. 앱 코드는 건드리지 않았다.

## 43. 🏷️ AI 풀이가 붙인 질문방 키워드 제목 — 「제목: 닮음비」 (2026-12-09)

### 43-1. 배경
원장님(19:25): **"ai가 답변달때 제목도 간단하게 달아주면 좋겠음, 닮음비, 아니면 피타고라스, 확률의 곱셈이나 간단한 키워드라도"**.
「친구들의 질문방」은 관리자가 답변을 달 때 제목을 붙여 공개하는데, **AI 풀이만 올리거나 「✅ AI 답변으로 완료」로 채택하면 제목이 비어** 학생이 쓴 한 줄 메모가 없으면 「12월 9일 질문」 같은 날짜가 제목이 됐다. 그래서 AI 가 문제 내용에 맞는 짧은 키워드를 함께 만들게 했다.

### 43-2. 프롬프트에 넣은 절 (`src/lib/aiAnswer.ts` · `api/ask-ai.ts` — 글자까지 같음)
`[말투]` 절 뒤, `[쓰는 법 — 짧게, 핵심만]` 앞에 넣었다. 기존 규칙(반말·500자·「답:」·「스스로 확인:」·`!`·`^` 금지·「소수」 판단)은 그대로다.
```
[제목 — 맨 첫 줄]
· 답변 맨 첫 줄에 「제목: 핵심 키워드」 형식으로 한 줄 쓰고, 빈 줄 하나를 둔 다음 풀이를 시작한다.
· 제목은 20자 이내로 문제의 핵심 개념만 쓴다. 예) 제목: 닮음비 / 제목: 피타고라스 정리 / 제목: 확률의 곱셈 / 제목: 작도 순서
· 제목에 따옴표·마침표·물음표 같은 문장부호는 쓰지 않는다. 인사나 문제 설명은 넣지 않는다.
· 「선생님께 물어보자」로 끝내는 문제도 제목은 맨 첫 줄에 쓴다.
```
- 「500자」는 **본문 글자 수**만 센다 — 첫 줄 제목은 빼고 세도록 서버를 고쳐, 짧은 풀이가 제목 때문에 다시 줄여 쓰이지 않는다.
- 500자가 넘어 줄여 쓸 때도 `"제목:" 줄은 지우지 말고` 라고 함께 보내고, 그래도 빠지면 처음 제목을 다시 붙인다.

### 43-3. 서버 — 첫 줄을 떼어 `room_title` 로 (`api/ask-ai.ts`)
- `splitAiTitleLine()` 이 **첫 줄(앞의 빈 줄은 건너뜀)** 이 `제목:`/`제목：` 이면 제목을 떼고 본문만 남긴다. 제목 다듬기는 질문방 제목과 같은 규칙(공백 정리·**40자**)에 AI 가 붙인 따옴표·끝 문장부호만 더 뗀다. 제목 줄이 없거나 비면 지금처럼 동작한다.
- `saveAnswer` 의 PATCH 에 `room_title` 을 **비어 있을 때만** 넣는다(`claimQuestion` 이 돌려준 행의 `room_title` 확인). **이미 원장님이 쓴 제목은 덮어쓰지 않고, `room_published` 는 절대 건드리지 않는다** — 자동 공개 금지.
- 응답 JSON 에 `roomTitle`(있을 때)을 더해 화면이 상태를 맞춘다. 앱 쪽 `src/lib/aiAnswer.ts` 에 같은 함수를 두고 단위 테스트로 규칙을 맞춘다(서버는 import 를 못 한다).

### 43-4. 화면
- 학생: `AiAnswerBlock` → `QuestionAskForm`·`QuestionBoardScreen` 이 AI 답변을 받을 때 `room_title` 도 함께 반영한다(`AiAnswerResult.roomTitle`). 학생 화면에는 제목을 보여 주지 않는다 — 본문만 보인다.
- 관리자: `QuestionsPanel` 은 DB 에서 읽으므로 새로고침하면 「답변 달기」·「✅ AI 답변으로 완료」 창의 **질문방 제목이 AI 키워드로 미리 채워진다**. 공개 스위치는 그대로 꺼진 채 열린다.
- **관리자 목록 배지는 그대로** — 제목이 생겨도 `room_published` 가 아니면 `공개 안 함` 으로 보인다(단위 테스트로 고정).

### 43-5. 검증 (2026-12-09, 커밋 `1481157` · 실서비스 Claude Haiku 5.5 실호출)
임시 학생(`zzAI제목검증`)에 문제 사진 3장을 올려 `POST /api/ask-ai` 를 부르고 DB 를 다시 읽었다.

| 문제 | 과정 | 걸린 시간 | DB `room_title` | 본문에 제목 줄 | 답·확인 | 길이 | 공개 |
|---|---|---|---|---|---|---|---|
| 작도 순서 (교과서 12번) | 중1-2 | 21.5초 | **작도 순서** | 없음 | 있음 | 379자 | false |
| 삼각형 세 변 (16번) | 중2-2 | 9.8초 | **삼각형의 세 변 길이 조건** | 없음 | 있음 | 370자 | false |
| 삼각형 합동 (18번) | 중1-2 | 8.8초 | **삼각형의 합동 조건 SSS** | 없음 | 있음 | 274자 | false |

- 본문 첫 줄은 모두 「구하는 것: …」으로 시작하고 `답:`·`스스로 확인:` 이 그대로 있다. `room_published` 는 셋 다 `false` — **AI 가 제목을 붙여도 공개되지 않는다**.
- `tsc -b --noEmit` · `vite build` 통과. 단위 **1,054건**(**34건** 추가: 제목 떼기 19 · 프롬프트 7 · 서버 소스 8), `tools/check-ask-ai.mjs` **24건**(12 → 24, 가짜 Claude 응답으로 제목 추출·기존 제목 유지·`room_published` 미전송 확인), `tools/check-ai-symbols.mjs` 27건, `ssr-smoke` 370건 통과.
- 검증 데이터는 모두 지웠다 — 학생 59명·질문 32건·공개 20건·제목 21건 그대로이고, **기존 질문 32건의 `room_title`·`room_published`·`room_published_at`·`answered_at` 이 한 건도 바뀌지 않았다**(전후 대조). Storage 검증 폴더도 비었고 임시 학생은 0명.

### 43-6. 알아 둘 것
- **이미 제목이 있는 질문**은 AI 가 덮어쓰지 않는다(원장님이 다듬은 제목 보호). **제목이 없는 응답**(모델이 첫 줄을 안 쓴 경우)은 지금처럼 날짜·메모 폴백을 쓴다.
- 드물게 **선생님이 먼저 답한 질문에 학생이 나중에 AI 풀이를 받으면** 제목이 자동으로 생겨, 그 답변을 다시 열 때 공개 스위치가 「가려요」로 열린다(제목이 있는 미공개 답변 = 가려 둔 답변으로 보는 기존 규칙). 화면에 「학생 화면에서 가려요」가 그대로 보이니 필요하면 켜면 된다. — **2026-12-09 절 44 부터는 선생님 답변이 달린 질문에 AI 풀이를 새로 받을 수 없어 이 경우가 생기지 않는다**(이미 받아 둔 12건만 해당).
- 훈출(`hoonmath-app`)의 AI 풀이는 별도 저장소·별도 프롬프트라 이번에도 손대지 않았다. 같은 제목 지침이 필요하면 세컨폰 피클 쪽에 넘긴다.

## 44. 🚫 선생님 답변을 먼저 받은 질문은 AI 풀이를 막는다 (2026-12-09)

### 44-1. 배경
원장님 지시(2026-12-09 19:38): **"선생님답변을 먼저 받은건 ai답변을 못받게 막아"**.
선생님이 답변을 단 질문에도 학생 화면에 「🤖 AI에게 물어보기」 버튼이 남아 있어, 답변을 받은 뒤에도 AI 풀이를 또 받을 수 있었다. 운영 DB 는 질문 **32건 모두 답변 완료**이고 그중 **12건은 선생님 답변과 AI 풀이가 함께** 있다. **기존 데이터(풀이·제목·공개)는 한 건도 건드리지 않고, 앞으로 답변 완료된 질문에만** 막는다.

### 44-2. 어느 시점에 막히나 — 네 겹
1. **화면** — `canRequestAiAnswer(question)`(=`!isAnswered`)이 false 면 `AiAnswerBlock` 이 버튼 영역을 아예 그리지 않는다(`return null`). 서버 호출도 나가지 않는다. **이미 받아 둔 AI 풀이는 그대로 보여 준다**.
2. **요청** — `readQuestion` 뒤 `question.answered_at` 이 있으면 **409 `answered_by_teacher`**, 메시지 「선생님이 이미 답변을 달았어요. AI 풀이는 필요 없어요.」. Claude 호출도 잠금도 없다.
3. **잠금** — `claimQuestion` 쿼리에 `&answered_at=is.null` 을 더해, 읽은 뒤 답변이 달렸으면 잠금 자체를 못 잡는다. 잠금을 못 잡았을 때 다시 읽어 `answered_at` 이 있으면 같은 409(없으면 지금처럼 `busy`).
4. **저장** — `saveAnswer` 를 조건부 PATCH 로 바꿨다: `&answered_at=is.null&ai_answer=is.null` + `prefer: 'return=representation'`. **0행**이면 풀이를 만드는 사이 선생님이 답한 것이므로 **AI 풀이를 저장하지 않고** 잠금을 풀고 409 `answered_by_teacher` 로 응답한다.

**캐시 응답은 답변 검사보다 앞에 둔다** — 이미 `ai_answer` 가 있는 질문은 답변이 있어도 200 `cached: true` 로 저장된 풀이를 그대로 돌려준다(기존 12건 보존).

### 44-3. 바뀐 파일
- `api/ask-ai.ts` — `QUESTION_FIELDS`·`QuestionRow` 에 `answered_at` 추가, 409 분기(요청·잠금 경합), `claimQuestion`·`saveAnswer` 조건, `MESSAGES.answered_by_teacher`, 저장 0행 처리(잠금 해제).
- `src/lib/questionBoard.ts` — `canRequestAiAnswer(question)`.
- `src/student/AiAnswerBlock.tsx` — 답변 완료 + AI 풀이 없음이면 버튼 영역을 렌더하지 않는다(`JSX.Element | null`).
- `src/lib/aiAnswer.ts`·`src/lib/questions.ts` — `answered_by_teacher` 문구 매핑. `aiErrorMessage` 에서 **status 409 보다 먼저** 검사해야 「만들고 있어요」로 잘못 읽히지 않는다.
- `tools/check-ask-ai.mjs` — 시나리오 5~9 추가, `tools/check-ai-answered-block.mjs` — 실서비스 검증 스크립트(새로 추가).

### 44-4. 검증 (2026-12-09, 커밋 `2b4c6ca` · Vercel `success`)
- `tsc -b --noEmit` · `vite build` 통과. 단위 **1,068건**(**14건** 추가: AI 요청 조건 5 · 오류 문구 2 · 서버 소스 7), `tools/check-ask-ai.mjs` **48건**(24 → 48: 답변 완료 차단·캐시 보존·잠금 경합·쿼리 조건·저장 직전 답변), `tools/check-ai-symbols.mjs` 27건, `ssr-smoke` 370건 통과.
- **실서비스**(`https://sunogong.vercel.app`)에 임시 학생(`zzAI차단검증`)과 질문 3개를 만들어 확인했다.

| 질문 상태 | `POST /api/ask-ai` | DB 결과 |
|---|---|---|
| 선생님 답변 완료 (AI 풀이 없음) | **409 `answered_by_teacher`** | `ai_answer` null · `ai_started_at` null · 답변 시각 그대로 |
| 선생님 답변 + 이미 받은 AI 풀이(기존 12건 모양) | **200 `cached: true`** | 예전 `ai_answer` 그대로 · 답변·풀이 시각 그대로 |
| 답변 대기 | **200** · 제목 「평행선과 선분의 비」 · 370자 | `ai_answer` 저장 · `answered_at` null 유지 · `room_title` 저장 · `room_published` false |

- **화면(360px)**: 답변 완료 카드에는 「AI에게 물어보기」 버튼이 **0개**(AI 풀이 칸도 없음), 답변 대기 카드에는 **1개**. 화면에서 직접 물어보면 풀이가 뜨고 그 카드의 버튼이 사라진다. 스크린샷: `downloads/sunogong-ai-answered-block-360.png`(답변 완료·답변 대기 비교), `downloads/sunogong-ai-answered-block-360-after.png`(풀이를 받은 뒤).
- 검증 데이터는 모두 지웠다 — **학생 59명·질문 32건 그대로**, 임시 학생 0명, Storage 사진도 삭제.
- **기존 12건 보존 확인**: 32건 중 답변+AI 풀이 12 · 답변만 20 · AI 만 0 · 둘 다 없음 0 으로 그대로이고, 잠금(`ai_started_at`)이 남은 질문 0건, `ai_answer` 가 있는데 `ai_answered_at` 이 없는 질문 0건이다.

### 44-5. 알아 둘 것
- 저장 0행은 두 경우(선생님이 답함 / 다른 창이 먼저 저장함) 모두 `answered_by_teacher` 로 응답한다. 다른 창이 먼저 저장한 경우에도 그 창이 만든 풀이가 이미 DB 에 있으니 학생이 새로 볼 것은 없다.
- **이미 받아 둔 AI 풀이는 지우지 않는다**(기존 12건). 선생님 답변 뒤에 AI 풀이를 지우는 것은 이번 지시 범위 밖이라 손대지 않았다.
- 관리자 「✅ AI 답변으로 완료」는 원래 `answered_at` 이 빈 질문만 대상이라 영향이 없다.
- 훈출(`hoonmath-app`)의 AI 풀이는 별도 저장소·별도 서버 함수라 이번에도 손대지 않았다. 같은 규칙이 필요하면 세컨폰 피클 쪽에 넘긴다.

## 45. 📢 관리자 공지 — 앱 안 팝업 · 공지함 · 학생 기기 푸시 (2026-12-09)

### 45-1. 배경
원장님 요청(2026-12-09): **"1.선오공어플깔린폰에 팝업알림(공지)가 가게할수있는지 2.접속중인폰에 알림보낼수있는지"** → 이어 **"푸쉬알림이 가는게 좋겠는데"**, **"1도필요함 접속했을때 공지볼수있게"**.
관리자 `/admin` 에서 공지를 한 번 쓰면 **① 앱에 들어온 폰은 바로 팝업·공지함에서 보고, ② 알림을 켠 폰은 앱을 닫아 둔 동안에도 웹 푸시로 받고, ③ 알림을 꺼 둔 폰도 다음에 들어올 때 팝업에서 본다**. 추가 요금은 없다 (Vercel Hobby + Supabase 무료 한도, 기존 새 질문 알림과 같은 구조).

### 45-2. 어떻게 동작하나
- **DB** — `public.notices`(제목 1~80자 · 본문 1~2,000자 · `active` 로 숨김 · `created_by`)를 더하고, `push_subscriptions` 에 **`audience`**('admin' 새 질문 / 'student' 공지)를 더했다. 기존 2행은 자동으로 `admin`.
  - **이 한 칸이 핵심**이다: 학생이 공지 알림을 켜도 **새 질문 알림은 학생 폰으로 가지 않고**(`api/notify-question.ts` 가 `audience=eq.admin` 만 읽는다), 관리자 폰은 공지 알림을 받지 않는다(`api/notify-notice.ts` 는 `audience=eq.student` 만).
- **관리자** — 「📢 공지」 탭(질문함과 랭킹 사이, 탭 6개). 제목·본문을 쓰고 [공지 보내기] → `notices` insert → `/api/notify-notice` 호출 → **"공지를 올리고 알림을 n대에 보냈어요"** 처럼 결과를 보여 준다. 최근 공지 목록에서 숨기기/다시 보이기/지우기, **공지 알림 켠 학생 기기 수**도 보인다.
- **학생** — 학생이 정해지면 앱 전체에 공지 읽기가 붙는다. 안 본 공지가 있으면 **접속하자마자 팝업**(가장 최근 안 본 공지 + 「안 본 공지가 n개 더 있어요」), [확인] 을 누르면 그 기기에서 다시 뜨지 않는다. 홈 위쪽 **「📢 공지」** 버튼(안 본 수 배지)으로 지난 공지를 모두 본다. 팝업·공지함 아래에 **🔔 새 공지 알림 받기** 토글이 있다.
- **접속 중 새 공지** — 60초마다(그리고 화면이 다시 보일 때) 공지를 다시 읽어 팝업을 띄운다. Supabase Realtime 을 쓰지 않아 비용·설정이 늘지 않는다.

### 45-3. 바뀐 파일
- `supabase/migrate-2026-12-09-notices.sql`(새) — `notices` 표·RLS(anon 전체 허용, 기존 표와 같은 방식)·`push_subscriptions.audience`+check+index. `supabase/schema.sql` 에도 같은 내용을 넣어 새로 만드는 DB 가 같게 나온다.
- `src/lib/noticeBoard.ts`(새) — 순수 규칙: 글자 수 검사·제목/본문 다듬기·「본 공지」 저장 열쇠와 병합(기기별 100개)·안 본 공지 고르기·날짜 문구·푸시 태그/본문/발송 요약.
- `src/lib/notices.ts`(새) — 공지 읽기/쓰기/숨기기/지우기 + `/api/notify-notice` 호출. 표가 없으면(마이그레이션 전) 안내 문구만.
- `src/lib/push.ts` — `enablePush(audience='admin')` 로 구독 저장에 `audience` 포함, `countPushDevices(audience?)`.
- `api/notify-notice.ts`(새) — 관리자 머리글(`x-sunogong-admin`) 확인 → `notices` 읽기 → **학생 구독 전부**에 푸시(제목 「선오공 공지」, 본문=공지 제목, 누르면 `/`, 태그 `sunogong-notice-<id>`), 만료(404/410) 구독 삭제.
- `api/notify-question.ts` — 구독 조회에 **`audience=eq.admin`** 필터.
- `public/sw.js` — 주석만 갱신. 알림 클릭은 이미 서버가 준 `url` 로 가고(없으면 `/admin?tab=questions`), 공지는 태그로 묶인다.
- `src/admin/NoticePanel.tsx`(새)·`src/admin/AdminApp.tsx`·`src/lib/adminSwipe.ts` — 「공지」 탭(7일 안 공지 수 배지, 스와이프 순서 6개).
- `src/student/NoticePopup.tsx`(새)·`src/student/StudentApp.tsx`·`src/student/StudentHomeScreen.tsx` — 공지 읽기 훅(`useNotices`)·자동 팝업·공지함 모달·홈 「📢 공지」 버튼·알림 토글. 모달은 `modalStack` 에 등록해 안드로이드 뒤로가기가 앱을 끄지 않고 창부터 닫는다.

### 45-4. 검증 (2026-12-09, 커밋 `e7641f2`·`0f0d08b`·`0fb594a` · Vercel 배포 확인)
- `tsc -b --noEmit` · `vite build` 통과. **단위 1,129건**(1,068 → 1,129, **61건** 추가: 공지 규칙·푸시 문구·서버 소스·이어받기), `tools/check-ask-ai.mjs` **52건**(48 → 52: 과정 미선택 4), `tools/check-ai-symbols.mjs` 27건, `ssr-smoke` **384건**(370 → 384: 공지 팝업·공지함·과정 미선택 14) 통과.
- **관리자 발송 → DB → 학생 화면**(`tools/check-notice-admin.mjs`, 11건 통과 · 360px):

| 단계 | 결과 |
|---|---|
| `/admin` → 공지 탭 → 제목·내용 → [공지 보내기] | 안내 「공지를 올렸어요. 알림을 켠 학생 기기는 아직 없어서, 앱에 들어오면 팝업·공지함에서 바로 보여요.」 |
| `notices` 표 | 새 글 1건, `active=true`, `created_by=원장님` |
| 학생 앱 접속 | **팝업에 관리자가 쓴 제목·본문**(12월 9일 (수) 20:2x) |
| [숨기기] | `active=false` · 학생 화면 조회(`active=true`)에서 빠짐 |
| [지우기] | 표에서 사라짐 |

- **학생 흐름**(`tools/check-notice.mjs`, 27건 통과): 팝업 제목·본문·날짜 → [확인] → `localStorage` `sunogong:notice:seen:<id>` 에 남고 **다시 열어도 팝업이 또 뜨지 않음** → 홈 「📢 공지」 → 지난 공지 목록·알림 토글 확인. **앱을 켜 둔 채로 공지를 올리면 60초 폴링으로 그 자리에서 팝업이 떴다**(1분 안에 확인).
- **푸시 API**: 관리자 머리글 없이 **401**, 있으면 학생 구독 0대에서 **200 `{sent:0, removed:0, failed:0, devices:0}`**, 잘못된 id 는 **400**. 실제 기기 푸시는 원장님 폰을 건드리지 않으려고 보내지 않았다(구독 0대라 보낼 곳도 없다).
- DB 는 **학생 59명 · 질문 32건 그대로**, 검증용 학생·질문·공지·사진은 모두 지웠다(공지 0건). 스크린샷: `downloads/sunogong-notice-admin-360.png`, `sunogong-notice-admin-popup-360.png`, `sunogong-notice-popup-360.png`, `sunogong-notice-list-360.png`, `sunogong-notice-home-360.png`.

### 45-5. 알아 둘 것
- **기기 하나 = 구독 하나.** 같은 브라우저에서 관리자 알림과 학생 공지 알림을 **둘 다 켜면 마지막에 켠 종류 하나만** 남는다(`endpoint` 가 유일). 원장님 폰에서 학생 화면의 공지 알림을 켜면 그 폰은 새 질문 알림 대신 공지 알림을 받게 되니, **관리자 폰에서는 학생 화면의 알림 토글을 켜지 않는 것**이 좋다(질문함의 「알림 켜기」를 다시 누르면 admin 으로 돌아온다).
- 공지 팝업의 「본 공지」는 **기기(localStorage)** 기준이라, 같은 학생이 다른 폰으로 들어오면 그 폰에서는 한 번 더 뜬다(학생이 답변을 읽음 표시하는 방식과 같은 결).
- 공지를 **숨기거나 지워도 이미 보낸 푸시 알림은 남는다**(알림함은 브라우저가 들고 있다). 급히 정정할 내용은 새 공지를 하나 더 보내는 편이 확실하다.
- 팝업은 공부 타이머 화면 위에도 뜬다 — 접속 중 알림이라는 요청에 맞춘 것이고, 확인을 누르면 타이머는 그대로 이어진다.

## 46. 🏷️ 질문 과정 — 마지막에 고른 과정 이어받기 + 「선택한 과정이 없습니다」 (2026-12-09)

### 46-1. 배경
원장님 지시(2026-12-09): **"과정선택을 안하고 올리면 선택한과정이 없다고 뜨게 하라는거임. 사실상 과정선택을 안하고 올리는 애들이 많은데 그게 다 초1-1임 그렇게 되면 안 되자나"**, 이어 **"과정도 선택 안 하는 경우도 있으니 선택 안 하면 알아서 선택하게 해줘. 물론 AI 답변 눌렀을 때"**.
처음에는 「미리 골라 두지 않기」로 만들었는데, 원장님이 **"질문 올리는 사람은 계속 같은 과정을 올릴 테니 이전에 올린 과정이 질문하기를 누르면 이전 과정이 눌려있어도 되겠다"** 고 정정해 주셔서 **마지막에 고른 과정을 이어받는** 방식으로 바꿨다.

### 46-2. 어떻게 동작하나
1. 질문 폼을 열면 **① 이 기기에 남긴 마지막 과정(`sunogong:last-course:<studentId>`)** → 없으면 **② 이 학생의 가장 최근 질문(`study_questions`)의 `curriculum`** → 둘 다 없으면 **빈 값(선택 안 함)** 으로 시작한다.
2. 학생이 과정 칩을 고르면 그 값을, 질문을 올리면 그 과정을 **그 기기에 남긴다**(다음 질문에 이어진다). 눌러 둔 칩을 한 번 더 누르면 선택이 풀린다.
3. 고르지 않고 올리면 **`curriculum` 은 `null` 로 저장**되고(`courseForSave`), 카드에는 회색 칸 **「선택한 과정이 없습니다」** 가 보인다 — 학생 카드·친구들의 질문방 목록/상세·관리자 질문함 카드 모두 같은 문구(`courseLabel`).
4. **AI 풀이**를 누를 때 과정이 없으면 서버(`api/ask-ai.ts`)가 **학생 학년·학기 기본 과정**으로 고른다(초1·12월 → 초1-2). 고른 과정이 있으면 그 과정이 우선이다. **초1-1 로 잡히는 경로는 없다** — 학년을 모를 때만 `DEFAULT_COURSE`(중1-2)로 간다.
5. 「학년에 맞는 과정 자동 선택(초1-2)」 작은 버튼은 **원할 때만** 누르는 보조 수단이다(강제 아님).

### 46-3. 바뀐 파일
- `src/student/QuestionAskForm.tsx` — 첫 과정을 `''` 로 두고, 열 때 한 번 `readLastCourse` → `latestQuestionCourse` 순서로 채운다(늦게 온 응답이 학생이 고른 값을 덮지 않게 `courseDecided` 로 막는다). 고르면·올리면 `rememberCourse`.
- `src/student/CoursePicker.tsx` — '선택 안 함' 배지, 안내 문구, 선택을 푸는 토글, 「학년에 맞는 과정 자동 선택」 버튼.
- `src/lib/curriculum.ts` — `courseLabel`·`hasCourse`·`NO_COURSE_LABEL`·`lastCourseKey`·`parseLastCourse`·`initialCourse`.
- `src/lib/questions.ts` — `latestQuestionCourse(studentId)`(최근 질문 1건의 과정, 실패하면 조용히 null), `createQuestion` 이 `courseForSave` 로 null 저장.
- `src/student/QuestionBoardScreen.tsx`·`src/student/QuestionRoomScreen.tsx`·`src/admin/QuestionsPanel.tsx` — 과정 칸을 항상 보여 주고, 비면 회색 「선택한 과정이 없습니다」.

### 46-4. 검증 (2026-12-09 · 360px)
- **실서비스**(`tools/check-notice.mjs` 마지막 8건): 저장값·최근 질문이 없는 학생 → 배지 **「선택 안 함」** → 사진만 올려 질문 → DB `curriculum = null`, 카드 **「선택한 과정이 없습니다」** → `초1-1` 을 고르면 `localStorage` `sunogong:last-course:<id> = 초1-1` → 다음 질문이 **초1-1 로 저장** → 다시 열면 **초1-1 이 눌려 있음**(기기 저장값) → 저장값을 지우고 최근 질문을 `초1-2` 로 심으면 **초1-2 를 이어받음**(최근 질문 차선).
- **AI 기본 과정**(`tools/check-ask-ai.mjs` 4건): 과정이 `null` 인 질문 + 학생 학년 `초1` → 잠금·저장 모두 **`curriculum: 초1-2`**(12월 기준), **초1-1 아님**.
- 스크린샷: `downloads/sunogong-course-none-360.png`(선택 안 함), `sunogong-course-none-card-360.png`(카드의 회색 칸), `sunogong-course-recent-360.png`(최근 질문 과정 이어받기).
- 검증용 학생·질문·사진은 모두 지웠다 — **학생 59명 · 질문 32건 그대로**.

### 46-5. 알아 둘 것
- 「마지막 과정」은 **기기 저장값**이라 같은 학생이 다른 폰으로 올리면 그 폰에서는 최근 질문의 과정을 이어받는다(② 경로). 두 기기 모두 없으면 빈 값으로 열린다.
- 최근 질문 조회가 실패해도(네트워크·마이그레이션 전) **조용히 빈 값**으로 열린다 — 질문 올리기를 막지 않는다.
- 기존 질문 32건의 `curriculum` 은 건드리지 않았다. 카드 표시만 바뀌어, 과정이 비어 있던 질문은 이제 **「선택한 과정이 없습니다」** 로 보인다.

## 47. 🧮 중2-2 이하 AI 풀이 — 이차방정식·근호(√) 금지, 닮음비·일차방정식으로 (2026-12-09)

### 47-1. 배경
원장님 지적(2026-12-09 21:42, 지빈이 초1 코드 `3733` 계정에 올린 중2-2 문제 — `attachments/2026-12-09/37519-795a3a60ba614a62b3ceb09d3d1a1e7d.jpg`): AI 풀이가 `(6 − x)² + h² = 18` 에서 정리해 **`x² − 8x + 12 = 0`** 이라는 **이차방정식**을 세우고, 확인 줄에서 **`h = √2`** 라는 **제곱근**을 썼다. 중2-2 학생은 중3-1 「제곱근과 실수」·「이차방정식」을 아직 배우지 않았다.
문제: `AD = 6` 인 직사각형 `ABCD` 의 두 변 `AD`·`BC` 의 중점이 `E`·`F` 이고 `□ABCD ∽ □AEFB`. `DF` 로 접어 `C` 가 `G` 에 오게 했을 때 `G` 에서 `AB`·`AD` 에 내린 수선의 발이 `H`·`I`. `AI` 의 길이 — 답은 **`AI = 2 cm`**.

### 47-2. 넣은 것
1. **과정 범위** (`src/lib/curriculum.ts` 의 `COURSE_AVOID` → `tools/gen-course-scope.mjs` 로 서버 표까지 옮겨 적음)
   `중1-1`·`중1-2`·`중2-1`·`중2-2` 의 「쓰면 안 되는 것」에 **`제곱근·무리수·근호(√)(중3-1)`** 을 `이차방정식(중3-1)` 앞에 넣었다. `중3-1` 부터는 이미 배운 범위라 넣지 않는다(막으면 안 되는 과정).
2. **프롬프트** (`src/lib/aiAnswer.ts` · `api/ask-ai.ts` — 글자까지 같음)
   고른 과정이 **중2-2 이하일 때만** 새 절을 넣는다(`isBelowQuadratic` — `COURSES` 순서에서 `중2-2` 이하, 모르는 과정은 `courseScope` 가 `중1-1` 로 두는 것과 같이 '이하').
```
[과정 — 이차방정식·근호]
· 고른 과정이 중2-2 이하(초등·중1·중2)면 x²이 들어간 이차방정식(x² − 8x + 12 = 0 같은 식)을 세우거나 풀지 않는다. 인수분해·근의 공식도 쓰지 않는다.
· 제곱근 기호(√)도 쓰지 않는다. 변의 길이에서 y² = 18이 나와도 y = 3√2로 바꾸지 않고 y² = 18 그대로 둔다.
· 닮음비에서 y² = 18 같은 제곱값이 나오면 y² 그대로 비례식에 넣어 일차방정식으로 풀어라. 예) 9x = y²(3 − x) = 18(3 − x) → 27x = 54 → x = 2
· 이 절은 답을 길게 만들지 않는다. 3단계·500자 안쪽 그대로 지키고, 근호가 필요한 값은 답으로 쓰지 않는다.
· 처음부터 √·이차방정식 없이 쓰고, 다 쓴 뒤 풀이에 √나 이차방정식(x² + … = 0)이 들어갔는지 확인해서 들어갔으면 그 부분만 고쳐라. 고치기 전 풀이를 다시 함께 쓰지 마.
```
3. **도구 버그** — `tools/gen-course-scope.mjs` 가 표 끝에 `}` 를 하나 더 붙여 `api/ask-ai.ts` 가 빌드되지 않던 것(치환 끝 조각에 닫는 괄호가 이미 들어 있었다)을 고쳤다.

### 47-3. 검증
- 단위 **1,152건**(1,129 → **+23**: 범위 4 · 프롬프트 13 · 서버 소스 6), `tools/check-ask-ai.mjs` **52건**, `tools/check-ai-symbols.mjs` **27건**, `tools/ssr-smoke` **384건**, `tsc -b --noEmit` · `vite build` 통과.
- 새 점검 `tools/check-ai-no-quadratic.mjs` **22건** — 가짜 Claude 응답으로: 중2-2·중1-2 질문의 system 에 절과 금지 문장 5개가 실리고 「쓰면 안 되는 것」에 `제곱근·무리수·근호(√)(중3-1)` 이 들어간다 / **중3-1·공통수학1 에는 절이 없다**(배운 과정을 막지 않음) / 과정을 고르지 않은 질문은 저장된 `중2-2` 로 판정한다.
- **실서비스** `node tools/check-ai-no-quadratic-live.mjs` — 원래 질문의 사진을 그대로 복사해 검증용 학생·질문을 만들고 실제 Haiku 5.5 로 풀게 한 뒤 지운다. **8건 통과**: √ 없음 · `x² … = 0` 없음 · `y = 3√2` 로 바꾸지 않음 · `y² = 18` 그대로 · **답: AI = 2 cm** · 「스스로 확인:」 있음 · 401자 · 반말.
- 커밋 `33913c6`(본체) · `50f40e7`(절 짧게) · `d17e34e`(확인 지시) → Vercel `success`(deployment `3kfiknhEvFZ3HxpTE5HMqCzX215x`).

### 47-4. 그 문제 재생성 (2026-12-09 22:38 KST)
`c2eeb158-8465-46cf-b86e-5aa45b12e581` 의 `ai_answer`·`ai_answered_at`·`ai_started_at` 만 비우고 실서비스 `POST /api/ask-ai` 로 다시 만들었다 — **38.1초 · 456자**. `answered_at`(null)·`room_title`(「접은 도형과 닮음, 피타고라스 정리」)·`room_published`(false)·학생이 누른 `ai_feedback` 은 건드리지 않았다.
```
구하는 것: AI의 길이 (AI = x로 둘게)

1단계: AB = y라 하면 □ABCD ∽ □AEFB이니까 AD : AB = AB : AE야.
6 : y = y : 3
y² = 18

2단계: G에서 AD, AB에 내린 수선의 발을 I, H라 하고 GI = z라 해. 접었으니 DG = y, FG = 3이고, AI = x이므로 DI = 6 − x야. BP = x로 두면 PF = 3 − x야. △IGD ∽ △PFG (AA 닮음)이므로
(6 − x) : (y − z) = y : 3 → yz = 3x
z : (3 − x) = y : 3 → 3z = y(3 − x)
두 번째 식의 양변에 y를 곱하고 yz = 3x, y² = 18을 넣으면
9x = 18(3 − x)
27x = 54
x = 2

답: AI = 2 cm

스스로 확인: x = 2이면 z = 6/y이고, 3z = 18/y = y는 y² = 18과 맞아.
```
- `√` 도 `x² − 8x + 12 = 0` 도 없고, `y² = 18` 을 그대로 비례식에 넣어 **일차방정식 `27x = 54`** 로 `x = 2` 를 얻는다. 손으로 푼 값 `AI = 2 cm` 와 같다.
- 옛 풀이(690자, `x² − 8x + 12 = 0`·`h = √2` 포함) 원문은 `.scratch/old-ai-answers-2026-12-09-noquad.json`(git 제외)에 남겼다 — 되돌리려면 `ai_answer` 만 다시 넣으면 된다.

### 47-5. 알아 둘 것
- **처음 문구로는 실서비스가 60초 상한을 넘겼다.** 절이 길고 「들어갔으면 … 고쳐 써라」였을 때 같은 사진·중2-2 질문이 `504 FUNCTION_INVOCATION_TIMEOUT` 로 두 번 끝났다(중3-1 은 같은 사진 29초, 중2-1 은 13초, 쉬운 중2-2 도형은 9초로 정상). 절을 짧게 줄이고 확인 지시를 **「그 부분만 고쳐라 · 고치기 전 풀이를 다시 함께 쓰지 마」** 로 바꾼 뒤 38초에 끝나 정상 저장됐다.
- 같은 날 **21:32 에 같은 문제를 한 번 더 올린 질문 `c744cb40-1a9a-4fc9-8c83-22d1accbbced`** 의 풀이에는 아직 `y = 3√2` 가 남아 있다(이번 지시는 21:42 질문 하나였고, 지시대로 다른 질문은 건드리지 않았다). 필요하면 같은 방법(비우고 재호출)으로 다시 만들면 된다.
- 근호·이차방정식 금지는 **프롬프트 지침**이라 모델이 어기면 그 글이 그대로 저장된다. 계속 어기면 서버가 `√`·이차방정식이 있는 답을 한 번 더 고쳐 쓰게 하는 장치(재요청)가 다음 후보다 — 지금은 60초 상한 때문에 재요청을 늘리는 데 신중해야 한다.
- 훈출(`hoonmath-app`)의 AI 풀이는 별도 저장소·별도 프롬프트라 이번에 손대지 않았다.

## 48. 🎬 훈개 — R2 chapters.json 자동 연동 + 장면(챕터) 바로가기 (2027-01-01)

### 48-1. 배경
원장님 질문 **"선오공반영은자동인가"** → R2 `chapters.json` 을 런타임에 읽어 자동 반영하는 구조를 제안 → **"ㅇㅇ"** 승인.
그 전까지 `src/data/conceptVideos.json` 은 초5-1 6단원이 `videoUrl: ""`·`ready: false` 인 빈 시드뿐이어서 훈개 탭에 영상이 하나도 없었다.

### 48-2. CORS 확인 — R2 는 브라우저에서 직접 못 읽는다
`curl -I -H "Origin: https://sunogong.vercel.app" https://pub-a876c4a3e999431b9093eb053deeeb11.r2.dev/chapters.json`
→ `200`, 응답에 **`Access-Control-Allow-Origin` 없음**. `OPTIONS` 사전 요청은 **`403 Forbidden`**.
그래서 브라우저가 R2 chapters.json 을 직접 `fetch` 하면 CORS 로 막힌다 → **같은 주소의 Vercel 함수가 서버에서 대신 읽어 넘겨주는 방식**으로 우회했다(서버는 CORS 와 무관).

### 48-3. 어떻게 동작하나
1. 학생이 「훈개」를 열면 `/api/hungae-chapters` 를 한 번 부른다 (Vercel 함수 → R2 chapters.json → `{ version, videos }`).
2. 응답을 학년·학기·단원 목록으로 바꿔 보여 준다 — R2 `course` 코드(`e1-1` = 초1·1학기 … `m3-2` = 중3·2학기)를 학년으로, `videoUrl` 이 있으면 재생 가능, `duration`·`chapters` 도 함께 읽는다.
3. 호출이 실패하면(오프라인·R2 장애·배포 전) **번들된 `src/data/conceptVideos.json`(R2 와 같은 99개 전체 시드)** 으로 조용히 이어서 동작한다. 화면 뿌리 `data-concept-source` 가 `server` / `seed` 로 어느 쪽인지 보여 준다.
4. **자동 반영**: R2 chapters.json 이 바뀌면(영상 추가·제목 수정) 따로 배포하지 않아도 CDN 캐시(60초)가 지나면 다음 접속부터 새 목록이 보인다. (`api/hungae-chapters.ts` 의 `Cache-Control: public, max-age=0, s-maxage=60, stale-while-revalidate=600`)
5. **장면 바로가기**: `chapters` 가 있는 영상(99개 중 49개 — 초1·초2·중1·중2·중3 전부, 초5-1 5단원 포함)은 영상 아래 카드에 「장면 바로가기」 버튼이 나온다. 누르면 `video.currentTime = start` 로 이동해 이어서 재생하고, 지금 재생 중인 장면이 진한 색으로 표시된다. 영상이 아직 안 열렸으면 metadata 가 오면 그때 옮긴다.

### 48-4. 바뀐 파일
- `api/hungae-chapters.ts`(새) — GET 프록시(다른 모듈 import 없음). R2 를 못 읽으면 `502 { ok:false, error:'upstream_failed' }`, GET/HEAD 외엔 `405`.
- `src/lib/conceptVideos.ts` — `parseConceptChaptersPayload()`·`fetchConceptVideosFromServer()`·`bundledConceptVideos()`·`filterConceptVideos()` 추가, `ConceptVideo` 에 `duration?`·`chapters?` 확장. 응답이 JSON 인지 먼저 확인한다(모르는 `/api` 주소는 `index.html` 이 200 으로 온다).
- `src/student/ConceptVideoScreen.tsx` — 열릴 때 서버 목록 시도(실패 시 시드 유지), 장면 바로가기 버튼·현재 장면 강조.
- `src/data/conceptVideos.json` — 최신 R2 `chapters.json`(version 3)의 **99개 전체**를 시드로. 초1~2 23개(v1 URL) + 초3~중3 76개(v2 URL), 영상 길이·챕터 포함.
- `tools/lib-test.ts` — 훈개 단위 검사 **27건** 추가(시드 99개·학년별 단원 수·R2 변환·정렬·거르기·서버 소스·폴백 구조).

### 48-5. 검증 (커밋 `229b393` · Vercel 자동 배포)
- `npm run build`(`tsc -b` 포함) 통과 · 단위 **1,179건** 전부 통과 · `ssr-smoke` **ALL SCREENS RENDERED**.
- 배포 확인: `https://sunogong.vercel.app` 새 번들 **`index-BNpmqNJR.js`**, `GET /api/hungae-chapters` → `200 application/json`, `{ version: 3, videos: 99개 }`, `POST` → `405`. Vercel CDN 이 캐시(`age`·`x-vercel-cache: STALE`)해 주는 것도 확인.
- **실서비스 스모크**(360×780 안드로이드 크롬, 지빈이 코드 `3733`, `/workspace/work/sunogong/.tmp/hungae/prod_check.py`) **17건 전부 통과** · 콘솔 에러 0건:
  - 훈개 열기 → `data-concept-source="server"`(R2 자동연동 목록)
  - **초5-1**: 6개 단원 모두 재생 가능(`준비 중` 배지 0개) · 1단원 「자연수의 혼합 계산」 → `v2/hungae-5-1-unit1-v2.mp4` 재생(1280×720, 119.3초, `readyState 4`)
  - **초1-1**: 5개 단원 · 1단원 「9까지의 수」 → `1-1-unit1.mp4` 재생(108.8초) · 장면 5개(`0:00 생각해 보기`…`1:35 연결과 정리`) · `0:21 개념` 누르면 `currentTime 22.2`·활성 표시 `2`
  - **중1-1**: 4개 단원 · 1단원 「소인수분해」 → `v2/hungae-m1-1-unit1-v2.mp4` 재생(312.9초) · 장면 8개
  - **중3-2** 6개 단원까지 재생 가능 · 360px 가로 넘침 없음(`scrollWidth 360`)
- **폴백**(로컬 dist 에서 `/api/hungae-chapters` 차단) → `data-concept-source="seed"`, 초5-1 6개 단원 그대로 재생 가능.
- 스크린샷: `downloads/sunogong-hungae-prod-cho5-1-list.png` · `sunogong-hungae-prod-cho5-1-play.png` · `sunogong-hungae-prod-cho1-1-chapter.png` · `sunogong-hungae-prod-jung1-1.png`.

### 48-6. 알아 둘 것
- 다른 학생용 경로·데이터·DB 는 건드리지 않았다(바뀐 파일은 훈개 관련 5개뿐).
- R2 버킷에 나중에 CORS 를 걸어 주면 `/api/hungae-chapters` 를 거치지 않고 직접 읽는 방식으로 더 줄일 수 있지만, 지금 구조도 학생 화면 입장에선 같은 주소 한 번 호출이라 차이가 없다(CDN 캐시 덕에 R2·함수 호출은 1분에 최대 1번).
- 챕터가 없는 영상(초3~초6 대부분·중2-1 3개 단원)은 장면 버튼 칸 자체가 안 나온다. 나중에 R2 chapters.json 에 챕터를 채우면 자동으로 나타난다.
- 5-1-unit5(분수의 덧셈과 뺄셈)는 R2 에 챕터가 18개라 버튼이 여러 줄로 나온다.
