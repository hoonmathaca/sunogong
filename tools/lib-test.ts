/** 순수 함수(날짜·집계·랭킹) 점검용 테스트 (개발용) */
import { addDays, formatHMS, formatMinutes, formatMinutesCompact, kstDateString, monthRange, rangeDates, weekRange, weekdayOf, kstDayEndMs, kstMidnightMs, kstDayStartIso } from '../src/lib/time'
import { buildStats, hasScopedLog, indexLogs, longestStreakAllTime, longestStreakInRange, rankByKind, rankEntries, rankValue, scopeLabel, scopeShortLabel, scopedDates, scopedDays, scopedLogMinutes, scopedLogProblems, scopedMinutes, scopedProblems, splitLog, splitPercents, studentsWithoutKind, sumSplits } from '../src/lib/stats'
import { editTotals, editValuesFromLog, normalizeEditValues } from '../src/lib/logEdit'
import {
  academyNameOf,
  buildA4PdfFromJpeg,
  POSTER_MIN_ROW_H,
  posterRowPlan,
  posterStudentLabel,
  rankingPosterFilename,
} from '../src/lib/rankingPoster'
import {
  currentSemester,
  parseSemesterKey,
  rankingPeriodRange,
  semesterChoices,
  semesterKey,
  semesterLabel,
  semesterRange,
  yearChoices,
  yearLabel,
  yearRange,
  type RankingPeriodSelection,
} from '../src/lib/rankingPeriod'

import {
  academyTimeText,
  attendanceLine,
  buildDayView,
  buildDayViews,
  canOpenMonth,
  dayDots,
  dayHasContent,
  dayTotalMinutes,
  dayTotalProblems,
  defaultSelectedDate,
  homeworkTimeText,
  problemsText,
} from '../src/lib/studentCalendar'
import { hasTodayAcademy, problemsAfterAcademyEdit } from '../src/lib/problemsEdit'
import { computeElapsedSeconds, isAcademySessionActive, isHeartbeatStale, pausedSecondsOf } from '../src/lib/session'
import {
  appendProblemDigit,
  autoEndNotice,
  MAX_PROBLEMS,
  PAUSE_AUTO_END_SECONDS,
  PAUSE_CHECK_SECONDS,
  pauseStage,
  pendingProblemQueue,
  pendingProblemSummary,
  PROBLEMS_LIMIT_MESSAGE,
  problemsFromInput,
  problemsOverLimit,
  secondsUntilAutoEnd,
} from '../src/lib/pauseWatch'
import { normalizeKind, pausesOnLeave } from '../src/lib/kinds'
import { bundleFromHtml } from '../src/lib/appUpdate'
import {
  draftProblemsOf,
  draftProblemsText,
  isUploadingPhotos,
  newPhotoItem,
  nextPhotoIndex,
  photoCountOf,
  photoPathsOf,
  photoRoomOf,
  photosToUpload,
  restorePhotoItems,
  shouldReopenDraft,
} from '../src/lib/homeworkPhotos'
import {
  PHOTO_ALBUM_LABEL,
  PHOTO_CAMERA_LABEL,
  isPhotoFile,
  mergePhotoFiles,
  photoRoom,
} from '../src/lib/photoPick'
import {
  CAMERA_FRAME_HEIGHT,
  CAMERA_FRAME_WIDTH,
  CAMERA_SHOT_MAX_SIZE,
  CAMERA_USE_LABEL,
  cameraConstraints,
  cameraErrorMessage,
  cameraFrameSize,
  cameraShotFileName,
  inAppCameraSupported,
} from '../src/lib/camera'
import {
  AI_FEEDBACK_CONFUSED_LABEL,
  AI_FEEDBACK_CONFUSED_NOTICE,
  AI_FEEDBACK_SWITCH_TO_CONFUSED,
  AI_FEEDBACK_SWITCH_TO_UNDERSTOOD,
  AI_FEEDBACK_UNDERSTOOD_LABEL,
  AI_FEEDBACK_UNDERSTOOD_NOTICE,
  AI_FEEDBACK_VALUES,
  aiFeedbackOf,
  ANSWER_BANNER_ACTION,
  ANSWER_BANNER_CONFIRM,
  ANSWER_BANNER_TITLE,
  ANSWER_MEDIA_MAX_BYTES,
  answerBannerCountText,
  answerBannerQuestionLine,
  answerMediaPath,
  answerStateLabel,
  canCompleteWithAi,
  canGiveAiFeedback,
  canRequestAiAnswer,
  cleanupCutoffIso,
  countAiUnderstood,
  countNeedsTeacher,
  countPlainWaiting,
  countUnanswered,
  countUnreadAnswers,
  filterQuestions,
  fitInside,
  formatQuestionTime,
  hasAiAnswer,
  isAiUnderstood,
  isAnswered,
  isCleanupTarget,
  isUnreadAnswer,
  latestUnreadAnswer,
  mediaExtension,
  mediaKindFromPath,
  mediaKindOfFile,
  mergeQuestion,
  needsTeacherAnswer,
  normalizeAnswer,
  normalizeMemo,
  parseAutoCleanup,
  QUESTION_ANSWER_MAX,
  QUESTION_MEMO_MAX,
  QUESTION_STATE_ADMIN_LABEL,
  QUESTION_STATE_LABEL,
  questionImagePath,
  questionStateLabel,
  questionStateOf,
  questionStudent,
  sortQuestionsForAdmin,
  validateAnswerMedia,
} from '../src/lib/questionBoard'
import {
  ROOM_AI_CONFIRMED_NOTE,
  ROOM_AI_NOTE,
  aiAnswerText,
  canPublishToRoom,
  countPublishedRoom,
  fallbackRoomTitle,
  filterRoomQuestions,
  formatRoomDate,
  isRoomPublished,
  matchesRoomQuery,
  normalizeRoomTitle,
  publishedRoomQuestions,
  resolveRoomTitle,
  roomAiNote,
  roomAnswerIsAi,
  roomAnswerIsAiConfirmed,
  roomAnswerText,
  roomAnsweredAtText,
  roomBadgeText,
  roomCountText,
  roomCourse,
  roomDetailSubtitle,
  roomMetaLine,
  roomSubtitle,
  sortRoomQuestions,
} from '../src/lib/questionRoom'
import { isMobileOrTablet, isStudentScreenBlocked, readDeviceFingerprint } from '../src/lib/device'
import {
  adminSessionState,
  cloudItems,
  cloudMotion,
  DEFAULT_NICKNAME,
  displayNickname,
  BLACK_DRAGON,
  CANDY_TICKET_COST,
  canCraftColorDragon,
  canCraftRainbowDragon,
  canExchangeCandy,
  canExchangeCandyPick,
  canExchangeSecretTicket,
  candyExchangeText,
  candyPickCount,
  candyPickLeft,
  candyPickStatusText,
  candyPickText,
  canPickCandyStar,
  normalizeCandyPick,
  pickCandyStar,
  unpickCandyStar,
  COLOR_DRAGON_COST,
  DRAGONS,
  dragonballCountText,
  dragonballDex,
  dragonballIcon,
  dragonballIconCount,
  dragonballKinds,
  dragonballPower,
  dragonballSets,
  dragonballSummaryText,
  dragonballTotal,
  dragonColorKinds,
  dragonCraftText,
  dragonDex,
  dragonIcon,
  dragonName,
  dragonSummaryText,
  dragonTotal,
  dayGrantSubText,
  summarizeDayGrants,
  EMPTY_DRAGONBALLS,
  EMPTY_DRAGONS,
  endProblemsText,
  endStudyAlreadyText,
  endStudyDoneText,
  endStudyKindNotice,
  endStudySummary,
  parseEndProblems,
  normalizeDragonballMap,
  normalizeBlackDragon,
  normalizeDragonMap,
  RAINBOW_DRAGON,
  RAINBOW_DRAGON_COST,
  starListText,
  formatLiveClock,
  grantResultText,
  GRANT_MODE_LABEL,
  grantTargets,
  hasRunningRow,
  liveRanking,
  liveStrip,
  myLivePosition,
  normalizeGrantAmount,
  normalizeNickname,
  normalizeTicketCount,
  BLACK_DRAGON_LEGEND_DISPLAY_LINES,
  BLACK_DRAGON_LEGEND_LINES,
  BLACK_DRAGON_LEGEND_TEXT,
  SECRET_HINT_MARK,
  SECRET_TICKET,
  SHENRON_ICON,
  SHENRON_SUMMON_TITLE,
  summonMessage,
  TICKET_BY_KEY,
  TICKETS,
  ticketChips,
  ticketCounts,
  ticketSummaryText,
  ticketTotal,
  NICKNAME_MAX,
  pausedLabels,
  showsSecretHint,
  tickSeconds,
  uniqueLabels,
  validateNickname,
  type LiveRow,
} from '../src/lib/kintounBoard'
import {
  detectPushPlatform,
  isExpiredSubscription,
  isStandaloneDisplay,
  PUSH_IOS_INSTALL_MESSAGE,
  PUSH_TEST_BODY,
  PUSH_TITLE,
  PUSH_UNSUPPORTED_MESSAGE,
  pushApiErrorMessage,
  pushAvailability,
  pushResultSummary,
  pushStateHint,
  pushStateLabel,
  questionPushBody,
  toSubscriptionRow,
  urlBase64ToUint8Array,
  VAPID_PUBLIC_KEY,
} from '../src/lib/pushBoard'
import {
  detectPlatform,
  fullscreenHint,
  isFullscreenActive,
  isStandaloneApp,
  PIXEL_SHIFT_INTERVAL_MS,
  pixelShift,
  supportsFullscreen,
} from '../src/lib/fullscreen'
import {
  ADMIN_TAB_ORDER,
  SWIPE_BLOCKING_SELECTOR,
  SWIPE_MIN_DISTANCE,
  SWIPE_SCROLL_SLACK,
  SWIPE_SLOPE_RATIO,
  gestureFrom,
  isHorizontalScroller,
  isSingleTouch,
  resolveTabSwipe,
  swipeBlockReason,
  swipeDirection,
  tabAfterSwipe,
  type SwipeNode,
} from '../src/lib/adminSwipe'
import type { Student, StudyLog, StudySession } from '../src/lib/types'
import type { StudyQuestion } from '../src/lib/types'
import type { HomeworkSubmission } from '../src/lib/types'
import {
  HOMEWORK_COMMENT_MAX,
  HOMEWORK_FILTER_LABEL,
  HOMEWORK_NO_PHOTO_CONFIRM,
  HOMEWORK_PHOTO_MAX,
  HOMEWORK_PHOTO_MAX_SIZE,
  HOMEWORK_PHOTO_QUALITY,
  HOMEWORK_PRAISE_CHIPS,
  HOMEWORK_REASON_MAX,
  HOMEWORK_REJECT_CHIPS,
  HOMEWORK_SUBMIT_GUIDE,
  approvedLine,
  approvedProblemsTotalLabel,
  approvedTodayLabel,
  canAddPhotos,
  countPending,
  filterSubmissions,
  formatSubmissionTime,
  hasRejectedPart,
  homeworkPhotoPath,
  homeworkSubmitProblem,
  isReviewed,
  mergePendingItems,
  needsNoPhotoConfirm,
  needsProblemCount,
  nextPendingSubmission,
  normalizeComment,
  normalizeReason,
  pendingApprovalNote,
  pendingHomeworkQueue,
  photoCount,
  rejectReasonText,
  rereviewNotice,
  reviewBlockReason,
  reviewDefaults,
  reviewEditResultText,
  reviewResultText,
  showsTeacherComment,
  sortSubmissionsForAdmin,
  studyWindowText,
  submissionLine,
  submissionStatusLabel,
  submissionStudent,
  submissionSummary,
  submittedProblemsText,
  teacherCommentText,
  toggleChip,
  verdictLabel,
} from '../src/lib/homeworkBoard'
import { pickQuote, QUOTES } from '../src/lib/quotes'
import { commitImeValue, shouldTrimNow } from '../src/lib/imeInput'
import { friendlyError } from '../src/lib/api'
import {
  addLogToDaySum,
  buildMonthGrid,
  cellTimeText,
  dayBreakdown,
  EMPTY_DAY_SUM,
  hasKind,
  monthDaySums,
  monthLabel,
  sumMonth,
} from '../src/lib/calendar'
import {
  bulkConfirmText,
  bulkSentText,
  grantedStars,
  individualSentText,
  panelSentText,
  sendNote,
  uniqueIds,
} from '../src/lib/dragonballSend'
import { createScrollLock } from '../src/lib/bodyScrollLock'
import { createModalStack } from '../src/lib/modalStack'
import { isHeicFile, isHeicName } from '../src/lib/heic'
import {
  COURSES,
  COURSE_GROUPS,
  COURSE_AUTO_PICK,
  COURSE_NONE_CHIP,
  DEFAULT_COURSE,
  LAST_COURSE_PREFIX,
  NO_COURSE_LABEL,
  courseForSave,
  courseGroupLabel,
  courseGroupOf,
  courseLabel,
  courseScope,
  defaultCourseFor,
  gradeOfCourse,
  hasCourse,
  initialCourse,
  isCourse,
  lastCourseKey,
  normalizeCourse,
  parseLastCourse,
  semesterOfMonth,
} from '../src/lib/curriculum'
import {
  canSendNotice,
  countUnseenNotices,
  mergeSeenIds,
  newestUnseen,
  normalizeNoticeBody,
  normalizeNoticeTitle,
  noticeDateText,
  noticeDayText,
  noticeFormError,
  noticeMoreText,
  noticePushBody,
  noticePushSummary,
  noticePushTag,
  noticeSeenKey,
  noticeUnreadText,
  parseSeenIds,
  sortNotices,
  unseenNotices,
  NOTICE_BODY_MAX,
  NOTICE_LIST_LIMIT,
  NOTICE_PUSH_TAG_PREFIX,
  NOTICE_PUSH_TITLE,
  NOTICE_PUSH_URL,
  NOTICE_SEEN_PREFIX,
  NOTICE_TITLE_MAX,
  type Notice,
} from '../src/lib/noticeBoard'
import {
  AI_ANSWER_MAX,
  AI_DAILY_LIMIT,
  AI_DISCLAIMER,
  AI_MODEL,
  aiErrorMessage,
  buildAiSystemPrompt,
  buildAiUserText,
  isBelowQuadratic,
  kstTodayStartIso,
  splitAiTitleLine,
  stripAiMarkdown,
  superscriptExponents,
  toSuperscript,
  trimAiAnswer,
} from '../src/lib/aiAnswer'
import { readFileSync } from 'node:fs'
import {
  CONCEPT_CHAPTERS_ENDPOINT,
  bundledConceptVideos,
  filterConceptVideos,
  isConceptVideoPlayable,
  parseConceptChaptersPayload,
} from '../src/lib/conceptVideos'

let failed = 0
function eq(name: string, actual: unknown, expected: unknown) {
  const a = JSON.stringify(actual)
  const e = JSON.stringify(expected)
  if (a === e) console.log(`ok   ${name}`)
  else {
    failed += 1
    console.log(`FAIL ${name}: got ${a} / expected ${e}`)
  }
}

/* 날짜 계산 (한국은 서머타임 없음) */
eq('addDays 말일', addDays('2026-11-30', 1), '2026-12-01')
eq('addDays 역방향', addDays('2026-03-01', -1), '2026-02-28')
eq('addDays 연말', addDays('2026-12-31', 1), '2027-01-01')
eq('요일(2026-11-19=목)', weekdayOf('2026-11-19'), 4)
eq('이번 주(월요일 시작)', weekRange('2026-11-19'), { start: '2026-11-16', end: '2026-11-19' })
eq('이번 주(일요일)', weekRange('2026-11-22'), { start: '2026-11-16', end: '2026-11-22' })
eq('월 범위(2월)', monthRange('2026-02'), { start: '2026-02-01', end: '2026-02-28' })
eq('월 범위(12월)', monthRange('2026-12'), { start: '2026-12-01', end: '2026-12-31' })
eq('날짜 배열', rangeDates('2026-11-17', '2026-11-19').length, 3)
eq('자정(23:59 KST)', new Date(kstDayEndMs('2026-11-19')).toISOString(), '2026-11-19T14:59:00.000Z')
eq('다음 자정(00:00 KST)', new Date(kstMidnightMs('2026-11-19')).toISOString(), '2026-11-19T15:00:00.000Z')
eq('달 끝 다음 자정', new Date(kstMidnightMs('2026-11-30')).toISOString(), '2026-11-30T15:00:00.000Z')
eq('KST 날짜 문자열', kstDateString(Date.parse('2026-11-19T15:30:00Z')), '2026-11-20')

/* '오늘 쏜 드래곤볼' 하루 경계 — UTC 15:00 가 KST 다음 날 00:00 */
eq('하루 시작(KST)', kstDayStartIso('2026-12-03'), '2026-12-03T00:00:00+09:00')
eq('하루 시작(KST) = 전날 15:00Z', Date.parse(kstDayStartIso('2026-12-03')), Date.parse('2026-12-02T15:00:00Z'))
eq('하루 시작(KST) 이상한 값', kstDayStartIso('2026-12-3'), '')
eq('어제 19:10 KST 는 오늘 것이 아니다', Date.parse('2026-12-02T10:10:48Z') < Date.parse(kstDayStartIso('2026-12-03')), true)
eq('오늘 00:00 KST 는 오늘 것이다', Date.parse('2026-12-02T15:00:00Z') >= Date.parse(kstDayStartIso('2026-12-03')), true)

/* 표시 형식 */
eq('분 표시 60', formatMinutes(60), '1시간')
eq('분 표시 90', formatMinutes(90), '1시간 30분')
eq('분 표시 45', formatMinutes(45), '45분')
eq('분 표시 0', formatMinutes(0), '0분')
eq('짧은 분 표시 90', formatMinutesCompact(90), '1시간30분')
eq('짧은 분 표시 60', formatMinutesCompact(60), '1시간')
eq('짧은 분 표시 5', formatMinutesCompact(5), '5분')
eq('시:분:초', formatHMS(3661), '01:01:01')
eq('시:분:초 0', formatHMS(0), '00:00:00')

/* 연속 일수 */
const dates = ['2026-11-15', '2026-11-16', '2026-11-17', '2026-11-19']
eq('기간 내 최장 연속', longestStreakInRange(dates, '2026-11-15', '2026-11-19'), 3)
eq('기간 밖 제외', longestStreakInRange(dates, '2026-11-17', '2026-11-19'), 1)
eq('역대 최장', longestStreakAllTime(dates), 3)
eq('역대 최장(빈 값)', longestStreakAllTime([]), 0)

/* 연속 학원 공부(평일만) / 연속 숙제 공부(모든 요일) — 2026-12-04 원장님 요청
 * 2026-11-19 목 · 20 금 · 21 토 · 22 일 · 23 월 · 24 화 · 25 수 */
const friMon = ['2026-11-20', '2026-11-23']
eq('평일 연속: 금→월 이어짐', longestStreakInRange(friMon, '2026-11-20', '2026-11-23', { weekdaysOnly: true }), 2)
eq('평일 연속: 모든 요일로 세면 끊김', longestStreakInRange(friMon, '2026-11-20', '2026-11-23'), 1)
eq('평일 연속: 주말 기록은 세지도 끊지도 않음', longestStreakInRange(
  ['2026-11-20', '2026-11-21', '2026-11-22', '2026-11-23'],
  '2026-11-20',
  '2026-11-23',
  { weekdaysOnly: true },
), 2)
eq('평일 연속: 주중이 빠지면 끊김', longestStreakInRange(['2026-11-23', '2026-11-25'], '2026-11-23', '2026-11-25', { weekdaysOnly: true }), 1)
eq('평일 연속: 기간 밖 기록 제외', longestStreakInRange(['2026-11-19', '2026-11-20', '2026-11-23'], '2026-11-20', '2026-11-23', { weekdaysOnly: true }), 2)
eq('역대 평일 연속: 금→월', longestStreakAllTime(friMon, { weekdaysOnly: true }), 2)
eq('역대 평일 연속: 목·금·월', longestStreakAllTime(['2026-11-19', '2026-11-20', '2026-11-23'], { weekdaysOnly: true }), 3)
eq('역대 평일 연속: 같은 날짜 모든 요일로는 목·금 2일에서 끊김', longestStreakAllTime(['2026-11-19', '2026-11-20', '2026-11-23']), 2)
eq('역대 평일 연속: 주말만 있으면 0', longestStreakAllTime(['2026-11-21', '2026-11-22'], { weekdaysOnly: true }), 0)
eq('역대 평일 연속: 주말을 건너뛰고 이어짐', longestStreakAllTime(['2026-11-20', '2026-11-21', '2026-11-22', '2026-11-23'], { weekdaysOnly: true }), 2)
eq('역대 모든 요일 연속: 토·일 2일', longestStreakAllTime(['2026-11-21', '2026-11-22']), 2)
const streakKindIndex = indexLogs([
  { id: 's1', student_id: 'a', date: '2026-11-20', minutes: 60, problems: 10, academy_minutes: 60, academy_problems: 10, homework_minutes: 0, homework_problems: 0, updated_at: '' },
  { id: 's2', student_id: 'a', date: '2026-11-21', minutes: 30, problems: 5, academy_minutes: 0, academy_problems: 0, homework_minutes: 30, homework_problems: 5, updated_at: '' },
  { id: 's3', student_id: 'a', date: '2026-11-23', minutes: 40, problems: 8, academy_minutes: 40, academy_problems: 8, homework_minutes: 0, homework_problems: 0, updated_at: '' },
])
const streakByDate = streakKindIndex.get('a') ?? new Map<string, StudyLog>()
eq('구분별 날짜: 학원', scopedDates(streakByDate, 'academy'), ['2026-11-20', '2026-11-23'])
eq('구분별 날짜: 숙제', scopedDates(streakByDate, 'homework'), ['2026-11-21'])
eq('구분별 날짜: 전체', scopedDates(streakByDate, 'all'), ['2026-11-20', '2026-11-21', '2026-11-23'])
eq('연속 학원(평일): 금·토·월 → 2', longestStreakAllTime(scopedDates(streakByDate, 'academy'), { weekdaysOnly: true }), 2)
eq('연속 숙제(모든 요일): 토 하루 → 1', longestStreakAllTime(scopedDates(streakByDate, 'homework')), 1)

/* 집계 */
const students: Student[] = [
  { id: 'a', name: '가학생', code: '0001', grade: '초6', created_at: '' },
  { id: 'b', name: '나학생', code: '0002', grade: '중1', created_at: '' },
]
const logs: StudyLog[] = [
  { id: 'l1', student_id: 'a', date: '2026-11-17', minutes: 60, problems: 10, updated_at: '' },
  { id: 'l2', student_id: 'a', date: '2026-11-18', minutes: 30, problems: 5, updated_at: '' },
  { id: 'l3', student_id: 'b', date: '2026-11-18', minutes: 90, problems: 20, updated_at: '' },
  { id: 'l4', student_id: 'b', date: '2026-11-01', minutes: 999, problems: 1, updated_at: '' },
]
const index = indexLogs(logs)
const stats = buildStats(students, index, '2026-11-17', '2026-11-19')
eq('누적 시간', stats[0].minutes, 90)
eq('누적 문제', stats[0].problems, 15)
eq('제출 일수', stats[0].submittedDays, 2)
eq('기간 밖 기록 제외', stats[1].minutes, 90)

/* 학원 공부 / 숙제 공부 나눠 집계 */
eq('종류별 값이 없는 예전 기록은 학원 공부', splitLog(logs[0]), {
  academyMinutes: 60,
  academyProblems: 10,
  homeworkMinutes: 0,
  homeworkProblems: 0,
})
const mixedLog: StudyLog = {
  id: 'm1',
  student_id: 'a',
  date: '2026-11-20',
  minutes: 100,
  problems: 40,
  academy_minutes: 70,
  academy_problems: 25,
  homework_minutes: 30,
  homework_problems: 15,
  updated_at: '',
}
eq('학원·숙제 나눠 읽기', splitLog(mixedLog), {
  academyMinutes: 70,
  academyProblems: 25,
  homeworkMinutes: 30,
  homeworkProblems: 15,
})
eq(
  '숙제만 있는 기록(문제는 학원)',
  splitLog({ ...mixedLog, minutes: 4, problems: 47, academy_minutes: 0, academy_problems: 47, homework_minutes: 4, homework_problems: 0 }),
  { academyMinutes: 0, academyProblems: 47, homeworkMinutes: 4, homeworkProblems: 0 },
)
eq('기록 없음', splitLog(null), { academyMinutes: 0, academyProblems: 0, homeworkMinutes: 0, homeworkProblems: 0 })

const splitStats = buildStats(
  [students[0]],
  indexLogs([mixedLog, logs[0]]),
  '2026-11-17',
  '2026-11-20',
)
eq('학생별 학원 합계', [splitStats[0].academyMinutes, splitStats[0].academyProblems], [130, 35])
eq('학생별 숙제 합계', [splitStats[0].homeworkMinutes, splitStats[0].homeworkProblems], [30, 15])
eq('학생별 전체 합계', [splitStats[0].minutes, splitStats[0].problems], [160, 50])
eq('나뉜 값과 합계가 같으면 기타 없음', splitStats[0].otherMinutes, 0)
eq('기간 밖 기록은 종류별로도 제외', buildStats([students[1]], indexLogs([{ ...mixedLog, student_id: 'b', date: '2026-10-01' }]), '2026-11-17', '2026-11-20')[0].academyMinutes, 0)
const summed = sumSplits(splitStats)
eq('합계 집계', [summed.minutes, summed.academyMinutes, summed.homeworkMinutes], [160, 130, 30])
const editedStats = buildStats([students[0]], indexLogs([{ ...mixedLog, minutes: 140 }]), '2026-11-17', '2026-11-20')
eq('합계만 고친 기록은 기타로', editedStats[0].otherMinutes, 40)
eq('기타 합계 집계', sumSplits(editedStats).otherMinutes, 40)

/* 통계 구분 — 모든 통계를 전체 / 학원 공부 / 숙제 공부로 따로 */
eq('구분 이름', [scopeLabel('all'), scopeLabel('academy'), scopeLabel('homework')], ['전체', '🏫 학원 공부', '🏠 숙제 공부'])
eq('짧은 구분 이름', [scopeShortLabel('all'), scopeShortLabel('academy'), scopeShortLabel('homework')], [
  '합계',
  '🏫 학원',
  '🏠 숙제',
])
eq('학생별 학원만', [scopedMinutes(splitStats[0], 'academy'), scopedProblems(splitStats[0], 'academy')], [130, 35])
eq('학생별 숙제만', [scopedMinutes(splitStats[0], 'homework'), scopedProblems(splitStats[0], 'homework')], [30, 15])
eq('학생별 합계', [scopedMinutes(splitStats[0], 'all'), scopedProblems(splitStats[0], 'all')], [160, 50])
eq('하루 기록 학원만', [scopedLogMinutes(mixedLog, 'academy'), scopedLogProblems(mixedLog, 'academy')], [70, 25])
eq('하루 기록 숙제만', [scopedLogMinutes(mixedLog, 'homework'), scopedLogProblems(mixedLog, 'homework')], [30, 15])
eq('하루 기록 합계', [scopedLogMinutes(mixedLog, 'all'), scopedLogProblems(mixedLog, 'all')], [100, 40])
eq('하루 기록 없음', [scopedLogMinutes(null, 'academy'), scopedLogProblems(undefined, 'homework')], [0, 0])
eq('예전 기록(종류 없음)은 학원으로', scopedLogMinutes(logs[0], 'academy'), 60)
eq('그 구분 기록 있는 날', [hasScopedLog(mixedLog, 'academy'), hasScopedLog(mixedLog, 'homework'), hasScopedLog({ ...mixedLog, homework_minutes: 0, homework_problems: 0 }, 'homework'), hasScopedLog(null, 'all')], [true, true, false, false])
eq('문제만 있는 날도 기록으로', hasScopedLog({ ...mixedLog, minutes: 4, academy_minutes: 0, academy_problems: 0, homework_minutes: 0, homework_problems: 12 }, 'homework'), true)
eq('구분별 기록한 날 수', [scopedDays(splitStats[0], 'all'), scopedDays(splitStats[0], 'academy'), scopedDays(splitStats[0], 'homework')], [2, 2, 1])
const kindStudents: Student[] = [
  { id: 'k1', name: '가학생', code: '0201', grade: '초5', created_at: '' },
  { id: 'k2', name: '나학생', code: '0202', grade: '중1', created_at: '' },
  { id: 'k3', name: '다학생', code: '0203', grade: '중2', created_at: '' },
]
const kindLogs: StudyLog[] = [
  { id: 'x1', student_id: 'k1', date: '2026-11-17', minutes: 50, problems: 5, academy_minutes: 50, academy_problems: 5, homework_minutes: 0, homework_problems: 0, updated_at: '' },
  { id: 'x2', student_id: 'k2', date: '2026-11-18', minutes: 40, problems: 4, academy_minutes: 0, academy_problems: 0, homework_minutes: 40, homework_problems: 4, updated_at: '' },
]
const kindIndex = indexLogs(kindLogs)
eq('미제출: 기록 없음', studentsWithoutKind(kindStudents, kindIndex, '2026-11-17', '2026-11-18', 'all').map((s) => s.name), ['다학생'])
eq('미제출: 학원 기록 없는 학생', studentsWithoutKind(kindStudents, kindIndex, '2026-11-17', '2026-11-18', 'academy').map((s) => s.name), [
  '나학생',
  '다학생',
])
eq('미제출: 숙제 기록 없는 학생', studentsWithoutKind(kindStudents, kindIndex, '2026-11-17', '2026-11-18', 'homework').map((s) => s.name), [
  '가학생',
  '다학생',
])
eq('미제출: 기간 안에 기록이 있으면 제외', studentsWithoutKind(kindStudents, kindIndex, '2026-11-17', '2026-11-17', 'academy').map((s) => s.name), [
  '나학생',
  '다학생',
])
eq('미제출: 그날 다른 종류만 있으면 그 종류는 미제출', studentsWithoutKind(kindStudents, kindIndex, '2026-11-18', '2026-11-18', 'academy').map((s) => s.name), [
  '가학생',
  '나학생',
  '다학생',
])

/* 랭킹 — 전체 공부시간 / 학원 공부 / 숙제 공부 / 드래곤볼 따로 */
const rankStudents: Student[] = [
  { id: 'r1', name: '가학생', code: '0101', grade: '초6', created_at: '', dragonball_count: 5 },
  { id: 'r2', name: '나학생', code: '0102', grade: '중1', created_at: '', nickname: '달토끼', dragonball_count: 12 },
  { id: 'r3', name: '다학생', code: '0103', grade: '중1', created_at: '', dragonball_count: 0 },
]
const rankLogs: StudyLog[] = [
  { id: 'q1', student_id: 'r1', date: '2026-11-17', minutes: 100, problems: 10, academy_minutes: 80, academy_problems: 8, homework_minutes: 20, homework_problems: 2, updated_at: '' },
  { id: 'q2', student_id: 'r2', date: '2026-11-17', minutes: 100, problems: 10, academy_minutes: 20, academy_problems: 2, homework_minutes: 80, homework_problems: 8, updated_at: '' },
  { id: 'q3', student_id: 'r3', date: '2026-11-18', minutes: 30, problems: 3, academy_minutes: 30, academy_problems: 3, homework_minutes: 0, homework_problems: 0, updated_at: '' },
]
const rankStats = buildStats(rankStudents, indexLogs(rankLogs), '2026-11-17', '2026-11-19')
eq('랭킹: 전체 공부시간 순서', rankByKind(rankStats, 'all').map((row) => [row.student.name, row.value]), [
  ['가학생', 100],
  ['나학생', 100],
  ['다학생', 30],
])
eq('랭킹: 학원 공부만 따로', rankByKind(rankStats, 'academy').map((row) => [row.student.name, row.value]), [
  ['가학생', 80],
  ['다학생', 30],
  ['나학생', 20],
])
eq('랭킹: 숙제 공부만 따로(0은 빼기)', rankByKind(rankStats, 'homework').map((row) => [row.student.name, row.value]), [
  ['나학생', 80],
  ['가학생', 20],
])
eq('랭킹: 드래곤볼 보유 순서', rankByKind(rankStats, 'dragonball').map((row) => [row.student.name, row.value]), [
  ['나학생', 12],
  ['가학생', 5],
])
eq('랭킹: 드래곤볼 값은 기간과 무관', rankValue(rankStats[0], 'dragonball'), 5)
eq('랭킹: 드래곤볼 없으면 0', rankValue({ ...rankStats[2], student: { ...rankStats[2].student, dragonball_count: undefined } }, 'dragonball'), 0)
eq('랭킹: 드래곤볼 동점은 같은 순위', rankByKind(rankStats.map((stat, i) => ({ ...stat, student: { ...stat.student, dragonball_count: i === 0 ? 9 : i === 1 ? 9 : 0 } })), 'dragonball').map((row) => row.rank), [1, 1])

/* 관리자 기록 수정: 학원·숙제 따로 입력 → 합계 자동 */
const legacyEdit = editValuesFromLog(logs[0])
eq('수정 초기값: 예전 기록은 학원 공부', legacyEdit.values, {
  academyMinutes: 60,
  academyProblems: 10,
  homeworkMinutes: 0,
  homeworkProblems: 0,
})
eq('수정 초기값: 예전 기록 안내', [legacyEdit.filledFromTotal, legacyEdit.filledMinutes], [true, 60])
const mixedEdit = editValuesFromLog(mixedLog)
eq('수정 초기값: 나뉜 기록은 그대로', mixedEdit.values, {
  academyMinutes: 70,
  academyProblems: 25,
  homeworkMinutes: 30,
  homeworkProblems: 15,
})
eq('수정 초기값: 나뉜 기록은 안내 없음', mixedEdit.filledFromTotal, false)
eq(
  '수정 초기값: 모자란 합계는 학원 공부로 채움',
  editValuesFromLog({ ...mixedLog, academy_minutes: 0, academy_problems: 0, homework_minutes: 20, homework_problems: 5 }).values,
  { academyMinutes: 80, academyProblems: 35, homeworkMinutes: 20, homeworkProblems: 5 },
)
eq('수정 초기값: 기록 없음', editValuesFromLog(null).values, {
  academyMinutes: 0,
  academyProblems: 0,
  homeworkMinutes: 0,
  homeworkProblems: 0,
})
eq('수정 합계 = 학원 + 숙제', editTotals({ academyMinutes: 45, academyProblems: 12, homeworkMinutes: 25, homeworkProblems: 8 }), {
  minutes: 70,
  problems: 20,
})
eq('수정 합계: 음수·소수·빈 칸 정리', normalizeEditValues({ academyMinutes: -5, academyProblems: 3.7, homeworkMinutes: 12.9, homeworkProblems: Number.NaN }), {
  academyMinutes: 0,
  academyProblems: 3,
  homeworkMinutes: 12,
  homeworkProblems: 0,
})
eq('수정 저장 뒤 합계가 줄지 않음(예전 기록)', editTotals(legacyEdit.values), { minutes: 60, problems: 10 })
eq('수정 저장 뒤 합계 그대로(나뉜 기록)', editTotals(mixedEdit.values), { minutes: 100, problems: 40 })
eq('수정 저장 뒤 합계 그대로(합계만 고친 기록)', editTotals(editValuesFromLog({ ...mixedLog, minutes: 140 }).values), {
  minutes: 140,
  problems: 40,
})

/* 인바디형 비율 */
eq('비율 3:1', splitPercents(90, 30), { academy: 75, homework: 25 })
eq('비율은 항상 합 100', splitPercents(1, 2), { academy: 33, homework: 67 })
eq('비율(숙제만)', splitPercents(0, 45), { academy: 0, homework: 100 })
eq('비율(기록 없음)', splitPercents(0, 0), { academy: 0, homework: 0 })

/* 랭킹: 동점은 같은 순위, 그 안에서는 제출 일수 많은 학생 먼저 */
const ranking = rankEntries([
  { student: students[0], value: 100, days: 3 },
  { student: students[1], value: 100, days: 5 },
  { student: { ...students[0], id: 'c', name: '다학생' }, value: 50, days: 9 },
])
eq('랭킹 순서', ranking.map((entry) => entry.student.name), ['나학생', '가학생', '다학생'])
eq('랭킹 순위', ranking.map((entry) => entry.rank), [1, 1, 3])
eq('0은 랭킹 제외', rankEntries([{ student: students[0], value: 0, days: 0 }]).length, 0)

/* 타이머 경과 시간 */
const baseSession = {
  id: 's',
  student_id: 'a',
  status: 'running' as const,
  started_at: '2026-11-19T01:00:00Z',
  paused_at: null,
  ended_at: null,
  last_heartbeat_at: '2026-11-19T01:10:00Z',
  paused_seconds: 0,
  auto_pause_count: 0,
  auto_paused_seconds: 0,
  date: '2026-11-19',
  minutes: null,
  problems: null,
  created_at: '2026-11-19T01:00:00Z',
}
const at = (iso: string) => Date.parse(iso)

eq('경과(진행 중)', computeElapsedSeconds(baseSession, at('2026-11-19T01:10:00Z')), 600)
eq(
  '경과(일시정지 시간 제외)',
  computeElapsedSeconds({ ...baseSession, paused_seconds: 120 }, at('2026-11-19T01:10:00Z')),
  480,
)
eq(
  '경과(일시정지 중에는 멈춤)',
  computeElapsedSeconds(
    { ...baseSession, status: 'paused', paused_at: '2026-11-19T01:05:00Z', paused_seconds: 60 },
    at('2026-11-19T03:00:00Z'),
  ),
  240,
)
eq(
  '경과(종료 후 고정)',
  computeElapsedSeconds(
    { ...baseSession, status: 'finished', ended_at: '2026-11-19T01:30:00Z', paused_seconds: 600 },
    at('2026-11-19T09:00:00Z'),
  ),
  1200,
)
eq('경과(최대 5시간)', computeElapsedSeconds(baseSession, at('2026-11-19T10:00:00Z')), 18000)
eq('경과(시작 전)', computeElapsedSeconds(baseSession, at('2026-11-19T00:50:00Z')), 0)
eq('하트비트 끊김(30초 초과)', isHeartbeatStale(baseSession, at('2026-11-19T01:10:31Z')), true)
eq('하트비트 살아있음', isHeartbeatStale(baseSession, at('2026-11-19T01:10:10Z')), false)
eq('하트비트(일시정지 중엔 해당 없음)', isHeartbeatStale({ ...baseSession, status: 'paused' }, at('2026-11-19T05:00:00Z')), false)

/* 학원 등원 중 숙제 시작 차단 (2026-11-28) */
eq('등원 중: 학원 세션 진행 중', isAcademySessionActive({ ...baseSession, kind: 'academy' }), true)
eq('등원 중: 학원 세션 일시정지', isAcademySessionActive({ ...baseSession, kind: 'academy', status: 'paused' }), true)
eq('등원 중: 끝난 학원 세션은 아님', isAcademySessionActive({ ...baseSession, kind: 'academy', status: 'finished' }), false)
eq('등원 중: 숙제 세션은 아님', isAcademySessionActive({ ...baseSession, kind: 'homework' }), false)
eq('등원 중: 종류가 없는 옛 세션은 학원으로 봄', isAcademySessionActive({ ...baseSession, kind: undefined }), true)
eq('등원 중: 세션이 없으면 아님', [isAcademySessionActive(null), isAcademySessionActive(undefined)], [false, false])

/* 쉬는 시간(일시정지) — 30분 알림 · 60분 자동 종료 */
eq('쉬는 시간 상수', [PAUSE_CHECK_SECONDS, PAUSE_AUTO_END_SECONDS], [1800, 3600])
eq('쉬는 시간(진행 중이면 0)', pausedSecondsOf(baseSession, at('2026-11-19T03:00:00Z')), 0)
eq('쉬는 시간(끝난 세션이면 0)', pausedSecondsOf({ ...baseSession, status: 'finished' }, at('2026-11-19T03:00:00Z')), 0)
eq('쉬는 시간(없으면 0)', [pausedSecondsOf(null, at('2026-11-19T03:00:00Z')), pausedSecondsOf(undefined, Date.now())], [0, 0])
eq(
  '쉬는 시간(일시정지 25분 30초)',
  pausedSecondsOf({ ...baseSession, status: 'paused', paused_at: '2026-11-19T01:05:00Z' }, at('2026-11-19T01:30:30Z')),
  1530,
)
eq(
  '쉬는 시간(일시정지 시각이 없으면 0)',
  pausedSecondsOf({ ...baseSession, status: 'paused', paused_at: null }, at('2026-11-19T03:00:00Z')),
  0,
)
eq('단계: 아직', [pauseStage(0), pauseStage(1799)], ['none', 'none'])
eq('단계: 30분 알림', [pauseStage(1800), pauseStage(3599)], ['check', 'check'])
eq('단계: 60분 자동 종료', [pauseStage(3600), pauseStage(9000)], ['auto', 'auto'])
eq('단계: 값이 이상하면 아직', [pauseStage(-5), pauseStage(Number.NaN)], ['none', 'none'])
eq('자동 종료까지', [secondsUntilAutoEnd(0), secondsUntilAutoEnd(1800), secondsUntilAutoEnd(3599)], [3600, 1800, 1])
eq('자동 종료까지(지났으면 0)', [secondsUntilAutoEnd(3600), secondsUntilAutoEnd(7200)], [0, 0])
eq('문제 수 입력값', [problemsFromInput(''), problemsFromInput('0'), problemsFromInput('017')], [0, 0, 17])
eq('문제 수 입력값(문자·최대값)', [problemsFromInput('12a3'), problemsFromInput('12345'), problemsFromInput('-7')], [123, 999, 7])
eq('문제 수 상한: 999까지 글자가 쌓인다', [appendProblemDigit('99', '9'), appendProblemDigit('', '0'), appendProblemDigit('99', '0')], [{ text: '999', blocked: false }, { text: '0', blocked: false }, { text: '990', blocked: false }])
eq('문제 수 상한: 999를 넘는 자리는 막힌다', [appendProblemDigit('999', '1'), appendProblemDigit('999', '0'), appendProblemDigit('100', '0')], [{ text: '999', blocked: true }, { text: '999', blocked: true }, { text: '100', blocked: true }])
eq('문제 수 상한: 값과 안내 문구', [MAX_PROBLEMS, PROBLEMS_LIMIT_MESSAGE], [999, '문제 수는 999개까지 넣을 수 있어요.'])
eq('문제 수 상한: 글자가 아닌 자리는 그대로', appendProblemDigit('12', 'a'), { text: '12', blocked: false })
eq('문제 수 입력: 앞의 0 은 자리표시 — 0 다음 숫자는 0 을 지운다', [appendProblemDigit('0', '5'), appendProblemDigit('0', '0'), appendProblemDigit('', '7'), appendProblemDigit('12', '3')], [{ text: '5', blocked: false }, { text: '0', blocked: false }, { text: '7', blocked: false }, { text: '123', blocked: false }])
eq('문제 수 상한 판정', [problemsOverLimit('999'), problemsOverLimit('1000'), problemsOverLimit(999), problemsOverLimit(''), problemsOverLimit(null), problemsOverLimit('12a')], [false, true, false, false, false, false])

/* 학생이 오늘 학원 공부 문제 수를 직접 수정 (2026-11-23) */
eq('학원 수정: 오늘 학원 기록이 있을 때만', [hasTodayAcademy({ academyMinutes: 30, academyProblems: 0 }), hasTodayAcademy({ academyMinutes: 0, academyProblems: 5 }), hasTodayAcademy({ academyMinutes: 0, academyProblems: 0 }), hasTodayAcademy(null)], [true, true, false, false])
eq('학원 수정: 숙제만 있으면 학원 기록 없음', hasTodayAcademy({ academyMinutes: 0, academyProblems: 0 }), false)
eq('학원 수정: 합계 = 새 학원 + 숙제', [problemsAfterAcademyEdit(12, 5), problemsAfterAcademyEdit(0, 7), problemsAfterAcademyEdit(999, null), problemsAfterAcademyEdit(Number.NaN, 3)], [17, 7, 999, 3])

/* 자동 종료된 지난 공부 — 문제 수를 물어볼 목록 */
const pendingBase: StudySession = {
  ...baseSession,
  status: 'finished',
  kind: 'homework',
  date: '2026-11-21',
  ended_at: '2026-11-21T10:00:00Z',
  minutes: 80,
  problems: null,
  problems_pending: true,
}
const later = { ...pendingBase, id: 'p2', ended_at: '2026-11-21T12:00:00Z' }
const earlier = { ...pendingBase, id: 'p1', ended_at: '2026-11-21T09:00:00Z' }
eq(
  '문제 수 대기 목록: 끝난·미입력·공부한 세션만 오래된 것부터',
  pendingProblemQueue([
    later,
    { ...pendingBase, id: 'running', status: 'running' },
    { ...pendingBase, id: 'done', problems_pending: false, problems: 12 },
    { ...pendingBase, id: 'zero', minutes: 0 },
    earlier,
    later,
  ]).map((session) => session.id),
  ['p1', 'p2'],
)
eq('문제 수 대기 목록(없으면 빈 목록)', [pendingProblemQueue(null), pendingProblemQueue([])], [[], []])
eq(
  '문제 수 대기 목록: 학원 공부는 묻지 않는다 (2026-12-02)',
  pendingProblemQueue([
    { ...pendingBase, id: 'a1' },
    { ...pendingBase, id: 'a2', kind: 'academy' },
    { ...pendingBase, id: 'a3', kind: undefined },
  ]).map((session) => session.id),
  ['a1'],
)
eq('지난 공부 표시', pendingProblemSummary(pendingBase), '11월 21일 (토) · 🏠 숙제 공부 · 1시간 20분 공부')
eq('지난 공부 표시(학원·짧은 공부)', pendingProblemSummary({ ...pendingBase, kind: 'academy', minutes: 25 }), '11월 21일 (토) · 🏫 학원 공부 · 25분 공부')
eq(
  '자동 종료 안내',
  autoEndNotice(70),
  '쉬는 지 60분이 지나서 자동으로 마무리했어요. 1시간 10분 공부한 것으로 저장했고, 푼 문제 수를 입력해 주세요.',
)
eq('자동 종료 안내(0분)', autoEndNotice(0), '쉬는 지 60분이 지나서 자동으로 마무리했어요. 푼 문제 수를 입력해 주세요.')
eq(
  '자동 종료 안내(학원 — 문제 수를 묻지 않는다)',
  autoEndNotice(70, 'academy'),
  '쉬는 지 60분이 지나서 자동으로 마무리했어요. 1시간 10분 공부한 것으로 저장했어요.',
)

/* 근두운 — 닉네임 · 실시간 현황 · 드래곤볼 */
eq('근두운: 닉네임 앞뒤 공백', normalizeNickname('  수학왕  '), '수학왕')
eq('근두운: 닉네임 최대 길이', normalizeNickname('가'.repeat(NICKNAME_MAX + 5)), '가'.repeat(NICKNAME_MAX))
eq('근두운: 빈 닉네임은 null', [normalizeNickname('   '), normalizeNickname(null)], [null, null])
eq('근두운: 닉네임 없으면 수련생', displayNickname(''), DEFAULT_NICKNAME)
eq('근두운: 닉네임이 있으면 그대로', displayNickname(' 달토끼 '), '달토끼')
eq('근두운: 10자 넘으면 저장 안 함', validateNickname('가'.repeat(NICKNAME_MAX + 1)).ok, false)
eq('근두운: 빈 값은 수련생으로 되돌리기', validateNickname('  '), { ok: true, value: null })
eq('근두운: 닉네임 줄바꿈은 공백으로', validateNickname('수학\n왕'), { ok: true, value: '수학 왕' })

eq('근두운: 시간 표시(0)', formatLiveClock(0), '00:00')
eq('근두운: 시간 표시(65초)', formatLiveClock(65), '01:05')
eq('근두운: 시간 표시(한 시간 넘음)', formatLiveClock(3725), '1:02:05')
eq('근두운: 흐른 시간 더하기(공부 중)', tickSeconds({ status: 'running', seconds: 60 }, 1000, 11_000), 70)
eq('근두운: 쉬는 중은 그대로', tickSeconds({ status: 'paused', seconds: 60 }, 1000, 11_000), 60)
eq('근두운: 시간은 5시간에서 멈춤', tickSeconds({ status: 'running', seconds: 17_990 }, 0, 60_000), 18000)

const liveRows: LiveRow[] = [
  { nickname: '수련생', status: 'running', started_at: '2026-11-21T01:00:00Z', seconds: 600 },
  { nickname: '수련생', status: 'running', started_at: '2026-11-21T00:30:00Z', seconds: 1800 },
  { nickname: '달토끼', status: 'running', started_at: '2026-11-21T01:10:00Z', seconds: 600, is_me: true },
  { nickname: '느림보', status: 'paused', started_at: '2026-11-21T01:20:00Z', seconds: 120 },
]
eq('근두운: 같은 이름은 A·B 로 구분', uniqueLabels(liveRows), ['수련생 B', '수련생 A', '달토끼', '느림보'])
eq('근두운: 구름은 공부 중인 사람만', cloudItems(liveRows).clouds.map((c) => c.label), ['수련생 A', '수련생 B', '달토끼'])
eq('근두운: 구름 개수 넘치면 외 N명', cloudItems(liveRows, 2), {
  clouds: [
    { label: '수련생 A', seconds: 1800, isMe: false },
    { label: '수련생 B', seconds: 600, isMe: false },
  ],
  hidden: 1,
})
eq('근두운: 타이머 줄 인원은 서버 값', liveStrip(liveRows, 5, 2).count, 5)
eq('근두운: 타이머 줄 이름·외 N명', liveStrip(liveRows, 3, 2), {
  count: 3,
  items: [
    { label: '수련생 A', seconds: 1800, isMe: false },
    { label: '수련생 B', seconds: 600, isMe: false },
  ],
  hidden: 1,
})
eq('근두운: 서버 인원이 없으면 줄에서 셈', liveStrip(liveRows, null, 2).count, 3)
eq('근두운: 타이머 줄 내 이름 표시', liveStrip(liveRows, 3, 3).items.map((item) => item.isMe), [false, false, true])
eq('근두운: 실시간 순위(멈추지 않은 사람만, 동점은 같은 순위)', liveRanking(liveRows).map((row) => [row.position, row.label]), [
  [1, '수련생 A'],
  [2, '수련생 B'],
  [2, '달토끼'],
])
eq('근두운: 내 순위', myLivePosition(liveRows), { position: 2, total: 3 })
eq('근두운: 공부 중이 아니면 내 순위 없음', myLivePosition([liveRows[3]]), null)
/* 타이머 줄 — 내 세션이 서버 현황에 실렸는지(막 시작한 순간 판단) */
eq('근두운: 내 세션이 공부 중으로 실림', hasRunningRow(liveRows), true)
eq('근두운: 내가 쉬는 중이면 실린 것으로 보지 않음', hasRunningRow([liveRows[3]]), false)
eq('근두운: 내가 아직 안 실린 현황', hasRunningRow(liveRows.slice(0, 2)), false)
eq('근두운: 줄이 비어 있으면 당연히 없음', hasRunningRow([]), false)
eq('근두운: 잠깐 쉬는 이름', pausedLabels(liveRows), ['느림보'])
eq('근두운: 구름마다 다른 박자', cloudMotion(0).duration, '3.80s')
eq('근두운: 박자는 초 단위', [cloudMotion(1).duration.endsWith('s'), cloudMotion(2).drift.endsWith('s'), cloudMotion(3).delay.startsWith('-')], [true, true, true])

eq('드래곤볼: 아이콘은 12개까지', dragonballIconCount(20), { filled: 12, extra: 8 })
eq('드래곤볼: 적으면 그대로', dragonballIconCount(5), { filled: 5, extra: 0 })
eq('드래곤볼: 세트 계산(15개)', dragonballSets(15), { sets: 2, rest: 1 })
eq('드래곤볼: 개수 표시', dragonballCountText(0), '0개')
eq('드래곤볼: 쏠 개수는 1~99', [normalizeGrantAmount(0), normalizeGrantAmount(150), normalizeGrantAmount('3.7'), normalizeGrantAmount('abc')], [1, 99, 3, 1])
eq('드래곤볼: 쏠 대상은 공부 중인 학생', grantTargets(liveRows, false).map((row) => row.status), ['running', 'running', 'running'])
eq('드래곤볼: 쉬는 중 포함', grantTargets(liveRows, true).length, 4)
eq('드래곤볼: 결과 안내(전체)', grantResultText(3, 2, 'all'), '공부 중인 3명에게 드래곤볼 2개씩 랜덤으로 쏘았어요!')
eq('드래곤볼: 결과 안내(개별)', grantResultText(1, 1, 'single'), '드래곤볼 1개를 쏘았어요.')
eq('드래곤볼: 결과 안내(개별·성구)', grantResultText(1, 2, 'single', [7, 4]), '드래곤볼 2개 — 7성구 · 4성구')
eq('드래곤볼: 받을 학생 없음', grantResultText(0, 1, 'all'), '드래곤볼을 받을 학생이 없어요.')

/* '오늘 쏜 드래곤볼' — 최근 12건(이력 목록)을 더하던 오류의 회귀 점검 (2026-12-03) */
eq(
  '오늘 쏜: 오늘 기록만 더한다',
  summarizeDayGrants([
    { student_id: 'a', amount: 1 },
    { student_id: 'b', amount: 1 },
    { student_id: 'c', amount: 1 },
  ]),
  { grants: 3, amount: 3, students: 3 },
)
eq('오늘 쏜: 한 학생 여러 번은 1명', summarizeDayGrants([{ student_id: 'a', amount: 2 }, { student_id: 'a', amount: 1 }]), {
  grants: 2,
  amount: 3,
  students: 1,
})
eq('오늘 쏜: 기록 없으면 0개', summarizeDayGrants([]), { grants: 0, amount: 0, students: 0 })
eq('오늘 쏜: null 이어도 터지지 않는다', summarizeDayGrants(null), { grants: 0, amount: 0, students: 0 })
eq('오늘 쏜: 이상한 개수는 0으로', summarizeDayGrants([{ student_id: 'a', amount: Number.NaN }]), {
  grants: 1,
  amount: 0,
  students: 1,
})
eq('오늘 쏜: 카드 아래 문구', dayGrantSubText({ grants: 5, amount: 5, students: 5 }), '5번 기록 · 5명')
eq('오늘 쏜: 아직 없으면', dayGrantSubText({ grants: 0, amount: 0, students: 0 }), '아직 없어요')

/* 1~7성구 도감 */
const dexSample = { '1': 0, '2': 0, '3': 0, '4': 2, '5': 0, '6': 1, '7': 0 }
eq('성구: 없는 값은 0으로', normalizeDragonballMap(null), { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0 })
eq('성구: 이상한 값은 0으로', normalizeDragonballMap({ '4': -3, '6': '2', '9': 5, '7': 'abc' })[6], 2)
eq('성구: 9성구 키는 버린다', Object.keys(normalizeDragonballMap({ '9': 5 })), ['1', '2', '3', '4', '5', '6', '7'])
eq('성구: 총 개수', dragonballTotal(dexSample), 3)
eq('성구: 모은 종류 수', dragonballKinds(dexSample), 2)
eq('성구: 빈 도감', [dragonballTotal(EMPTY_DRAGONBALLS), dragonballKinds(EMPTY_DRAGONBALLS)], [0, 0])
eq('성구: 요약 문구', dragonballSummaryText(dexSample), '3개 · 2/7종 수집')
eq('성구: 도감은 일곱 칸', dragonballDex(dexSample).map((slot) => [slot.stars, slot.count, slot.owned]), [
  [1, 0, false],
  [2, 0, false],
  [3, 0, false],
  [4, 2, true],
  [5, 0, false],
  [6, 1, true],
  [7, 0, false],
])
eq('성구: 아이콘 주소', [dragonballIcon(1), dragonballIcon(4), dragonballIcon(7)], [
  '/dragonballs/1.png',
  '/dragonballs/4.png',
  '/dragonballs/7.png',
])
eq('성구: 아이콘 주소는 1~7로 제한', [dragonballIcon(0), dragonballIcon(9), dragonballIcon(3.7)], [
  '/dragonballs/1.png',
  '/dragonballs/7.png',
  '/dragonballs/3.png',
])
eq('성구: 목록 글(중복은 ×N)', starListText([1, 1, 1, 4, 6]), '1성구 ×3 · 4성구 · 6성구')
eq('성구: 목록 글(두 개)', starListText([7, 4]), '7성구 · 4성구')
eq('성구: 목록 글(없음)', starListText([]), '')
eq('성구: 목록 글은 네 종까지', starListText([1, 2, 3, 4, 5]), '1성구 · 2성구 · 3성구 · 4성구 외 1종')
eq('드래곤볼: 이력 표시', [GRANT_MODE_LABEL.all, GRANT_MODE_LABEL.single], ['전체 일괄', '개별'])

/* 일반용 7종 — 1~7성구를 하나씩 합쳐서 뽑는다 */
const fullSet = { '1': 1, '2': 2, '3': 1, '4': 1, '5': 1, '6': 1, '7': 1 }
eq('일반용: 1~7성구를 다 모으면 뽑을 수 있다', canCraftColorDragon(fullSet), true)
eq('일반용: 한 종류라도 없으면 못 뽑는다', canCraftColorDragon({ ...fullSet, '3': 0 }), false)
eq('일반용: 빈 도감은 못 뽑는다', canCraftColorDragon(EMPTY_DRAGONBALLS), false)
eq('일반용: 이상한 값은 못 뽑는다', canCraftColorDragon(null), false)
eq('일반용: 뽑는 값은 성구 7개', COLOR_DRAGON_COST, 7)
eq('일반용: 일곱 색', DRAGONS.map((dragon) => dragon.key), ['red', 'orange', 'yellow', 'green', 'blue', 'navy', 'purple'])
eq('일반용: 이름', DRAGONS.map((dragon) => dragon.name), ['빨간용', '주황용', '노란용', '초록용', '파란용', '남용', '보라용'])

const dragonsSample = { red: 2, orange: 0, yellow: 1, green: 0, blue: 0, navy: 0, purple: 3 }
eq('일반용: 맵 정리(없는 값 0, 소수 버림)', normalizeDragonMap({ red: '2', blue: -1, green: 1.9 }), {
  red: 2,
  orange: 0,
  yellow: 0,
  green: 1,
  blue: 0,
  navy: 0,
  purple: 0,
})
eq('일반용: 빈 맵', normalizeDragonMap(null), EMPTY_DRAGONS)
eq('일반용: 총 마리 수', dragonTotal(dragonsSample), 6)
eq('일반용: 모은 색 수', dragonColorKinds(dragonsSample), 3)
eq('일반용: 요약 문구', dragonSummaryText(dragonsSample), '6마리 · 3/7색')
eq(
  '일반용: 도감 일곱 칸',
  dragonDex(dragonsSample).map((slot) => [slot.key, slot.count, slot.owned]),
  [
    ['red', 2, true],
    ['orange', 0, false],
    ['yellow', 1, true],
    ['green', 0, false],
    ['blue', 0, false],
    ['navy', 0, false],
    ['purple', 3, true],
  ],
)
eq('일반용: 이름 찾기', [dragonName('navy'), dragonName('x')], ['남용', '드래곤'])
eq('일반용: 아이콘 주소', dragonIcon('purple'), '/dragonballs/dragon-purple.png')
eq('일반용: 태어난 안내', dragonCraftText('red'), '빨간용이 태어났어요!')

/* 무지개용 — 일반용 7종을 하나씩 합친다 */
const oneEach = { red: 1, orange: 1, yellow: 1, green: 1, blue: 1, navy: 1, purple: 1 }
eq('무지개용: 7종을 다 모으면 만들 수 있다', canCraftRainbowDragon(oneEach), true)
eq('무지개용: 한 색이 없으면 못 만든다', canCraftRainbowDragon({ ...oneEach, purple: 0 }), false)
eq('무지개용: 빈 맵은 못 만든다', canCraftRainbowDragon(EMPTY_DRAGONS), false)
eq('무지개용: 합성 값은 7마리', RAINBOW_DRAGON_COST, 7)
eq('무지개용: 이름', RAINBOW_DRAGON.name, '무지개용')
eq('무지개용: 아이콘은 신룡', [RAINBOW_DRAGON.icon, SHENRON_ICON], ['/dragonballs/shenron.png', '/dragonballs/shenron.png'])
eq('무지개용: 합친 뒤 안내', summonMessage(2, 5), '일반용 7종을 합쳐 무지개용 2마리째를 만들었어요. 남은 일반용은 5마리!')
eq('무지개용: 등장 제목', SHENRON_SUMMON_TITLE, '짜잔! 무지개용 등장!')

/* 교환권 — 사탕 · 1,000P · 10,000P */
eq('사탕: 성구 2개면 바꿀 수 있다', [canExchangeCandy({ '1': 2 }), canExchangeCandy({ '1': 1 }), canExchangeCandy(EMPTY_DRAGONBALLS)], [true, false, false])
eq('사탕: 1장에 성구 2개', CANDY_TICKET_COST, 2)
eq(
  '교환권: 개수 정리',
  [normalizeTicketCount(2), normalizeTicketCount(-1), normalizeTicketCount('3'), normalizeTicketCount(null)],
  [2, 0, 3, 0],
)
eq(
  '교환권: 세 종류 읽기',
  ticketCounts({ candy_tickets: 1, point_1000_tickets: 2, point_10000_tickets: 0 }),
  { candy: 1, point1000: 2, point10000: 0, secret: 0 },
)
eq('교환권: 합계', ticketTotal({ candy: 1, point1000: 2, point10000: 3, secret: 0 }), 6)
eq(
  '교환권: 요약(0장은 뺀다)',
  ticketSummaryText({ candy: 1, point1000: 0, point10000: 2, secret: 0 }),
  '사탕교환권 1장 · 10,000포인트 교환권 2장',
)
eq(
  '교환권: 아무것도 없음',
  ticketSummaryText({ candy: 0, point1000: 0, point10000: 0, secret: 0 }),
  '아직 교환권이 없어요',
)
eq(
  '교환권: 이름',
  [TICKET_BY_KEY.candy.name, TICKET_BY_KEY.point1000.name, TICKET_BY_KEY.point10000.name],
  ['사탕교환권', '1,000포인트 교환권', '10,000포인트 교환권'],
)
eq('교환권: 세 종류 순서', TICKETS.map((ticket) => ticket.key), ['candy', 'point1000', 'point10000'])
eq('사탕: 바꾼 성구 안내', candyExchangeText([5, 5]), '5성구 · 5성구 → 사탕교환권 1장으로 바꿨어요!')
eq('사탕: 성구가 안 오면 짧게', candyExchangeText(null), '사탕교환권 1장으로 바꿨어요!')

/* 사탕교환권: 쓸 성구 2개를 학생이 직접 고른다 */
const pickStars = { '1': 1, '2': 0, '3': 2, '4': 0, '5': 3, '6': 0, '7': 0 }
eq(
  '사탕고르기: 고른 목록 정리 — 1~7성구만, 두 개까지',
  [normalizeCandyPick([3, 3]), normalizeCandyPick([0, 8, 5]), normalizeCandyPick(null), normalizeCandyPick(['3', 7.9])],
  [[3, 3], [5], [], [3, 7]],
)
eq('사탕고르기: 같은 성구 2개도 고를 수 있다', pickCandyStar(pickStars, [3], 3), [3, 3])
eq('사탕고르기: 가진 개수를 넘겨 고를 수 없다', pickCandyStar(pickStars, [1], 1), [1])
eq('사탕고르기: 없는 성구는 못 고른다', [canPickCandyStar(pickStars, [], 2), canPickCandyStar(pickStars, [], 4)], [false, false])
eq('사탕고르기: 없는 성구를 골라도 그대로', pickCandyStar(pickStars, [], 4), [])
eq('사탕고르기: 두 개를 고르면 더 못 고른다', [canPickCandyStar(pickStars, [3, 5], 5), canPickCandyStar(pickStars, [3, 3], 5)], [false, false])
eq('사탕고르기: 서로 다른 성구 두 개', pickCandyStar(pickStars, [1], 5), [1, 5])
eq(
  '사탕고르기: 고른 칸 하나만 빼기',
  [unpickCandyStar([3, 3], 0), unpickCandyStar([3, 3], 1), unpickCandyStar([1, 5], 9)],
  [[3], [3], [1, 5]],
)
eq(
  '사탕고르기: 두 개를 다 골랐을 때만 바꿀 수 있다',
  [canExchangeCandyPick(pickStars, [3, 3]), canExchangeCandyPick(pickStars, [1, 5]), canExchangeCandyPick(pickStars, [3]), canExchangeCandyPick(pickStars, [])],
  [true, true, false, false],
)
eq('사탕고르기: 가진 개수보다 많으면 바꿀 수 없다', canExchangeCandyPick(pickStars, [1, 1]), false)
eq(
  '사탕고르기: 남은 개수',
  [candyPickLeft(pickStars, [3], 3), candyPickLeft(pickStars, [3, 3], 3), candyPickLeft(pickStars, [5], 3), candyPickLeft(pickStars, [], 2)],
  [1, 0, 2, 0],
)
eq(
  '사탕고르기: 상태 문구',
  [candyPickStatusText([]), candyPickStatusText([3]), candyPickStatusText([1, 5])],
  ['2개 더 고르세요', '1개 더 고르세요', '2개를 다 골랐어요'],
)
eq(
  '사탕고르기: 고른 성구 이름',
  [candyPickText([3, 3]), candyPickText([5, 1]), candyPickText([])],
  ['3성구 · 3성구', '5성구 · 1성구', '아직 고르지 않았어요'],
)
eq('사탕고르기: 칸별 고른 개수', [candyPickCount([3, 3], 3), candyPickCount([1, 5], 3)], [2, 0])

/* 히든 검은용 · 시크릿쿠폰 — 가진 학생에게만 화면에 보인다 */
eq('히든: 이름·아이콘', [BLACK_DRAGON.name, BLACK_DRAGON.icon], ['검은용', '/dragonballs/dragon-black.png'])
eq('히든: 마리 수 정리', [normalizeBlackDragon(2), normalizeBlackDragon(-1), normalizeBlackDragon(null)], [2, 0, 0])
eq('히든: 검은용이 있으면 바꿀 수 있다', [canExchangeSecretTicket(1), canExchangeSecretTicket(0)], [true, false])
eq('히든: 시크릿쿠폰 이름', [SECRET_TICKET.name, SECRET_TICKET.icon], ['시크릿쿠폰', '/dragonballs/ticket-secret.png'])
eq(
  '히든: 교환권 세 장에는 시크릿쿠폰이 없다',
  ticketChips({ candy: 1, point1000: 0, point10000: 0, secret: 0 }).map((ticket) => ticket.key),
  ['candy', 'point1000', 'point10000'],
)
eq(
  '히든: 가진 학생에게만 시크릿쿠폰 칩',
  ticketChips({ candy: 0, point1000: 0, point10000: 0, secret: 2 }).map((ticket) => ticket.key),
  ['candy', 'point1000', 'point10000', 'secret'],
)
eq('히든: 교환권 합계에 시크릿 포함', ticketTotal({ candy: 1, point1000: 0, point10000: 0, secret: 2 }), 3)
eq(
  '히든: 요약 문구에 시크릿 포함',
  ticketSummaryText({ candy: 0, point1000: 0, point10000: 0, secret: 1 }),
  '시크릿쿠폰 1장',
)

/* 홈의 `???` 칸과 검은용 등장 창의 전설 — 2026-12-08 원장님 지시
 *   · 홈에는 `???` 만, 전설 세 줄은 검은용이 나온 순간의 등장 창에서만 보여 준다. */
eq('힌트: 홈 칸은 물음표만', SECRET_HINT_MARK, '???')
eq('힌트: 검은용이 없으면 보인다', [showsSecretHint(0), showsSecretHint(undefined), showsSecretHint(null)], [true, true, true])
eq('힌트: 검은용이 있으면 숨긴다', [showsSecretHint(1), showsSecretHint('2')], [false, false])
eq(
  '힌트: 전설 문구에 보유 수·시크릿쿠폰·확률 숫자는 없다',
  [
    BLACK_DRAGON_LEGEND_TEXT.includes('시크릿'),
    BLACK_DRAGON_LEGEND_TEXT.includes('마리'),
    BLACK_DRAGON_LEGEND_TEXT.includes('교환'),
    /\d+\s*분의|\d\s*\/\s*[\d,]+|0\.\d|퍼센트|%/.test(BLACK_DRAGON_LEGEND_TEXT),
  ],
  [false, false, false, false],
)
eq(
  '힌트: 전설 문구 세 줄·순서',
  [
    BLACK_DRAGON_LEGEND_LINES.length,
    BLACK_DRAGON_LEGEND_LINES[0].includes('전설'),
    BLACK_DRAGON_LEGEND_LINES[1].includes('블랙드래곤'),
    BLACK_DRAGON_LEGEND_LINES[2].includes('밤'),
  ],
  [3, true, true, true],
)
eq('힌트: 블랙드래곤(검용) 표기', BLACK_DRAGON_LEGEND_TEXT.includes('블랙드래곤(검용)'), true)

/* 등장 창의 표시 줄 — 뜻은 그대로, 어절에서 끊는다 (2026-12-08) */
eq(
  '힌트: 표시 줄 다섯 줄',
  BLACK_DRAGON_LEGEND_DISPLAY_LINES.length,
  5,
)
eq(
  '힌트: 표시 줄을 이으면 같은 전설',
  BLACK_DRAGON_LEGEND_DISPLAY_LINES.join(' '),
  BLACK_DRAGON_LEGEND_TEXT,
)
eq(
  '힌트: 표시 줄에 외톨이 줄(한 어절) 없음',
  BLACK_DRAGON_LEGEND_DISPLAY_LINES.filter((line) => line.split(' ').length < 2),
  [],
)
eq(
  '힌트: 표시 줄은 모두 문장부호 뒤·어절 경계에서 끊는다',
  BLACK_DRAGON_LEGEND_DISPLAY_LINES.every((line) => !line.startsWith(' ') && !line.endsWith(' ')),
  true,
)
eq('힌트: 마지막 표시 줄', BLACK_DRAGON_LEGEND_DISPLAY_LINES[4], '이 자리 저 자리 옮겨 다닌다고 해.')

/* 드래곤볼 힘 — 바꿔도 랭킹이 급격히 떨어지지 않게 쓴 만큼 센다 */
eq('드래곤볼 힘: 일반용 1마리 = 성구 7개', dragonballPower({ dragonballs: { '1': 1, '2': 2 }, dragons: { red: 1 } }), 10)
eq('드래곤볼 힘: 무지개용 1마리 = 성구 49개', dragonballPower({ dragons: { red: 1 }, rainbow_dragon_count: 1 }), 56)
eq('드래곤볼 힘: 남은 성구만', dragonballPower({ dragonballs: { '1': 1, '2': 2 } }), 3)
eq('드래곤볼 힘: 성구 맵이 없으면 개수로', dragonballPower({ dragonball_count: 4, dragons: { blue: 1 } }), 11)
eq(
  '랭킹: 일반용으로 바꾼 학생이 앞선다',
  rankByKind(
    [
      { ...rankStats[0], student: { ...rankStats[0].student, dragonball_count: 4, dragonballs: { '1': 4 } } },
      {
        ...rankStats[1],
        student: { ...rankStats[1].student, dragonball_count: 0, dragonballs: EMPTY_DRAGONBALLS, dragons: { red: 1 } },
      },
    ],
    'dragonball',
  ).map((row) => row.student.name),
  ['나학생', '가학생'],
)

eq('관리자: 학원 공부는 그대로 공부 중', adminSessionState({ ...baseSession, kind: 'academy' }, at('2026-11-19T01:10:00Z')).status, 'running')
eq(
  '관리자: 숙제 공부가 30초 넘게 신호가 없으면 쉬는 중',
  adminSessionState({ ...baseSession, kind: 'homework' }, at('2026-11-19T01:10:31Z')).status,
  'paused',
)
eq(
  '관리자: 쉬는 중으로 보면 시간도 마지막 신호에서 멈춤',
  adminSessionState({ ...baseSession, kind: 'homework' }, at('2026-11-19T03:00:00Z')).seconds,
  600,
)

/* 화면을 벗어날 때 멈추는 종류 (숙제 공부만) */
eq('숙제 공부는 나가면 멈춤', pausesOnLeave('homework'), true)
eq('학원 공부는 나가도 계속', pausesOnLeave('academy'), false)
eq('종류가 없으면 학원 공부로 봄', pausesOnLeave(undefined), false)
eq('모르는 값은 학원 공부로 봄', pausesOnLeave('something'), false)
eq('종류 정규화(homework)', normalizeKind('homework'), 'homework')
eq('종류 정규화(그 외)', normalizeKind(null), 'academy')

/* 마지막 신호 시각에서 멈춘 세션 — 그 뒤로 흐른 시간은 공부 시간에 들어가지 않는다 */
eq(
  '경과(마지막 신호에서 멈춤)',
  computeElapsedSeconds(
    { ...baseSession, status: 'paused', paused_at: baseSession.last_heartbeat_at, paused_seconds: 0 },
    at('2026-11-19T03:00:00Z'),
  ),
  600,
)

/* 전체화면·잔상 방지 */
eq('기기(아이폰)', detectPlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)'), 'ios')
eq('기기(아이패드는 맥처럼 보임)', detectPlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5), 'ios')
eq('기기(안드로이드)', detectPlatform('Mozilla/5.0 (Linux; Android 14; SM-S911N) AppleWebKit/537.36'), 'android')
eq('기기(PC)', detectPlatform('Mozilla/5.0 (Windows NT 10.0; Win64; x64)'), 'other')
eq('기기(값 없음)', detectPlatform(undefined), 'other')

eq('잔상 이동(처음엔 그대로)', pixelShift(0), { x: 0, y: 0 })
eq('잔상 이동(1분)', PIXEL_SHIFT_INTERVAL_MS, 60000)
eq('잔상 이동(음수·소수 안전)', [pixelShift(-3), pixelShift(2.7)], [pixelShift(3), pixelShift(2)])
let shiftCycle = 1
while (shiftCycle < 32 && JSON.stringify(pixelShift(shiftCycle)) !== JSON.stringify(pixelShift(0))) shiftCycle += 1
eq('잔상 이동(한 바퀴 돌면 처음으로)', shiftCycle < 32, true)
const shifts = Array.from({ length: shiftCycle }, (_, index) => pixelShift(index))
const shiftInRange = shifts.slice(1).every(({ x, y }) => {
  const distance = Math.max(Math.abs(x), Math.abs(y))
  return distance >= 2 && distance <= 6
})
eq('잔상 이동(2~6px 안, 0으로 돌아오지 않음)', shiftInRange, true)
eq('잔상 이동(이웃 칸이 서로 다름)', shifts.every((point, index) => index === 0 || point.x !== shifts[index - 1].x || point.y !== shifts[index - 1].y), true)

eq('아이폰 안내', fullscreenHint({ platform: 'ios', supported: false, standalone: false }), '아이폰은 ‘홈 화면에 추가’로 열면 주소창 없이 전체화면으로 쓸 수 있어요')
eq(
  '홈 화면 앱이면 안내가 다름',
  fullscreenHint({ platform: 'ios', supported: false, standalone: true }),
  '이미 홈 화면 앱으로 열려 있어서 주소창 없이 쓸 수 있어요',
)
eq('지원하면 안내 없음', fullscreenHint({ platform: 'android', supported: true, standalone: false }), null)
eq('한 번 실패했을 때', fullscreenHint({ platform: 'android', supported: true, standalone: false, failed: true }), '전체화면을 켜지 못했어요. 한 번 더 눌러주세요')
eq('SSR: 전체화면 미지원으로 처리', supportsFullscreen(undefined), false)
eq('SSR: 전체화면 아님', isFullscreenActive(undefined), false)
eq('SSR: 홈 화면 앱 아님', isStandaloneApp(), false)

/* 학생 화면 기기 확인(스마트폰·태블릿만 허용, 컴퓨터는 차단) */
const UA = {
  iphone:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
  ipad: 'Mozilla/5.0 (iPad; CPU OS 16_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Mobile/15E148 Safari/604.1',
  ipadDesktop:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15',
  iphoneKakao:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 KAKAOTALK 10.4.2',
  androidPhone:
    'Mozilla/5.0 (Linux; Android 14; SM-S911N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36',
  androidTablet:
    'Mozilla/5.0 (Linux; Android 13; SM-X700) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  windows:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  linux: 'Mozilla/5.0 (X11; Linux x86_64; rv:126.0) Gecko/20100101 Firefox/126.0',
  chromeos:
    'Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
}

eq('기기 허용(아이폰)', isStudentScreenBlocked({ userAgent: UA.iphone, maxTouchPoints: 5 }), false)
eq('기기 허용(아이패드)', isStudentScreenBlocked({ userAgent: UA.ipad, maxTouchPoints: 5 }), false)
eq(
  '기기 허용(아이패드가 맥처럼 보일 때)',
  isStudentScreenBlocked({ userAgent: UA.ipadDesktop, maxTouchPoints: 5, platform: 'MacIntel' }),
  false,
)
eq('기기 허용(아이폰 카톡 안)', isStudentScreenBlocked({ userAgent: UA.iphoneKakao, maxTouchPoints: 5 }), false)
eq('기기 허용(안드로이드 폰)', isStudentScreenBlocked({ userAgent: UA.androidPhone, maxTouchPoints: 5 }), false)
eq('기기 허용(안드로이드 태블릿)', isStudentScreenBlocked({ userAgent: UA.androidTablet, maxTouchPoints: 5 }), false)
eq('기기 허용(User-Agent 줄어든 안드로이드)', isStudentScreenBlocked({ userAgent: 'Mozilla/5.0 (Linux; Android 10; K)', maxTouchPoints: 5 }), false)
eq('기기 차단(맥)', isStudentScreenBlocked({ userAgent: UA.mac, maxTouchPoints: 0, platform: 'MacIntel' }), true)
eq('기기 차단(윈도우)', isStudentScreenBlocked({ userAgent: UA.windows, maxTouchPoints: 0, platform: 'Win32' }), true)
eq(
  '기기 차단(터치스크린 윈도우 노트북)',
  isStudentScreenBlocked({ userAgent: UA.windows, maxTouchPoints: 10, platform: 'Win32' }),
  true,
)
eq('기기 차단(리눅스)', isStudentScreenBlocked({ userAgent: UA.linux, maxTouchPoints: 0 }), true)
eq('기기 차단(크롬북)', isStudentScreenBlocked({ userAgent: UA.chromeos, maxTouchPoints: 0 }), true)
eq('기기 차단(User-Agent 없음)', isStudentScreenBlocked({}), true)
eq('기기 허용(터치 없는 아이패드 User-Agent)', isStudentScreenBlocked({ userAgent: UA.ipad, maxTouchPoints: 0 }), false)
eq('기기(맥 + 터치 1개는 컴퓨터)', isMobileOrTablet({ userAgent: UA.mac, maxTouchPoints: 1 }), false)
eq('SSR: 브라우저 정보 없음 → 컴퓨터로 처리', isStudentScreenBlocked(readDeviceFingerprint()), true)

/* '선오공에게 질문하기' Q&A — 배지·정렬·파일 고르기·7일 정리 계산 */
const questionBase: StudyQuestion = {
  id: 'q1',
  student_id: 'a',
  memo: '3번에서 막혔어요',
  image_path: 'a/1700000000000-token.jpg',
  answer: null,
  answer_media_path: null,
  answered_at: null,
  answered_by: '선오공이',
  student_read_at: null,
  created_at: '2026-11-20T05:00:00Z',
  updated_at: '2026-11-20T05:00:00Z',
}
const answeredQuestion: StudyQuestion = {
  ...questionBase,
  id: 'q2',
  answer: '통분하면 돼요',
  answer_media_path: 'answers/q2-1-token.mp4',
  answered_at: '2026-11-20T06:00:00Z',
}
const readQuestion: StudyQuestion = { ...answeredQuestion, id: 'q3', student_read_at: '2026-11-20T07:00:00Z' }

const questionList = [readQuestion, questionBase, answeredQuestion]
eq('질문: 답변 없음', isAnswered(questionBase), false)
eq('질문: 빈 답변은 답변 아님', isAnswered({ ...questionBase, answer: '   ' }), false)
eq('질문: 답변 있음', isAnswered(answeredQuestion), true)
eq('질문: 사진만 보낸 답변도 답변 완료', isAnswered({ ...questionBase, answer: null, answered_at: '2026-11-21T00:00:00Z' }), true)
/* 2026-12-09 원장님 지시 — 선생님 답변을 먼저 받은 질문은 AI 풀이를 새로 받지 않는다 */
eq('AI 요청: 답변 없는 질문은 물어볼 수 있다', canRequestAiAnswer(questionBase), true)
eq('AI 요청: 선생님 답변이 있으면 막는다', canRequestAiAnswer(answeredQuestion), false)
eq('AI 요청: 사진만 보낸 답변도 막는다', canRequestAiAnswer({ ...questionBase, answer: null, answered_at: '2026-11-21T00:00:00Z' }), false)
eq('AI 요청: 답변 글이 비어 있어도 answered_at 이 있으면 막는다', canRequestAiAnswer({ ...questionBase, answer: '   ', answered_at: '2026-11-21T00:00:00Z' }), false)
eq(
  'AI 요청: 이미 받은 AI 풀이가 있어도 답변 전이면 물어볼 수 있다(캐시)',
  canRequestAiAnswer({ ...questionBase, ai_answer: '1단계: 풀이' }),
  true,
)
eq('질문: 새 답변(안 읽음)', isUnreadAnswer(answeredQuestion), true)
eq('질문: 읽은 답변은 배지 없음', isUnreadAnswer(readQuestion), false)
eq('질문: 답변 대기에는 새 답변 없음', isUnreadAnswer(questionBase), false)
eq('질문: 상태 문구(대기)', answerStateLabel(questionBase), '답변 대기')
eq('질문: 상태 문구(완료)', answerStateLabel(answeredQuestion), '답변 완료')
eq('질문: 답변 대기 수', countUnanswered(questionList), 1)
eq('질문: 새 답변 수', countUnreadAnswers(questionList), 1)

/* 로그인 직후 홈 알림 배너 — 안 읽은 답변 중 가장 최근 것 */
const newerUnread: StudyQuestion = { ...answeredQuestion, id: 'q4', memo: null, answered_at: '2026-11-21T09:00:00Z' }
eq('답변 배너: 제목·버튼 문구', [ANSWER_BANNER_TITLE, ANSWER_BANNER_ACTION, ANSWER_BANNER_CONFIRM], ['선생님 답변이 도착했어요!', '답변 보기', '확인했어요'])
eq('답변 배너: 가장 최근 안 읽은 답변', [latestUnreadAnswer(questionList)?.id ?? null, latestUnreadAnswer([readQuestion])?.id ?? null, latestUnreadAnswer([questionBase])?.id ?? null, latestUnreadAnswer([])?.id ?? null], ['q2', null, null, null])
eq('답변 배너: 최신순으로 고름', latestUnreadAnswer([answeredQuestion, newerUnread])?.id, 'q4')
eq('답변 배너: 메모가 있으면 메모로 안내', answerBannerQuestionLine(answeredQuestion), '‘3번에서 막혔어요’ 질문에 답변이 달렸어요')
eq('답변 배너: 메모가 없으면 올린 날짜로 안내', answerBannerQuestionLine(newerUnread), '11월 20일 (금) 14:00 질문에 답변이 달렸어요')
eq('답변 배너: 개수 표시', [answerBannerCountText(1), answerBannerCountText(2), answerBannerCountText(0), answerBannerCountText(Number.NaN)], ['', '새 답변 2개', '', ''])
eq('질문: 필터(대기)', filterQuestions(questionList, 'waiting').map((q) => q.id), ['q1'])
eq('질문: 필터(완료)', filterQuestions(questionList, 'answered').map((q) => q.id), ['q3', 'q2'])
eq('질문: 필터(전체)', filterQuestions(questionList, 'all').length, 3)

const olderWaiting: StudyQuestion = { ...questionBase, id: 'old', created_at: '2026-11-01T05:00:00Z' }
const newerAnswered: StudyQuestion = { ...answeredQuestion, id: 'new-answered', created_at: '2026-11-20T09:00:00Z' }
const newerWaiting: StudyQuestion = { ...questionBase, id: 'new-waiting', created_at: '2026-11-20T10:00:00Z' }
eq(
  '질문: 관리자 정렬(답변 대기 먼저, 그 안에서 최근 순)',
  sortQuestionsForAdmin([olderWaiting, newerAnswered, newerWaiting]).map((q) => q.id),
  ['new-waiting', 'old', 'new-answered'],
)

/* AI 풀이를 읽은 학생의 반응 — 😊 이해가 됐어요 / 🤔 그래도 모르겠어요 (2026-12-08) */
const aiAsked: StudyQuestion = {
  ...questionBase,
  id: 'fb-asked',
  ai_answer: '1단계. 양변에서 3을 뺍니다.\n답: x = 4',
  ai_answered_at: '2026-11-20T05:30:00Z',
}
const aiUnderstood: StudyQuestion = {
  ...aiAsked,
  id: 'fb-understood',
  ai_feedback: 'understood',
  ai_feedback_at: '2026-11-20T05:40:00Z',
}
const aiConfused: StudyQuestion = {
  ...aiAsked,
  id: 'fb-confused',
  ai_feedback: 'still_confused',
  ai_feedback_at: '2026-11-20T05:45:00Z',
}
const aiConfusedButAnswered: StudyQuestion = { ...answeredQuestion, id: 'fb-answered', ai_feedback: 'still_confused' }
const aiBogus: StudyQuestion = { ...aiAsked, id: 'fb-bogus', ai_feedback: 'maybe' as unknown as 'understood' }

eq('AI 반응: 허용 값 두 개(DB check 와 같음)', AI_FEEDBACK_VALUES, ['understood', 'still_confused'])
eq(
  'AI 반응: 저장된 값 읽기',
  [aiFeedbackOf(aiAsked), aiFeedbackOf(aiUnderstood), aiFeedbackOf(aiConfused), aiFeedbackOf(aiBogus), aiFeedbackOf(questionBase)],
  [null, 'understood', 'still_confused', null, null],
)
eq('AI 반응: 풀이 유무', [hasAiAnswer(aiAsked), hasAiAnswer(questionBase), hasAiAnswer({ ...aiAsked, ai_answer: '  ' })], [true, false, false])
eq(
  'AI 반응: 고를 수 있는 조건(풀이 있고 선생님 답변 전)',
  [canGiveAiFeedback(aiAsked), canGiveAiFeedback(aiUnderstood), canGiveAiFeedback(questionBase), canGiveAiFeedback(aiConfusedButAnswered)],
  [true, true, false, false],
)
eq('AI 반응: 선생님 확인 필요', [needsTeacherAnswer(aiConfused), needsTeacherAnswer(aiConfusedButAnswered), needsTeacherAnswer(aiAsked)], [true, false, false])
eq('AI 반응: AI 이해 완료', [isAiUnderstood(aiUnderstood), isAiUnderstood(aiConfused), isAiUnderstood(aiAsked)], [true, false, false])
eq(
  'AI 반응: 카드 상태 네 가지',
  [questionStateOf(aiConfused), questionStateOf(aiAsked), questionStateOf(aiUnderstood), questionStateOf(aiConfusedButAnswered)],
  ['needs_teacher', 'waiting', 'ai_understood', 'answered'],
)
eq(
  'AI 반응: 상태 글자(학생 카드)',
  [questionStateLabel(aiConfused), questionStateLabel(aiAsked), questionStateLabel(aiUnderstood), questionStateLabel(answeredQuestion)],
  ['🙋 선생님 확인 중', '답변 대기', '😊 AI 이해 완료', '답변 완료'],
)
eq(
  'AI 반응: 상태 글자(관리자 카드)',
  [QUESTION_STATE_ADMIN_LABEL.needs_teacher, QUESTION_STATE_ADMIN_LABEL.ai_understood, QUESTION_STATE_LABEL.waiting],
  ['🙋 그래도 모르겠어요 · 선생님 확인 필요', '😊 AI 풀이로 이해됨', '답변 대기'],
)
eq(
  'AI 반응: 학생에게 보이는 버튼·안내 문구',
  [AI_FEEDBACK_UNDERSTOOD_LABEL, AI_FEEDBACK_CONFUSED_LABEL, AI_FEEDBACK_UNDERSTOOD_NOTICE, AI_FEEDBACK_CONFUSED_NOTICE, AI_FEEDBACK_SWITCH_TO_CONFUSED, AI_FEEDBACK_SWITCH_TO_UNDERSTOOD],
  [
    '😊 이해가 됐어요',
    '🤔 그래도 모르겠어요',
    '😊 이해됐어요! 선생님 답변을 기다리지 않아도 돼요.',
    '🙋 선생님께 다시 물어봤어요. 선생님이 확인하고 답해 주실 거예요.',
    '그래도 모르겠어요로 바꾸기',
    '이해됐어요로 바꾸기',
  ],
)
const feedbackList = [aiUnderstood, aiConfused, aiAsked, aiConfusedButAnswered, questionBase]
eq('AI 반응: 선생님 확인 필요 수', countNeedsTeacher(feedbackList), 1)
eq('AI 반응: AI 이해 완료 수', countAiUnderstood(feedbackList), 1)
eq('AI 반응: 표시 없는 대기 수', countPlainWaiting(feedbackList), 2)
eq(
  'AI 반응: 관리자 정렬(🙋 확인 필요 → 표시 없음 → 😊 AI 이해 → 답변 완료)',
  sortQuestionsForAdmin([
    { ...aiUnderstood, created_at: '2026-11-20T12:00:00Z' },
    { ...aiConfusedButAnswered, created_at: '2026-11-20T13:00:00Z' },
    { ...aiConfused, created_at: '2026-11-20T09:00:00Z' },
    { ...aiAsked, created_at: '2026-11-20T11:00:00Z' },
  ]).map((q) => q.id),
  ['fb-confused', 'fb-asked', 'fb-understood', 'fb-answered'],
)
eq(
  'AI 반응: 같은 순위면 최근 질문이 먼저',
  sortQuestionsForAdmin([
    { ...aiConfused, id: 'c-old', created_at: '2026-11-20T08:00:00Z' },
    { ...aiConfused, id: 'c-new', created_at: '2026-11-20T10:00:00Z' },
  ]).map((q) => q.id),
  ['c-new', 'c-old'],
)

eq('질문: 메모 정리(줄바꿈·공백)', normalizeMemo('  3번\n\n에서   막혔어요 '), '3번 에서 막혔어요')
eq('질문: 메모 최대 길이', normalizeMemo('가'.repeat(QUESTION_MEMO_MAX + 20)).length, QUESTION_MEMO_MAX)
eq('질문: 답변은 줄바꿈 유지', normalizeAnswer('  첫 줄\r\n둘째 줄  '), '첫 줄\n둘째 줄')
eq('질문: 시각 표시(한국 시간)', formatQuestionTime('2026-11-20T05:05:00Z'), '11월 20일 (금) 14:05')
eq('질문: 시각 표시(값 없음)', formatQuestionTime(null), '')

/* 친구들의 질문방 — 제목 다듬기·폴백·검색·공개 배지 (2026-12-02) */
eq('질문방: 제목 공백 정리', normalizeRoomTitle('  1-2   셤대비2\n16번 '), '1-2 셤대비2 16번')
eq('질문방: 제목 40자 제한', [normalizeRoomTitle('가'.repeat(40)).length, normalizeRoomTitle('가'.repeat(50)).length], [40, 40])
eq('질문방: 제목 비면 빈 문자열', [normalizeRoomTitle(null), normalizeRoomTitle('   ')], ['', ''])
eq('질문방: 제목이 없으면 질문 메모로', fallbackRoomTitle(answeredQuestion), '3번에서 막혔어요')
eq('질문방: 메모도 없으면 날짜로', fallbackRoomTitle({ memo: null, created_at: '2026-11-20T05:00:00Z' }), '11월 20일 질문')
eq('질문방: 긴 메모는 40자로 자름', fallbackRoomTitle({ memo: '가'.repeat(60), created_at: '2026-11-20T05:00:00Z' }).length, 40)
eq('질문방: 메모가 공백뿐이면 날짜로', fallbackRoomTitle({ memo: '   ', created_at: '2026-12-02T01:00:00Z' }), '12월 2일 질문')
eq(
  '질문방: 제목을 비우고 저장해도 오류 없이 폴백',
  [resolveRoomTitle(answeredQuestion, ''), resolveRoomTitle(answeredQuestion, '  '), resolveRoomTitle(answeredQuestion, '  1-2 16번 ')],
  ['3번에서 막혔어요', '3번에서 막혔어요', '1-2 16번'],
)

const roomPublished: StudyQuestion = {
  ...answeredQuestion,
  id: 'r1',
  room_title: '1-2 셤대비2 16번',
  room_published: true,
  room_published_at: '2026-12-01T03:00:00Z',
}
const roomOlder: StudyQuestion = {
  ...answeredQuestion,
  id: 'r2',
  room_title: '2-1 시험대비 8번',
  room_published: true,
  room_published_at: '2026-11-30T03:00:00Z',
}
const roomImage: StudyQuestion = {
  ...roomOlder,
  id: 'r3',
  room_title: '3-1 수학 5단원 22번',
  answer_media_path: 'answers/r3-1-token.jpg',
  room_published_at: '2026-11-29T03:00:00Z',
}
const roomHidden: StudyQuestion = { ...answeredQuestion, id: 'r4', room_title: '가린 답변', room_published: false }
const roomNoTitle: StudyQuestion = { ...answeredQuestion, id: 'r5', room_title: null, room_published: true }
const roomList = [roomOlder, roomHidden, roomPublished, roomImage, roomNoTitle, questionBase]
eq('질문방: 공개 기준(공개+제목)', [isRoomPublished(roomPublished), isRoomPublished(roomHidden), isRoomPublished(roomNoTitle), isRoomPublished(questionBase)], [true, false, false, false])
eq('질문방: 공개된 것만', publishedRoomQuestions(roomList).map((q) => q.id), ['r2', 'r1', 'r3'])
eq('질문방: 공개 수', [countPublishedRoom(roomList), countPublishedRoom([]), countPublishedRoom(null)], [3, 0, 0])
eq('질문방: 최근 공개 순', sortRoomQuestions(publishedRoomQuestions(roomList)).map((q) => q.id), ['r1', 'r2', 'r3'])
eq('질문방: 검색(그대로)', filterRoomQuestions(roomList, '1-2 셤대비2 16번').map((q) => q.id), ['r1'])
eq('질문방: 검색(공백 무시)', filterRoomQuestions(roomList, '1-2셤대비216번').map((q) => q.id), ['r1'])
eq('질문방: 검색(일부만)', filterRoomQuestions(roomList, '셤대비2').map((q) => q.id), ['r1'])
eq('질문방: 검색(가린 질문은 안 나옴)', filterRoomQuestions(roomList, '가린').length, 0)
eq('질문방: 검색(없는 말)', filterRoomQuestions(roomList, '없는문제').length, 0)
eq('질문방: 검색어 비면 전부', filterRoomQuestions(roomList, '   ').length, 3)
eq('질문방: 검색은 대소문자 무시', matchesRoomQuery('Chapter 2 Review', 'chapter'), true)
eq('질문방: 목록 메타(영상)', roomMetaLine(roomPublished), '12월 1일 · 영상')
eq('질문방: 목록 메타(사진)', roomMetaLine(roomImage), '11월 29일 · 사진')
eq('질문방: 목록 메타(첨부 없음)', roomMetaLine({ ...roomPublished, answer_media_path: null }), '12월 1일 · 설명')
eq('질문방: 개수 표시', [roomCountText(12), roomCountText(0), roomCountText(Number.NaN)], ['12개', '0개', '0개'])
eq('질문방: 목록 부제', roomSubtitle(3), '선생님 설명이 붙은 질문 3개')
eq('질문방: 관리자 배지(공개)', roomBadgeText(roomPublished), '공개중 · 1-2 셤대비2 16번')
eq('질문방: 관리자 배지(가림)', roomBadgeText(roomHidden), '공개 안 함')
eq('질문방: 관리자 배지(답변 전)', roomBadgeText(questionBase), null)
eq('질문방: 상세 머리말(답변한 날)', roomDetailSubtitle(roomPublished), '선생님 설명 · 11월 20일')
eq('질문방: 답변 시각', roomAnsweredAtText(roomPublished), '11월 20일 (금) 15:00')
eq('질문방: 날짜 표시(값 없음)', [formatRoomDate(null), roomAnsweredAtText({ ...roomPublished, answered_at: null })], ['', ''])

/* 📢 AI 풀이도 친구들의 질문방에 (2026-12-07) */
const aiOnlyQuestion = {
  answer: null,
  ai_answer: '  구하는 것: EF 길이\n답: 4 cm  ',
  answered_at: null,
  ai_answered_at: '2026-12-07T12:20:48Z',
  answer_media_path: null,
  curriculum: ' 중2-2 ',
  room_title: '2-2 도형 16번',
  room_published: true,
  room_published_at: '2026-12-07T12:25:00Z',
}
eq('질문방 AI: 보여 줄 글은 AI 풀이', roomAnswerText(aiOnlyQuestion), '구하는 것: EF 길이\n답: 4 cm')
eq('질문방 AI: AI 가 쓴 글', [roomAnswerIsAi(aiOnlyQuestion), roomAnswerIsAiConfirmed(aiOnlyQuestion)], [true, false])
eq('질문방 AI: 참고용 안내', roomAiNote(aiOnlyQuestion), ROOM_AI_NOTE)
eq('질문방 AI: AI 풀이만 있어도 공개 가능', canPublishToRoom(aiOnlyQuestion), true)
eq('질문방 AI: AI 글 다듬기', [aiAnswerText(aiOnlyQuestion), aiAnswerText({ ai_answer: '   ' }), aiAnswerText({ ai_answer: null })], ['구하는 것: EF 길이\n답: 4 cm', '', ''])
const adoptedQuestion = { ...aiOnlyQuestion, answer: '구하는 것: EF 길이\n답: 4 cm ', answered_at: '2026-12-07T12:30:00Z' }
eq('질문방 AI: 답변으로 옮긴 AI 글', [roomAnswerIsAi(adoptedQuestion), roomAnswerIsAiConfirmed(adoptedQuestion)], [true, true])
eq('질문방 AI: 확인 안내', roomAiNote(adoptedQuestion), ROOM_AI_CONFIRMED_NOTE)
const teacherQuestion = { ...aiOnlyQuestion, answer: '선생님 풀이: 닮음비로 풀면 돼', answered_at: '2026-12-07T12:40:00Z' }
eq('질문방 AI: 선생님 글이 먼저', roomAnswerText(teacherQuestion), '선생님 풀이: 닮음비로 풀면 돼')
eq('질문방 AI: 선생님 글엔 AI 표시 없음', [roomAnswerIsAi(teacherQuestion), roomAiNote(teacherQuestion)], [false, ''])
eq(
  '질문방 AI: 공개 가능 조건',
  [
    canPublishToRoom({ answer: null, ai_answer: null, answered_at: null, answer_media_path: null }),
    canPublishToRoom({ answer: null, ai_answer: null, answered_at: null, answer_media_path: 'answers/a.jpg' }),
    canPublishToRoom({ answer: null, ai_answer: null, answered_at: '2026-12-07T12:00:00Z', answer_media_path: null }),
    canPublishToRoom({ answer: '풀이', ai_answer: null, answered_at: null, answer_media_path: null }),
  ],
  [false, true, true, true],
)
eq('질문방 AI: 과정 배지', [roomCourse(aiOnlyQuestion), roomCourse({ curriculum: '' }), roomCourse({ curriculum: null })], ['중2-2', '', ''])
eq('질문방 AI: 상세 머리말', roomDetailSubtitle(aiOnlyQuestion), 'AI 풀이 · 12월 7일')
eq('질문방 AI: 확인된 글 머리말도 AI 풀이', roomDetailSubtitle(adoptedQuestion), 'AI 풀이 · 12월 7일')
eq('질문방 AI: 관리자 배지(AI 만 공개)', roomBadgeText(aiOnlyQuestion), '공개중 · 2-2 도형 16번')
eq('질문방 AI: 관리자 배지(AI 만 있고 가림)', roomBadgeText({ ...aiOnlyQuestion, room_published: false }), '공개 안 함')
/* 2026-12-09 — AI 가 제목을 붙여도 공개 전이면 공개된 것처럼 보이지 않는다 */
eq('질문방: AI 제목만 생기고 공개 전이면 가림으로 보인다', roomBadgeText({ ...aiOnlyQuestion, room_title: '닮음비', room_published: false }), '공개 안 함')
eq('질문방: AI 제목이 있어도 공개 전에는 목록에 안 올라간다', isRoomPublished({ ...aiOnlyQuestion, room_title: '닮음비', room_published: false }), false)
eq('질문방 AI: 답변 시각은 AI 시각으로', roomAnsweredAtText(aiOnlyQuestion), '12월 7일 (월) 21:20')

eq('질문: 사진 경로', questionImagePath('abc-123', 1700000000000, 'tok123'), 'abc-123/1700000000000-tok123.jpg')
eq('질문: 사진 경로(이상한 글자 제거)', questionImagePath('a/b:c', 1, 't'), 'abc/1-t.jpg')
eq('답변: 영상 경로', answerMediaPath('q1', 'MP4', 1, 't'), 'answers/q1-1-t.mp4')
eq('답변: 확장자(동영상)', mediaExtension({ type: 'video/quicktime', name: 'clip.mov' }), 'mov')
eq('답변: 확장자(이름으로)', mediaExtension({ type: '', name: 'clip.webm' }), 'webm')
eq('답변: 확장자(사진)', mediaExtension({ type: 'image/jpeg', name: 'a' }), 'jpg')
eq('답변: 종류(경로)', [mediaKindFromPath('a/1.jpg'), mediaKindFromPath('answers/1.mov'), mediaKindFromPath('a/x')], ['image', 'video', null])
eq('답변: 종류(파일)', [mediaKindOfFile({ type: 'video/mp4' }), mediaKindOfFile({ type: '', name: 'a.MOV' }), mediaKindOfFile({ type: 'application/pdf' })], ['video', 'video', null])
const answerFile = (size: number, type: string, name = 'a'): File =>
  ({ size, type, name }) as unknown as File
eq('답변: 사진 허용', validateAnswerMedia(answerFile(1024, 'image/jpeg', 'a.jpg')), null)
eq(
  '답변: 50MB 넘는 영상 막음',
  validateAnswerMedia(answerFile(ANSWER_MEDIA_MAX_BYTES + 1, 'video/mp4', 'a.mp4')),
  '영상은 50MB까지만 올릴 수 있어요. 1분 안팎으로 짧게 찍어 주세요.',
)
eq('답변: 50MB 영상 허용', validateAnswerMedia(answerFile(ANSWER_MEDIA_MAX_BYTES, 'video/webm', 'a.webm')), null)
eq(
  '답변: 사진·영상이 아니면 막음',
  validateAnswerMedia(answerFile(100, 'application/pdf', 'a.pdf')),
  '사진(JPG·PNG)이나 동영상(MP4·WebM·MOV)만 올릴 수 있어요.',
)
eq('답변: 파일 없음', validateAnswerMedia(null), '해설지 사진이나 영상을 골라주세요.')

eq('사진 크기(긴 쪽 맞추기)', fitInside(4000, 3000, 1400), { width: 1400, height: 1050 })
eq('사진 크기(작으면 그대로)', fitInside(800, 600, 1400), { width: 800, height: 600 })
eq('사진 크기(세로 사진)', fitInside(1200, 4000, 1400), { width: 420, height: 1400 })
eq('사진 크기(0·음수 안전)', [fitInside(0, 0, 1400), fitInside(-5, 10, 1400)], [{ width: 1, height: 1 }, { width: 1, height: 10 }])

eq('정리: 7일 기준 시각', cleanupCutoffIso(7, Date.parse('2026-11-21T00:00:00Z')), '2026-11-14T00:00:00.000Z')
eq('정리: 8일 지난 답변은 대상', isCleanupTarget({ ...answeredQuestion, answered_at: '2026-11-10T00:00:00Z' }, '2026-11-14T00:00:00.000Z'), true)
eq('정리: 3일 지난 답변은 그대로', isCleanupTarget({ ...answeredQuestion, answered_at: '2026-11-18T00:00:00Z' }, '2026-11-14T00:00:00.000Z'), false)
eq('정리: 답변 대기는 지우지 않음', isCleanupTarget(questionBase, '2026-11-14T00:00:00.000Z'), false)
eq(
  '정리: 답변 시각이 없으면 수정 시각으로',
  isCleanupTarget({ ...answeredQuestion, answered_at: null, updated_at: '2026-11-01T00:00:00Z' }, '2026-11-14T00:00:00.000Z'),
  true,
)
eq('자동 정리 설정(기본 켜짐)', [parseAutoCleanup(null), parseAutoCleanup('on')], [true, true])
eq('자동 정리 설정(끄기)', [parseAutoCleanup('off'), parseAutoCleanup('OFF')], [false, false])
eq('질문: 학생 이름(조인 배열)', questionStudent({ ...questionBase, students: [{ name: '이지빈', grade: '초1' }] }).name, '이지빈')
eq('질문: 학생 이름(조인 없음)', questionStudent(questionBase).name, '학생')
const joinedQuestion: StudyQuestion = { ...questionBase, students: [{ name: '강은서', grade: '중1' }] }
const savedWithoutJoin: StudyQuestion = { ...joinedQuestion, students: null, answer: '통분하면 돼요', answered_at: '2026-11-21T00:00:00Z' }
eq('질문: 답변 저장 뒤 학생 이름 유지', questionStudent(mergeQuestion(joinedQuestion, savedWithoutJoin)).name, '강은서')
eq('질문: 답변 저장 뒤 답변 반영', mergeQuestion(joinedQuestion, savedWithoutJoin).answer, '통분하면 돼요')
eq('질문: 답변 저장 뒤 읽음 표시 초기화', mergeQuestion({ ...joinedQuestion, student_read_at: '2026-11-20T00:00:00Z' }, savedWithoutJoin).student_read_at, null)

/* 새 질문 웹 푸시 알림 */
const vapidBytes = urlBase64ToUint8Array(VAPID_PUBLIC_KEY)
eq('알림: VAPID 공개 키 길이(65바이트)', vapidBytes.length, 65)
eq('알림: VAPID 공개 키 머리(0x04)', vapidBytes[0], 4)
eq('알림: base64url - _ 처리', Array.from(urlBase64ToUint8Array('-_8')).join(','), '251,255')
eq(
  '알림: 기기 판별',
  [
    detectPushPlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Safari', 5),
    detectPushPlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15', 5),
    detectPushPlatform('Mozilla/5.0 (Linux; Android 14; SM-S911N) AppleWebKit/537.36 Chrome/120', 5),
    detectPushPlatform('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120', 0),
    detectPushPlatform('', 0),
  ],
  ['ios', 'ios', 'android', 'desktop', 'other'],
)
eq('알림: 홈 화면 앱 판별', [isStandaloneDisplay(true, undefined), isStandaloneDisplay(false, true), isStandaloneDisplay(false, undefined)], [true, true, false])
const avail = (o: Partial<Parameters<typeof pushAvailability>[0]>) =>
  pushAvailability({ platform: 'android', standalone: false, hasServiceWorker: true, hasPushManager: true, hasNotification: true, ...o })
eq(
  '알림: 켤 수 있는 브라우저',
  [avail({}), avail({ platform: 'desktop' }), avail({ platform: 'ios', standalone: true })],
  ['ready', 'ready', 'ready'],
)
eq('알림: 아이폰인데 홈 화면 추가 전', avail({ platform: 'ios' }), 'needs-install')
eq('알림: 푸시 미지원 브라우저', [avail({ hasPushManager: false }), avail({ hasServiceWorker: false }), avail({ hasNotification: false })], ['unsupported', 'unsupported', 'unsupported'])
eq('알림: 상태 이름', [pushStateLabel('on'), pushStateLabel('off'), pushStateLabel('denied')], ['알림 켜짐', '알림 꺼짐', '알림이 막혀 있음'])
eq('알림: 아이폰 안내', pushStateHint('needs-install', 'ios'), PUSH_IOS_INSTALL_MESSAGE)
eq('알림: 미지원 안내', pushStateHint('unsupported', 'desktop'), PUSH_UNSUPPORTED_MESSAGE)
eq(
  '알림: 구독 저장 모양',
  toSubscriptionRow({ endpoint: 'https://push.example/abc', keys: { p256dh: 'pk', auth: 'au' } }, 'UA'),
  { endpoint: 'https://push.example/abc', p256dh: 'pk', auth: 'au', user_agent: 'UA' },
)
eq(
  '알림: 키가 빠진 구독은 저장 안 함',
  [toSubscriptionRow(null), toSubscriptionRow({ endpoint: 'x' }), toSubscriptionRow({ endpoint: 'x', keys: { p256dh: 'p' } })],
  [null, null, null],
)
eq('알림: 만료 구독 코드', [isExpiredSubscription(404), isExpiredSubscription(410), isExpiredSubscription(400), isExpiredSubscription(undefined)], [true, true, false, false])
eq('알림: 질문 알림 본문', questionPushBody('  이지빈 '), '이지빈 학생이 질문을 올렸어요!')
eq('알림: 이름 없을 때 본문', questionPushBody(null), '학생이 질문을 올렸어요!')
eq(
  '알림: 서버 오류를 읽을 말로',
  [
    pushApiErrorMessage(503, { error: 'push_not_configured' }),
    pushApiErrorMessage(401, { error: 'unauthorized' }),
    pushApiErrorMessage(400, { error: 'invalid_question' }),
    pushApiErrorMessage(500, {}),
  ].map((text) => [text.startsWith('알림 서버 키'), text.length > 10]),
  [
    [true, true],
    [false, true],
    [false, true],
    [false, true],
  ],
)
eq(
  '알림: 테스트 결과 요약',
  [
    pushResultSummary({ sent: 0, removed: 0, devices: 0 }),
    pushResultSummary({ sent: 2, removed: 1, devices: 3 }),
    pushResultSummary({ sent: 1, removed: 0, devices: 1 }),
  ],
  [
    '알림 받을 기기가 없어요. 먼저 이 기기에서 알림을 켜 주세요.',
    '테스트 알림을 2대에 보냈어요. (만료된 기기 1대는 정리했어요)',
    '테스트 알림을 1대에 보냈어요.',
  ],
)
eq('알림: 제목·본문 상수', [PUSH_TITLE, PUSH_TEST_BODY.length > 0], ['선오공 새 질문', true])

/* 관리자 모바일 좌우 스와이프 탭 이동 */
eq('스와이프: 탭 순서 — 실시간 먼저(2026-11-28 · 공지 탭 2026-12-09)', ADMIN_TAB_ORDER.join(','), 'kintoun,dashboard,homework,questions,notices,ranking')
eq('스와이프: 기준값', [SWIPE_MIN_DISTANCE, SWIPE_SLOPE_RATIO, SWIPE_SCROLL_SLACK], [60, 1.5, 4])
eq('스와이프: 손가락 하나만', [isSingleTouch(1), isSingleTouch(0), isSingleTouch(2)], [true, false, false])
eq('스와이프: 이동 거리', gestureFrom({ x: 200, y: 100 }, { x: 120, y: 108 }), { dx: -80, dy: 8 })

eq('스와이프 방향: 왼쪽으로 밀면 다음 탭', swipeDirection({ dx: -80, dy: 10 }), 'next')
eq('스와이프 방향: 오른쪽으로 밀면 이전 탭', swipeDirection({ dx: 80, dy: -10 }), 'prev')
eq('스와이프 방향: 60px 은 넘어감', swipeDirection({ dx: -60, dy: 0 }), 'next')
eq('스와이프 방향: 59px 은 그대로', swipeDirection({ dx: -59, dy: 0 }), null)
eq('스와이프 방향: 세로로 40px 넘게 움직이면 그대로', swipeDirection({ dx: 90, dy: 60 }), null)
eq('스와이프 방향: 61px 이면 넘어감', swipeDirection({ dx: 61, dy: 40 }), 'prev')
eq('스와이프 방향: 세로 스크롤은 그대로', swipeDirection({ dx: -20, dy: -300 }), null)
eq('스와이프 방향: 비스듬해도 가로가 확실하면 넘어감', swipeDirection({ dx: 120, dy: 40 }), 'prev')
eq('스와이프 방향: 값이 없으면 그대로', [swipeDirection({ dx: Number.NaN, dy: 0 }), swipeDirection({ dx: 100, dy: Number.NaN })], [null, null])
eq('스와이프 방향: 기준값을 바꿀 수 있음', [swipeDirection({ dx: -30, dy: 0 }, 25), swipeDirection({ dx: -30, dy: 40 }, 25, 1)], ['next', null])

eq('스와이프 탭 위치: 첫 탭에서 이전은 없음', tabAfterSwipe(0, 'prev'), null)
eq('스와이프 탭 위치: 다음', [tabAfterSwipe(0, 'next'), tabAfterSwipe(3, 'next'), tabAfterSwipe(4, 'prev')], [1, 4, 3])
eq('스와이프 탭 위치: 끝 탭(랭킹, 6번째)에서 다음은 없음', tabAfterSwipe(5, 'next'), null)
eq('스와이프 탭 위치: 탭 개수를 넘는 위치는 없음', [tabAfterSwipe(9, 'next'), tabAfterSwipe(-1, 'next'), tabAfterSwipe(2, 'next', 2)], [null, null, null])

eq('스와이프 결과: 왼쪽으로 밀면 다음 탭', resolveTabSwipe({ dx: -100, dy: 5, index: 1 }), 2)
eq('스와이프 결과: 오른쪽으로 밀면 이전 탭', resolveTabSwipe({ dx: 100, dy: 5, index: 1 }), 0)
eq('스와이프 결과: 끝 탭에서는 그대로', [resolveTabSwipe({ dx: -100, dy: 0, index: 5 }), resolveTabSwipe({ dx: 100, dy: 0, index: 0 })], [null, null])
eq('스와이프 결과: 막힌 곳에서 시작하면 그대로', resolveTabSwipe({ dx: -300, dy: 0, index: 2, blocked: true }), null)
eq('스와이프 결과: 이동이 모자라면 그대로', resolveTabSwipe({ dx: -20, dy: 0, index: 2 }), null)
eq('스와이프 결과: 탭 개수를 줄여 쓸 수 있음', resolveTabSwipe({ dx: -100, dy: 0, index: 1, count: 2 }), null)

eq('가로 넘김 상자: 넘칠 때만', [isHorizontalScroller({ scrollWidth: 505, clientWidth: 500 }), isHorizontalScroller({ scrollWidth: 504, clientWidth: 500 })], [true, false])
eq('가로 넘김 상자: 값이 없으면 아님', [isHorizontalScroller(null), isHorizontalScroller({}), isHorizontalScroller({ scrollWidth: 900 })], [false, false, false])

type FakeNode = SwipeNode
const fakeNode = (spec: Omit<FakeNode, 'parentElement'> = {}, parent: FakeNode | null = null): FakeNode => ({
  ...spec,
  parentElement: parent,
})
/** 태그 이름으로 선택자에 걸리는 가짜 노드 */
const tagNode = (tag: string, parent: FakeNode | null = null, extra: Omit<FakeNode, 'parentElement'> = {}): FakeNode =>
  fakeNode(
    {
      matches: (selector: string) =>
        selector
          .split(',')
          .map((part) => part.trim())
          .includes(tag),
      ...extra,
    },
    parent,
  )
/* 화면 전체(컨테이너 바깥)에 걸린 가로 넘김 상자 — 스와이프와 상관없다 */
const outerScroller = fakeNode({ scrollWidth: 1200, clientWidth: 360, matches: () => false })
const wrapper = fakeNode({ matches: () => false }, outerScroller)
const background = fakeNode({ matches: () => false }, wrapper)
const inputNode = tagNode('input', background)
const textareaNode = tagNode('textarea', background)
const dialogNode = tagNode('[role="dialog"]', background)
const editableNode = tagNode('[contenteditable="true"]', background)
const ignoreNode = tagNode('[data-swipe-ignore]', background)
const tableScroller = fakeNode({ scrollWidth: 900, clientWidth: 360, matches: () => false }, background)
const tableCell = fakeNode({ scrollWidth: 0, clientWidth: 0, matches: () => false }, tableScroller)
const verticalScroller = fakeNode({ scrollWidth: 360, clientWidth: 360, matches: () => false }, background)
const verticalChild = fakeNode({ matches: () => false }, verticalScroller)

eq('스와이프 예외: 입력창', swipeBlockReason(inputNode, wrapper), 'blocked')
eq('스와이프 예외: 여러 줄 입력·수정 가능한 곳', [swipeBlockReason(textareaNode, wrapper), swipeBlockReason(editableNode, wrapper)], ['blocked', 'blocked'])
eq('스와이프 예외: 모달', swipeBlockReason(dialogNode, wrapper), 'blocked')
eq('스와이프 예외: 표시해 둔 곳', swipeBlockReason(ignoreNode, wrapper), 'blocked')
eq('스와이프 예외: 안쪽 입력창도 조상까지 봄', swipeBlockReason(fakeNode({ matches: () => false }, inputNode), wrapper), 'blocked')
eq('스와이프 예외: 가로로 넘치는 표', swipeBlockReason(tableCell, wrapper), 'scroller')
eq('스와이프 예외: 세로로만 넘치는 상자는 통과', swipeBlockReason(verticalChild, wrapper), null)
eq('스와이프 예외: 그냥 빈 곳은 통과', swipeBlockReason(background, wrapper), null)
eq('스와이프 예외: 컨테이너 바깥 상자는 보지 않음', [swipeBlockReason(background, wrapper), swipeBlockReason(background, null)], [null, 'scroller'])
eq('스와이프 예외: 컨테이너 자신은 예외 아님', swipeBlockReason(wrapper, wrapper), null)
eq('스와이프 예외: 손가락 위치를 못 읽으면 통과', [swipeBlockReason(null, wrapper), swipeBlockReason(undefined)], [null, null])

/* 실제 흐름: 표를 옆으로 넘기면 탭은 그대로, 빈 곳을 밀면 탭이 넘어간다 */
const swipeOnTable = swipeBlockReason(tableCell, wrapper)
eq('스와이프 흐름: 표 안에서 밀면 탭 그대로', resolveTabSwipe({ dx: -140, dy: 6, index: 3, blocked: swipeOnTable !== null }), null)
eq('스와이프 흐름: 빈 곳에서 왼쪽으로 밀면 다음 탭', resolveTabSwipe({ dx: -140, dy: 6, index: 3, blocked: swipeBlockReason(background, wrapper) !== null }), 4)
eq('스와이프 흐름: 랭킹에서 더 밀어도 그대로', resolveTabSwipe({ dx: -140, dy: 6, index: 5, blocked: false }), null)
eq('스와이프 흐름: 질문함에서 오른쪽으로 밀면 숙제관리로', resolveTabSwipe({ dx: 140, dy: -6, index: 3, blocked: false }), 2)
eq('스와이프 흐름: 실시간에서 왼쪽으로 밀면 숙제관리', resolveTabSwipe({ dx: -140, dy: 6, index: 1, blocked: false }), 2)
eq('스와이프 예외 목록에 입력·모달·표시 항목이 모두 있음', ['input', 'textarea', 'select', '[role="dialog"]', '[data-swipe-ignore]'].every((part) => SWIPE_BLOCKING_SELECTOR.split(',').includes(part)), true)

/* 숙제 공부 제출 — 사진 인증 · 시간/문항수 분리 승인 */
eq('숙제: 안내 문구는 확정 문구 그대로', HOMEWORK_SUBMIT_GUIDE, '오늘 공부한 페이지를 찍어올리고 푼 문제수를 적어주세요')
eq('숙제: 사진 최대 5장', HOMEWORK_PHOTO_MAX, 5)
eq('숙제: 올리기 전 줄이기(긴 변 1200px · JPEG 0.72)', [HOMEWORK_PHOTO_MAX_SIZE, HOMEWORK_PHOTO_QUALITY], [1200, 0.72])
eq('숙제: 빠른 반려 사유 3개', HOMEWORK_REJECT_CHIPS, ['풀이 흔적 부족', '답만 작성됨', '사진 식별 불가'])
eq(
  '숙제: 사진 없이도 제출할 수 있음(막지 않음)',
  [homeworkSubmitProblem(1, 0), homeworkSubmitProblem(30, 0), homeworkSubmitProblem(0, 0)],
  [null, null, null],
)
eq('숙제: 사진이 있으면 그대로 제출', [homeworkSubmitProblem(1, 1), homeworkSubmitProblem(0, 2)], [null, null])
eq('숙제: 5장을 넘으면 막힘', homeworkSubmitProblem(3, 6), '사진은 5장까지 올릴 수 있어요.')
eq(
  '숙제: 사진 0장 확인 문구는 확정 문구 그대로',
  HOMEWORK_NO_PHOTO_CONFIRM,
  '사진 없이 공부를 마치면 반려될 수 있습니다. 그래도 제출하시겠습니까?',
)
eq(
  '숙제: 사진 0장이면 먼저 확인 · 사진이 있거나 이미 확인했으면 바로 제출',
  [needsNoPhotoConfirm(0), needsNoPhotoConfirm(0, true), needsNoPhotoConfirm(1), needsNoPhotoConfirm(5)],
  [true, false, false, false],
)
eq(
  '숙제: 사진 0장 확인 뒤 제출은 막히지 않음',
  [homeworkSubmitProblem(30, 0), needsNoPhotoConfirm(0, true)],
  [null, false],
)
eq('숙제: 5장까지 더 고를 수 있음', [canAddPhotos(0), canAddPhotos(4), canAddPhotos(5)], [true, true, false])
eq(
  '숙제: 사진 경로는 학생/세션 아래',
  homeworkPhotoPath('abc-123', 'sess-9', 2, 'jpg', 1700000000000, 'tok'),
  'abc-123/sess-9/1700000000000-2-tok.jpg',
)
eq('숙제: 상태 문구', [submissionStatusLabel({ status: 'pending' }), submissionStatusLabel({ status: 'approved' }), submissionStatusLabel({ status: 'rejected' })], ['승인 대기', '승인', '반려'])
eq('숙제: 필터 이름', HOMEWORK_FILTER_LABEL, { pending: '승인 대기', approved: '승인', rejected: '반려', all: '전체' })
eq(
  '숙제: 문제 수를 아직 모르면 물어봐야 함',
  [needsProblemCount({ status: 'pending', submitted_problems: null }), needsProblemCount({ status: 'pending', submitted_problems: 0 }), needsProblemCount({ status: 'approved', submitted_problems: null })],
  [true, false, false],
)
eq('숙제: 사진 수', [photoCount(['a', 'b']), photoCount([]), photoCount(null)], [2, 0, 0])

/* 사진 고르기 — 바로 찍기(카메라) · 앨범에서 고르기 */
const photo = (type = 'image/jpeg') => ({ type })
eq('사진: 버튼 이름은 확정 문구 그대로', [PHOTO_CAMERA_LABEL, PHOTO_ALBUM_LABEL], ['📷 바로 찍기', '🖼️ 앨범에서 고르기'])
eq('사진: 남은 자리', [photoRoom(0), photoRoom(3), photoRoom(5), photoRoom(9)], [5, 2, 0, 0])
eq('사진: 이상한 값도 안전', [photoRoom(-2), photoRoom(Number.NaN)], [5, 5])
eq('사진: 사진인지(빈 type 은 사진으로 봄)', [isPhotoFile(photo()), isPhotoFile(photo('')), isPhotoFile(photo('video/mp4'))], [true, true, false])
eq('사진: 두 장 담기', mergePhotoFiles([], [photo(), photo('image/png')]), { files: [photo(), photo('image/png')], error: null })
eq('사진: 앞에 담은 사진 뒤에 붙음', mergePhotoFiles([photo('image/png')], [photo()]).files.length, 2)
eq(
  '사진: 5장을 넘으면 남은 자리만 담고 알려 줌',
  mergePhotoFiles([photo(), photo(), photo(), photo()], [photo(), photo(), photo()]),
  { files: [photo(), photo(), photo(), photo(), photo()], error: '사진은 5장까지라서 1장만 담았어요.' },
)
eq('사진: 가득 차면 담지 않고 알려 줌', mergePhotoFiles([photo(), photo(), photo(), photo(), photo()], [photo()]), {
  files: [photo(), photo(), photo(), photo(), photo()],
  error: '사진은 5장까지 올릴 수 있어요.',
})
eq('사진: 사진이 아닌 파일은 빼고 담음', mergePhotoFiles([], [photo(), photo('application/pdf')]).files, [photo()])
eq('사진: 아무것도 안 고르면 그대로', mergePhotoFiles([photo()], []).files.length, 1)

/* 앱 안 카메라 — 「📷 바로 찍기」가 크롬을 벗어나지 않고 찍는다 (2026-11-28) */
const gum = () => Promise.resolve(null)
eq(
  '카메라: https·PWA 에서 getUserMedia 가 있으면 앱 카메라',
  inAppCameraSupported({ mediaDevices: { getUserMedia: gum }, isSecureContext: true }),
  true,
)
eq('카메라: getUserMedia 가 없으면 사진 선택기', inAppCameraSupported({ mediaDevices: {}, isSecureContext: true }), false)
eq('카메라: mediaDevices 자체가 없으면 사진 선택기', inAppCameraSupported({}), false)
eq('카메라: 보안 환경이 아니면 사진 선택기', inAppCameraSupported({ mediaDevices: { getUserMedia: gum }, isSecureContext: false }), false)
eq('카메라: 서버(환경 없음)면 사진 선택기', inAppCameraSupported(null), false)
eq(
  '카메라: 뒤쪽 카메라 · 1280×960 · 소리 없음',
  cameraConstraints(),
  { audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 960 } } },
)
eq('카메라: 요청 크기 상수', [CAMERA_FRAME_WIDTH, CAMERA_FRAME_HEIGHT], [1280, 960])
eq('카메라: 찍은 사진은 1200px 이하', CAMERA_SHOT_MAX_SIZE, 1200)
eq('카메라: 숙제 사진 크기와 같음', CAMERA_SHOT_MAX_SIZE, HOMEWORK_PHOTO_MAX_SIZE)
eq('카메라: 확인 뒤 올리기 문구', CAMERA_USE_LABEL, '이대로 올리기')
eq(
  '카메라: 찍은 화면 크기(가로 사진)',
  cameraFrameSize(4000, 3000),
  { width: 1200, height: 900 },
)
eq('카메라: 찍은 화면 크기(작으면 그대로)', cameraFrameSize(640, 480), { width: 640, height: 480 })
eq('카메라: 찍은 화면 크기(세로 사진)', cameraFrameSize(960, 1280), { width: 900, height: 1200 })
eq('카메라: 파일 이름', cameraShotFileName(new Date(2026, 10, 28, 8, 34, 12)), 'camera-20261128-083412.jpg')
eq(
  '카메라: 권한을 거부하면 권한 안내',
  cameraErrorMessage(Object.assign(new Error('denied'), { name: 'NotAllowedError' })),
  '카메라 권한이 꺼져 있어요. 브라우저에서 카메라를 허용하거나 사진 선택기로 골라 주세요.',
)
eq(
  '카메라: 카메라가 없으면 찾지 못했다는 안내',
  cameraErrorMessage({ name: 'NotFoundError' }),
  '카메라를 찾지 못했어요. 사진 선택기로 골라 주세요.',
)
eq(
  '카메라: 다른 앱이 쓰고 있으면 안내',
  cameraErrorMessage({ name: 'NotReadableError' }),
  '카메라를 열지 못했어요(다른 앱이 쓰고 있을 수 있어요). 사진 선택기로 골라 주세요.',
)
eq(
  '카메라: 알 수 없는 오류도 사진 선택기로',
  cameraErrorMessage(new Error('boom')),
  '카메라를 열지 못했어요. 사진 선택기로 골라 주세요.',
)

const hw = (patch: Partial<HomeworkSubmission> = {}): HomeworkSubmission => ({
  id: 'h1',
  student_id: 'st1',
  session_id: 'se1',
  date: '2026-11-23',
  started_at: '2026-11-23T05:00:00.000Z',
  ended_at: '2026-11-23T05:40:00.000Z',
  submitted_minutes: 40,
  submitted_problems: 30,
  photo_paths: ['a.jpg'],
  status: 'pending',
  time_verdict: 'pending',
  problems_verdict: 'pending',
  approved_minutes: 0,
  approved_problems: 0,
  reject_reason: null,
  teacher_comment: null,
  submitted_at: '2026-11-23T05:41:00.000Z',
  reviewed_at: null,
  reviewed_by: null,
  created_at: '2026-11-23T05:41:00.000Z',
  updated_at: '2026-11-23T05:41:00.000Z',
  ...patch,
})

const hwList = [
  hw({ id: 'a', submitted_at: '2026-11-23T06:00:00.000Z' }),
  hw({ id: 'b', submitted_at: '2026-11-23T04:00:00.000Z' }),
  hw({ id: 'c', status: 'approved', submitted_at: '2026-11-23T05:00:00.000Z', time_verdict: 'approved', problems_verdict: 'rejected', approved_minutes: 40, approved_problems: 0 }),
  hw({ id: 'd', status: 'rejected', submitted_at: '2026-11-22T05:00:00.000Z', time_verdict: 'rejected', problems_verdict: 'rejected', reject_reason: '풀이 흔적 부족' }),
]
eq('숙제: 승인 대기 수', countPending(hwList), 2)
eq('숙제: 필터별 개수', [filterSubmissions(hwList, 'pending').length, filterSubmissions(hwList, 'approved').length, filterSubmissions(hwList, 'rejected').length, filterSubmissions(hwList, 'all').length], [2, 1, 1, 4])
eq('숙제: 관리자 대기 목록은 오래된 것부터', sortSubmissionsForAdmin(hwList, 'pending').map((s) => s.id), ['b', 'a'])
eq('숙제: 처리 내역은 최근 것부터', [sortSubmissionsForAdmin(hwList, 'approved').map((s) => s.id), sortSubmissionsForAdmin(hwList, 'rejected').map((s) => s.id)], [['c'], ['d']])
eq('숙제: 학생 대기 목록은 승인 전만·오래된 순', pendingHomeworkQueue([...hwList, hw({ id: 'a' })]).map((s) => s.id), ['b', 'a'])
eq('숙제: 문제 수가 없어도 대기 목록에 들어감', pendingHomeworkQueue([hw({ id: 'x', submitted_problems: null })]).length, 1)
eq('숙제: 요약 문구', submissionSummary({ submitted_minutes: 40, submitted_problems: 30 }), '40분 · 30문제')
eq('숙제: 문제 수 미입력 표시', submissionSummary({ submitted_minutes: 0, submitted_problems: null }), '0분 · 문제 수 미입력')
eq('숙제: 홈 한 줄', submissionLine({ date: '2026-11-23', submitted_minutes: 80, submitted_problems: 12 }), '11월 23일 (월) · 1시간 20분 · 12문제')

eq(
  '숙제: 승인 결과 줄',
  [
    approvedLine(hw({ status: 'approved', time_verdict: 'approved', problems_verdict: 'rejected', approved_minutes: 40 })),
    approvedLine(hw({ status: 'approved', time_verdict: 'approved', problems_verdict: 'approved', approved_minutes: 40, approved_problems: 30 })),
    approvedLine(hw({ status: 'rejected', time_verdict: 'rejected', problems_verdict: 'rejected' })),
    approvedLine(hw()),
  ],
  ['시간 40분 승인 · 문항 0문제', '시간 40분 승인 · 문항 30문제 승인', '시간 0분 · 문항 0문제', ''],
)
eq('숙제: 부분 반려 판별', [hasRejectedPart(hw()), hasRejectedPart(hw({ time_verdict: 'rejected' })), hasRejectedPart(hw({ status: 'approved', time_verdict: 'approved', problems_verdict: 'rejected' }))], [false, true, true])
eq('숙제: 반려 사유 다듬기', rejectReasonText({ reject_reason: '  답만 작성됨 ' }), '답만 작성됨')
eq('숙제: 기본 선택은 시간·문항 모두 승인', reviewDefaults({ submitted_problems: 30 }), { timeApproved: true, problemsApproved: true })
eq('숙제: 문제 수가 없으면 문항수는 승인 못 함', reviewDefaults({ submitted_problems: null }), { timeApproved: true, problemsApproved: false })
/* 2026-11-28 — 이미 승인/반려한 제출도 다시 열어 고친다 */
eq('숙제: 승인한 제출을 다시 열면 지난 결정 그대로', reviewDefaults({ submitted_problems: 30, status: 'approved', time_verdict: 'approved', problems_verdict: 'rejected' }), { timeApproved: true, problemsApproved: false })
eq('숙제: 반려한 제출을 다시 열면 지난 결정 그대로', reviewDefaults({ submitted_problems: null, status: 'rejected', time_verdict: 'rejected', problems_verdict: 'rejected' }), { timeApproved: false, problemsApproved: false })
eq('숙제: 확인 여부', [isReviewed(hw()), isReviewed(hw({ status: 'approved' })), isReviewed(hw({ status: 'rejected' }))], [false, true, true])
eq('숙제: 다시 고치기 안내', [rereviewNotice(hw()), rereviewNotice(hw({ status: 'approved' })), rereviewNotice(hw({ status: 'rejected' }))], [null, '이미 승인한 제출이에요 — 고쳐서 다시 저장할 수 있어요.', '이미 반려한 제출이에요 — 고쳐서 다시 저장할 수 있어요.'])
eq('숙제: 이미 확인한 제출도 저장 가능', [reviewBlockReason({ status: 'approved' }, true, true), reviewBlockReason({ status: 'rejected' }, true, true), reviewBlockReason({ status: 'approved' }, false, false)], [null, null, '모두 반려예요. 저장하면 이 제출은 0분·0문제로 확정돼요.'])
eq('숙제: 모두 반려는 저장 가능(0으로 확정)', reviewBlockReason({ status: 'pending' }, false, false), '모두 반려예요. 저장하면 이 제출은 0분·0문제로 확정돼요.')
eq(
  '숙제: 고쳐서 저장한 결과 문구',
  [
    reviewEditResultText({ previousStatus: 'approved', previousMinutes: 40, previousProblems: 12, status: 'rejected', minutes: 0, problems: 0 }),
    reviewEditResultText({ previousStatus: 'approved', previousMinutes: 40, previousProblems: 12, status: 'approved', minutes: 0, problems: 12 }),
    reviewEditResultText({ previousStatus: 'rejected', previousMinutes: 0, previousProblems: 0, status: 'approved', minutes: 40, problems: 12 }),
    reviewEditResultText({ previousStatus: 'approved', previousMinutes: 40, previousProblems: 12, status: 'approved', minutes: 40, problems: 12 }),
  ],
  [
    '반려로 고쳤어요. 이전 승인 40분 · 12개를 그날 기록에서 뺐어요.',
    '승인으로 고쳤어요. 그날 기록: 40분 · 12개 → 0분 · 12개',
    '승인으로 고쳤어요. 그날 기록: 0분 · 0개 → 40분 · 12개',
    '고쳐서 저장했어요. 그날 기록은 그대로예요.',
  ],
)
eq('숙제: 고쳐서 저장 문구에 드래곤볼 없음(별개)', [reviewEditResultText({ previousStatus: 'approved', previousMinutes: 40, previousProblems: 12, status: 'rejected', minutes: 0, problems: 0 }), reviewEditResultText({ previousStatus: 'rejected', previousMinutes: 0, previousProblems: 0, status: 'approved', minutes: 40, problems: 12 })].some((text) => text.includes('드래곤볼')), false)
eq('숙제: 저장 결과 문구', [reviewResultText('approved', 40, 30), reviewResultText('approved', 40, 0), reviewResultText('rejected', 0, 0)], ['시간 40분 · 문항 30개 승인했어요.', '시간 40분 · 문항 0개 승인했어요.', '모두 반려했어요. 기록에는 0으로 남고 다시 제출하지 않아요.'])
eq('숙제: 승인 결과에 드래곤볼 문구 없음(별개)', [reviewResultText('approved', 40, 30), reviewResultText('rejected', 0, 0)].some((text) => text.includes('드래곤볼')), false)
eq('숙제: 반려 사유는 한 줄·300자까지', [normalizeReason('  풀이   흔적\n부족 '), normalizeReason('가'.repeat(HOMEWORK_REASON_MAX + 20)).length], ['풀이 흔적 부족', HOMEWORK_REASON_MAX])
eq('숙제: 다음 대기로 넘어감', nextPendingSubmission(hwList, 'b')?.id, 'a')
eq('숙제: 대기 중인 다른 건이 없으면 끝', nextPendingSubmission([hw({ id: 'a' })], 'a'), null)
eq('숙제: 시간 표시', [formatSubmissionTime('2026-11-23T05:41:00.000Z'), studyWindowText('2026-11-23T05:00:00.000Z', '2026-11-23T05:40:00.000Z')], ['11월 23일 (월) 14:41', '시작 14:00 · 끝 14:40'])
eq('숙제: 처리 항목 문구', [verdictLabel('approved'), verdictLabel('rejected'), verdictLabel('pending')], ['승인', '반려', '대기'])
eq('숙제: 학생 이름 찾기', [submissionStudent({ students: { name: '이지빈', grade: '초1' } }), submissionStudent({ students: [{ name: '김민수', grade: '중1' }] }), submissionStudent({ students: null })], [{ name: '이지빈', grade: '초1' }, { name: '김민수', grade: '중1' }, { name: '학생', grade: '미지정' }])

/* 숙제 승인 「선생님 칭찬 한마디」 */
eq('칭찬: 칩은 4~6개', HOMEWORK_PRAISE_CHIPS.length >= 4 && HOMEWORK_PRAISE_CHIPS.length <= 6, true)
eq('칭찬: 칩 문구', HOMEWORK_PRAISE_CHIPS, ['풀이가 꼼꼼해요', '글씨가 깔끔해요', '어려운 문제 잘 고민했어요', '꾸준히 잘하고 있어요', '스스로 잘 풀었어요'])
eq('칭찬: 칩을 누르면 입력칸에 들어감', toggleChip('', '글씨가 깔끔해요'), '글씨가 깔끔해요')
eq('칭찬: 칩을 다시 누르면 빠짐', toggleChip('글씨가 깔끔해요', '글씨가 깔끔해요'), '')
eq('칭찬: 두 칩을 차례로', toggleChip(toggleChip('', '풀이가 꼼꼼해요'), '스스로 잘 풀었어요'), '풀이가 꼼꼼해요 스스로 잘 풀었어요')
eq('칭찬: 직접 쓴 글에 칩을 붙임', toggleChip('오늘도 수고했어요!', '꾸준히 잘하고 있어요'), '오늘도 수고했어요! 꾸준히 잘하고 있어요')
eq('칭찬: 칩을 빼도 직접 쓴 글은 그대로', toggleChip('오늘도 수고했어요! 꾸준히 잘하고 있어요', '꾸준히 잘하고 있어요'), '오늘도 수고했어요!')
eq('칭찬: 200자를 넘기면 칩을 넣지 않음', toggleChip('가'.repeat(HOMEWORK_COMMENT_MAX - 2), '글씨가 깔끔해요'), '가'.repeat(HOMEWORK_COMMENT_MAX - 2))
eq('칭찬 한마디: 공백을 한 줄로·200자까지', [normalizeComment('  풀이가\n  꼼꼼해요 '), normalizeComment('가'.repeat(HOMEWORK_COMMENT_MAX + 5)).length, normalizeComment(null)], ['풀이가 꼼꼼해요', HOMEWORK_COMMENT_MAX, ''])
eq('칭찬 한마디: 읽기', [teacherCommentText({ teacher_comment: ' 스스로 잘 풀었어요 ' }), teacherCommentText({ teacher_comment: null })], ['스스로 잘 풀었어요', ''])
eq(
  '칭찬 한마디: 승인한 건에만 민트 박스',
  [
    showsTeacherComment(hw({ status: 'approved', teacher_comment: '풀이가 꼼꼼해요' })),
    showsTeacherComment(hw({ status: 'approved', teacher_comment: '   ' })),
    showsTeacherComment(hw({ status: 'rejected', teacher_comment: '풀이가 꼼꼼해요' })),
    showsTeacherComment(hw({ status: 'pending', teacher_comment: '풀이가 꼼꼼해요' })),
  ],
  [true, false, false, false],
)

/* 지난 공부 마저 제출 — 학원(문제 수) · 숙제(사진+문제 수) 합치기 */
const sessionOf = (patch: Partial<StudySession> = {}): StudySession => ({
  id: 's1',
  student_id: 'st1',
  status: 'finished',
  started_at: '2026-11-23T04:00:00.000Z',
  paused_at: null,
  ended_at: '2026-11-23T04:30:00.000Z',
  last_heartbeat_at: '2026-11-23T04:30:00.000Z',
  paused_seconds: 0,
  auto_pause_count: 0,
  auto_paused_seconds: 0,
  date: '2026-11-23',
  minutes: 30,
  problems: null,
  problems_pending: true,
  created_at: '2026-11-23T04:00:00.000Z',
  ...patch,
})
eq(
  '지난 공부: 학원은 묻지 않고 숙제만 물어본다',
  mergePendingItems(
    [sessionOf({ id: 's1', ended_at: '2026-11-23T04:30:00.000Z', kind: 'academy' })],
    [hw({ id: 'h2', submitted_at: '2026-11-23T03:00:00.000Z', ended_at: '2026-11-23T03:00:00.000Z' })],
  ).map((item) => item.id),
  ['h2'],
)
eq(
  '지난 공부: 학원 세션만 있으면 목록이 비어 있다',
  mergePendingItems([sessionOf({ id: 's1', kind: 'academy' }), sessionOf({ id: 's2' })], []).length,
  0,
)
eq('지난 공부: 숙제는 승인 대기만', mergePendingItems([], [hw({ id: 'x' }), hw({ id: 'y', status: 'approved' })]).length, 1)
eq('지난 공부: 둘 다 없으면 빈 목록', mergePendingItems(null, null), [])
eq('지난 공부: 숙제가 있으면 홈 카드 문구를 바꿈', mergePendingItems([], [hw({ id: 'x' })]).some((item) => item.type === 'homework'), true)

/* 「오늘의 한줄」 — 124개·출처·중복 없음·열 때마다 무작위 한 개 */
eq('한줄: 124개', QUOTES.length, 124)
eq('한줄: 빈 문구나 빈 출처 없음', QUOTES.every((q) => q.text.trim().length > 0 && q.source.trim().length > 0), true)
eq('한줄: 같은 문구가 두 번 들어 있지 않음', new Set(QUOTES.map((q) => q.text.trim())).size, QUOTES.length)
eq('한줄: 모든 명언에 출처가 붙어 있음', QUOTES.every((q) => q.source.trim().length >= 2), true)
eq('한줄: 카드에 들어갈 길이(문구 80자 이하)', QUOTES.every((q) => q.text.length <= 80), true)
eq('한줄: 첫머리는 에디슨, 99번째는 이순신, 100번째부터 만화·영화', [QUOTES[0].source, QUOTES[98].source, QUOTES[99].source], ['토머스 에디슨', '이순신 (『난중일기』, 1597)', '라피키 (『라이온 킹』)'])
eq('한줄: 만화·영화 명대사 25개가 뒤에 붙음', QUOTES.slice(99).length, 25)
eq('한줄: 만화·영화 25개 모두 출처에 작품(『』)이 있음', QUOTES.slice(99).every((q) => q.source.includes('『')), true)

/* 화면을 열 때마다 한 개를 무작위로 고르고, 번호는 항상 0~123 안에 들어온다 */
eq('한줄: 난수가 0이면 첫 번째', pickQuote(() => 0), 0)
eq('한줄: 난수가 1에 가까우면 마지막', [pickQuote(() => 0.999999), pickQuote(() => 1)], [QUOTES.length - 1, QUOTES.length - 1])
eq('한줄: 범위를 벗어난 난수도 안전', [pickQuote(() => -0.5), pickQuote(() => 7)], [0, QUOTES.length - 1])
eq('한줄: 난수 값이 이상하면 첫 번째', [pickQuote(() => Number.NaN), pickQuote(() => Number.POSITIVE_INFINITY)], [0, 0])
const quotePicks = Array.from({ length: 124 }, (_, i) => pickQuote(() => i / 124))
eq('한줄: 124개 모두 고를 수 있음', new Set(quotePicks).size, QUOTES.length)
eq('한줄: 번호는 0~123 정수', quotePicks.every((index) => Number.isInteger(index) && index >= 0 && index < QUOTES.length), true)
let quoteOutOfRange = 0
for (let i = 0; i <= 1000; i += 1) {
  const picked = pickQuote(() => i / 1000)
  if (!Number.isInteger(picked) || picked < 0 || picked >= QUOTES.length) quoteOutOfRange += 1
}
eq('한줄: 1,001번 고른 번호가 모두 범위 안', quoteOutOfRange, 0)


/* 숙제 사진 초안 — 사진·문제 수가 튕겨도 살아남는 계산 */
const itemA = newPhotoItem({ name: 'a.jpg', blob: new Blob(['a']), preview: 'blob:a', state: 'uploading' })
const itemB = newPhotoItem({ name: 'b.jpg', path: 's/1-b.jpg', preview: 'https://x/b', state: 'ready' })
const itemC = newPhotoItem({ name: 'c.jpg', blob: new Blob(['c']), preview: 'blob:c', state: 'error' })
eq('사진 초안: 항목 key 는 서로 다름', new Set([itemA.key, itemB.key, itemC.key]).size, 3)
eq('사진 초안: 올라간 경로만 제출용', photoPathsOf([itemA, itemB, itemC]), ['s/1-b.jpg'])
eq('사진 초안: 못 올린 사진 찾기', photosToUpload([itemA, itemB, itemC]).map((item) => item.name), ['a.jpg', 'c.jpg'])
eq('사진 초안: 담긴 장수', photoCountOf([itemA, itemB, itemC]), 3)
eq('사진 초안: 더 담을 수 있는 장수', photoRoomOf([itemA, itemB]), 3)
eq('사진 초안: 다섯 장이면 0', photoRoomOf([itemA, itemB, itemC, newPhotoItem({}), newPhotoItem({})]), 0)
eq('사진 초안: 올리는 중인가', [isUploadingPhotos([itemA, itemB]), isUploadingPhotos([itemB])], [true, false])
eq('사진 초안: 다음 번호는 담긴 수', nextPhotoIndex([itemA, itemB]), 2)
eq('사진 초안: 경로 목록에서 되살리기', restorePhotoItems(['s/1.jpg', 's/1.jpg', '', null, 's/2.jpg']).map((item) => item.path), ['s/1.jpg', 's/2.jpg'])
eq('사진 초안: 되살린 사진은 올라간 상태', restorePhotoItems(['s/1.jpg'], { 's/1.jpg': 'https://x/1' }).map((item) => [item.state, item.preview]), [['ready', 'https://x/1']])
eq('사진 초안: 서명 주소가 없어도 목록에 남김', restorePhotoItems(['s/9.jpg']).map((item) => item.preview), [null])
eq('사진 초안: 문제 수 → DB 값', [draftProblemsOf(''), draftProblemsOf('0'), draftProblemsOf('030'), draftProblemsOf('12a'), draftProblemsOf('99999')], [null, 0, 30, 12, 999])
eq('사진 초안: DB 값 → 입력칸', [draftProblemsText(null), draftProblemsText(0), draftProblemsText(30)], ['', '', '30'])
eq('사진 초안: 창이 열려 있고 사진이 있으면 다시 연다', shouldReopenDraft({ draft_active: true, draft_open: true, photo_paths: ['s/1.jpg'], draft_problems: null }), true)
eq('사진 초안: 창이 열려 있고 문제 수만 있어도 다시 연다', shouldReopenDraft({ draft_active: true, draft_open: true, photo_paths: [], draft_problems: 12 }), true)
eq('사진 초안: 창을 닫았으면 다시 열지 않는다', shouldReopenDraft({ draft_active: true, draft_open: false, photo_paths: ['s/1.jpg'], draft_problems: 12 }), false)
eq('사진 초안: 빈 초안은 다시 열지 않는다', shouldReopenDraft({ draft_active: true, draft_open: true, photo_paths: [], draft_problems: null }), false)
eq('사진 초안: 진짜 제출 줄은 초안이 아님', shouldReopenDraft({ draft_active: false, draft_open: true, photo_paths: ['s/1.jpg'], draft_problems: 3 }), false)
eq('사진 초안: 초안이 없으면 false', [shouldReopenDraft(null), shouldReopenDraft(undefined)], [false, false])

/* 관리자 「수업 종료」 — 문제 수·안내 문구 */
eq('수업 종료: 빈 문제 수는 0', [parseEndProblems(''), parseEndProblems(null), parseEndProblems(undefined)], [0, 0, 0])
eq('수업 종료: 숫자는 그대로', [parseEndProblems('0'), parseEndProblems('7'), parseEndProblems(25)], [0, 7, 25])
eq('수업 종료: 앞의 0·공백·글자 섞임 정리', [parseEndProblems('030'), parseEndProblems(' 25 '), parseEndProblems('12a')], [30, 25, 12])
eq('수업 종료: 999 를 넘지 않음', [parseEndProblems('99999'), parseEndProblems(12000)], [999, 999])
eq('수업 종료: 숫자가 없으면 0', [parseEndProblems('abc'), parseEndProblems('-'), parseEndProblems(Number.NaN)], [0, 0, 0])
eq('수업 종료: 입력칸은 숫자만·3자리', [endProblemsText(''), endProblemsText('030'), endProblemsText('12a'), endProblemsText('99999')], ['', '30', '12', '999'])
eq('수업 종료: 안내 — 학원은 바로 기록', endStudyKindNotice('academy').includes('바로 들어가요'), true)
eq('수업 종료: 안내 — 숙제는 승인', [endStudyKindNotice('homework').includes('승인'), endStudyKindNotice('homework').includes('사진')], [true, true])
eq('수업 종료: 확인 요약 — 공부 중', endStudySummary({ name: '이지빈', kind: 'academy', status: 'running', seconds: 1531 }), '이지빈 · 🏫 학원 공부 · 공부 중 25:31')
eq('수업 종료: 확인 요약 — 쉬는 중', endStudySummary({ name: '이지빈', kind: 'homework', status: 'paused', seconds: 59 }), '이지빈 · 🏠 숙제 공부 · 잠깐 쉬는 중 00:59')
eq('수업 종료: 끝난 안내 — 학원', endStudyDoneText({ name: '이지빈', kind: 'academy' }, 25, 7, false), '이지빈 · 🏫 학원 공부 25분 · 푼 숙제 7개로 수업을 마무리했어요.')
eq('수업 종료: 끝난 안내 — 숙제 승인 대기', endStudyDoneText({ name: '이지빈', kind: 'homework' }, 20, 0, true).includes('승인 대기로 넘겼어요'), true)
eq('수업 종료: 끝난 안내 — 숙제 기록 없음', endStudyDoneText({ name: '이지빈', kind: 'homework' }, 0, 0, false).includes('남길 것이 없어요'), true)
eq('수업 종료: 이미 끝난 세션 안내', endStudyAlreadyText('이지빈'), '이지빈 학생의 공부는 이미 끝나 있었어요. 기록은 그대로 두었어요.')

/* 새 배포 감지 — 서버 index.html 의 번들 이름 비교 (2026-11-27) */
eq('새 배포: 번들 이름 추출', bundleFromHtml('<script type="module" crossorigin src="/assets/index-B7tUziBA.js"></script>'), '/assets/index-B7tUziBA.js')
eq('새 배포: 다른 자산·스타일은 상관없음', bundleFromHtml('/assets/index-CvKnG_PY.css /assets/html2canvas.esm-Dw6mdHwC.js'), '')
eq('새 배포: 번들이 없으면 비움', [bundleFromHtml(''), bundleFromHtml('<div>선오공</div>')], ['', ''])

/* 문구 — 통합 앱 이름은 「훈출」 (2026-11-27) */
eq('문구: 훈출 세션 안내 — 훈출 표기', friendlyError('session_managed_by_kiosk'), '학원 공부는 훈출(등·하원)에서 하원하면 자동으로 마무리돼요.')
eq('문구: 훈출 세션 안내(academy_) — 훈출 표기', friendlyError('academy_managed_by_kiosk').includes('훈출(등·하원)'), true)
eq('문구: 옛 표기(출훈) 없음', [friendlyError('session_managed_by_kiosk').includes('출훈'), friendlyError('academy_managed_by_kiosk').includes('출훈')], [false, false])
eq('문구: 문제 수 이미 입력 안내', friendlyError('problems_not_pending'), '이미 문제 수를 입력한 공부예요.')
eq('문구: 학원 등원 중 숙제 시작 안내', friendlyError('academy_session_active'), '학원 등원 중에는 숙제 공부를 시작할 수 없어요.')
eq('문구: 학원 등원 중 안내는 옛 표기 없음', friendlyError('academy_session_active').includes('출훈'), false)


/* 공부기록 달력 — 격자·날짜별 합계·하루 상세 (2026-11-28) */
const calStudents = [
  { id: 's1', name: '김민수', code: '1111', grade: '중2', created_at: '2026-11-01T00:00:00Z' },
  { id: 's2', name: '이지빈', code: '2222', grade: '초1', created_at: '2026-11-01T00:00:00Z' },
  { id: 's3', name: '박서연', code: '3333', grade: '중1', created_at: '2026-11-01T00:00:00Z' },
]
const calLogs = [
  {
    id: 'l1', student_id: 's1', date: '2026-11-25', minutes: 70, problems: 9,
    academy_minutes: 70, academy_problems: 9, homework_minutes: 0, homework_problems: 0,
    updated_at: '2026-11-25T10:00:00Z',
  },
  {
    id: 'l2', student_id: 's2', date: '2026-11-25', minutes: 40, problems: 6,
    academy_minutes: 0, academy_problems: 0, homework_minutes: 40, homework_problems: 6,
    updated_at: '2026-11-25T10:00:00Z',
  },
  {
    id: 'l3', student_id: 's2', date: '2026-11-26', minutes: 95, problems: 13,
    academy_minutes: 60, academy_problems: 8, homework_minutes: 35, homework_problems: 5,
    updated_at: '2026-11-26T10:00:00Z',
  },
  {
    id: 'l4', student_id: 's1', date: '2026-12-01', minutes: 30, problems: 4,
    academy_minutes: 30, academy_problems: 4, homework_minutes: 0, homework_problems: 0,
    updated_at: '2026-12-01T10:00:00Z',
  },
]
const calIndex = indexLogs(calLogs)

eq('달력: 2026-11 은 일요일로 시작', buildMonthGrid('2026-11')[0], { date: '2026-11-01', day: 1, inMonth: true })
eq('달력: 2026-11 은 30칸 + 마지막 주 채움 = 35칸', buildMonthGrid('2026-11').length, 35)
eq('달력: 2026-11 마지막 칸은 12/5', buildMonthGrid('2026-11')[34], { date: '2026-12-05', day: 5, inMonth: false })
eq('달력: 2026-11 이번 달 칸 수', buildMonthGrid('2026-11').filter((cell) => cell.inMonth).length, 30)
eq('달력: 2026-09 앞은 8월 30·31일로 채움', buildMonthGrid('2026-09').slice(0, 3), [
  { date: '2026-08-30', day: 30, inMonth: false },
  { date: '2026-08-31', day: 31, inMonth: false },
  { date: '2026-09-01', day: 1, inMonth: true },
])
eq('달력: 2026-09 도 7의 배수 칸', buildMonthGrid('2026-09').length % 7, 0)
eq('달력: 잘못된 달은 빈 격자', buildMonthGrid('').length, 0)
eq('달력: 학원 기록 판정', [hasKind(calLogs[0], 'academy'), hasKind(calLogs[0], 'homework')], [true, false])
eq('달력: 숙제 기록 판정', [hasKind(calLogs[1], 'academy'), hasKind(calLogs[1], 'homework')], [false, true])
eq('달력: 기록 없음 판정', [hasKind(null, 'academy'), hasKind(undefined, 'homework')], [false, false])
eq('달력: 두 종류 다 있으면 둘 다 참', [hasKind(calLogs[2], 'academy'), hasKind(calLogs[2], 'homework')], [true, true])
eq('달력: 하루 합계 — 학원만', addLogToDaySum({ ...EMPTY_DAY_SUM }, calLogs[0]), {
  academyStudents: 1, academyMinutes: 70, academyProblems: 9,
  homeworkStudents: 0, homeworkMinutes: 0, homeworkProblems: 0, students: 1,
})
eq('달력: 하루 합계 — 둘 다', addLogToDaySum({ ...EMPTY_DAY_SUM }, calLogs[2]), {
  academyStudents: 1, academyMinutes: 60, academyProblems: 8,
  homeworkStudents: 1, homeworkMinutes: 35, homeworkProblems: 5, students: 1,
})
const novSums = monthDaySums(calStudents, calIndex, '2026-11')
eq('달력: 11/25 학원 인원·시간', [novSums.get('2026-11-25')?.academyStudents, novSums.get('2026-11-25')?.academyMinutes], [1, 70])
eq('달력: 11/25 숙제 인원·시간', [novSums.get('2026-11-25')?.homeworkStudents, novSums.get('2026-11-25')?.homeworkMinutes], [1, 40])
eq('달력: 11/26 한 학생이 두 종류', [novSums.get('2026-11-26')?.academyStudents, novSums.get('2026-11-26')?.homeworkStudents], [1, 1])
eq('달력: 다른 달 기록은 빼고 센다', [novSums.has('2026-12-01'), novSums.size], [false, 2])
eq('달력: 필터에 없는 학생은 세지 않는다', monthDaySums([calStudents[0]], calIndex, '2026-11').get('2026-11-26'), undefined)
const novTotal = sumMonth(novSums.values())
eq('달력: 달 합계 — 학원·숙제 인원/시간', [
  novTotal.academyStudents, novTotal.academyMinutes, novTotal.homeworkStudents, novTotal.homeworkMinutes,
], [2, 130, 2, 75])
eq('달력: 달 합계 — 문제', [novTotal.academyProblems, novTotal.homeworkProblems], [17, 11])
const day = dayBreakdown(calStudents, calIndex, '2026-11-25')
eq('달력: 11/25 학원 학생', day.academy.map((s) => s.name), ['김민수'])
eq('달력: 11/25 숙제 학생', day.homework.map((s) => s.name), ['이지빈'])
eq('달력: 11/25 기록 없는 학생', day.missing.map((s) => s.name), ['박서연'])
const day2 = dayBreakdown(calStudents, calIndex, '2026-11-26')
eq('달력: 11/26 한 학생이 양쪽 목록에', [day2.academy.map((s) => s.name), day2.homework.map((s) => s.name)], [['이지빈'], ['이지빈']])
eq('달력: 11/26 기록 없는 학생 둘 (학년 순)', day2.missing.map((s) => s.name), ['박서연', '김민수'])
eq('달력: 달 이름', [monthLabel('2026-11'), monthLabel('2027-01')], ['2026년 11월', '2027년 1월'])
eq('달력: 칸 시간 — 1시간 미만은 분', [cellTimeText(0), cellTimeText(45)], ['0분', '45분'])
eq('달력: 칸 시간 — 시간은 분을 버린다', [cellTimeText(70), cellTimeText(90), cellTimeText(2189)], ['1시간', '1시간', '36시간'])
eq('달력: 칸 시간 — 59분은 다음 시간으로 넘기지 않는다', [cellTimeText(89), cellTimeText(119)], ['1시간', '1시간'])

/* 드래곤볼 쏘기 문구 — 달력·오늘 공부 이력 (2026-11-28) */
eq('쏘기: 중복 학생은 한 번만', uniqueIds(['a', 'b', 'a', '']), ['a', 'b'])
eq('쏘기: 학원 일괄 확인 문구', bulkConfirmText('academy', 12, 1), '🏫 학원공부한 12명에게 드래곤볼 1개씩 쏠까요?')
eq('쏘기: 숙제 일괄 확인 문구', bulkConfirmText('homework', 3, 2), '🏠 숙제공부한 3명에게 드래곤볼 2개씩 쏠까요?')
eq('쏘기: 학원 일괄 결과 문구', bulkSentText('academy', 12, 1), '🏫 학원공부 12명에게 드래곤볼 1개씩 쏘았어요!')
eq('쏘기: 받을 학생이 없으면 안내', bulkSentText('homework', 0, 1), '드래곤볼을 받을 학생이 없어요.')
eq('쏘기: 개별 결과에 나온 성구', individualSentText(2, [4, 7]), '드래곤볼 2개 — 4성구 · 7성구')
eq('쏘기: 개별 결과에 성구가 없으면', individualSentText(1, []), '드래곤볼 1개를 쏘았어요.')
eq('쏘기: 이력 메모 — 일괄', sendNote('academy', '2026-11-25'), '학원공부 일괄 (11/25)')
eq('쏘기: 이력 메모 — 오늘 일괄', sendNote('homework', null), '숙제공부 일괄')
eq('쏘기: 이력 메모 — 개별', sendNote('homework', '2026-11-26', true), '숙제공부 개별 (11/26)')

/* 숙제관리·질문함 카드에서 바로 쏘기 (2026-12-04) */
eq('바로 쏘기: 결과 문구(성구까지)', panelSentText('이지빈', 2, [3, 5]), '이지빈에게 드래곤볼 2개를 쐈어요 (3성구 · 5성구)')
eq('바로 쏘기: 결과 문구(성구 없음)', panelSentText('이지빈', 1, []), '이지빈에게 드래곤볼 1개를 쐈어요')
eq('바로 쏘기: 성구가 없으면 괄호도 없다', panelSentText('이지빈', 3, null), '이지빈에게 드래곤볼 3개를 쐈어요')
eq('바로 쏘기: 이름이 비면 학생', panelSentText('  ', 1, [7]), '학생에게 드래곤볼 1개를 쐈어요 (7성구)')
eq('바로 쏘기: 개수는 1~99로 맞춘다', [panelSentText('지빈', 0, []), panelSentText('지빈', 120, [])], [
  '지빈에게 드래곤볼 1개를 쐈어요',
  '지빈에게 드래곤볼 99개를 쐈어요',
])
eq(
  '바로 쏘기: 성구는 그 학생 몫(awards)을 먼저',
  grantedStars({ stars: [1], awards: [{ student_id: 'b', stars: [4, 7], total: 2, dragonballs: {} }] }, 'b'),
  [4, 7],
)
eq('바로 쏘기: awards 에 없으면 마지막 stars', grantedStars({ stars: [2, 2] }, 'zz'), [2, 2])
eq('바로 쏘기: 성구 값이 이상하면 버린다', grantedStars({ stars: [0, 3, 9, 2.7] }, null), [3, 2])
eq('바로 쏘기: 성구가 아예 없으면 빈 배열', grantedStars({}, 'a'), [])

/* 학생 「공부 기록」 달력 — 등·하원·자동 마감·공부 기록 없음 (2026-11-28) */
const dayRec = (over: Partial<import('../src/lib/types').StudentDayRecord>) => ({
  record_date: '2026-11-20',
  check_in_at: '2026-11-20T06:36:00+00:00',
  check_out_at: '2026-11-20T08:48:00+00:00',
  check_out_auto: false,
  check_out_missing: false,
  visits: 1,
  academy_minutes: 131,
  academy_problems: 43,
  homework_minutes: 40,
  homework_problems: 6,
  ...over,
})
const normalDay = buildDayView('2026-11-20', dayRec({}))
eq('학생달력: 등원·하원 (UTC→한국 시간)', attendanceLine(normalDay.attendance), '15:36 등원 ~ 17:48 하원')
eq('학생달력: 학원 시간 글', academyTimeText(normalDay), '2시간 11분')
eq('학생달력: 숙제 시간 글', homeworkTimeText(normalDay), '40분')
eq('학생달력: 푼 문제 글', problemsText(normalDay.homeworkProblems), '푼 문제 6개')
eq('학생달력: 하루 합계 시간·문제', [dayTotalMinutes(normalDay), dayTotalProblems(normalDay)], [171, 49])
eq('학생달력: 점 — 학원·숙제 모두', dayDots(normalDay), { academy: true, homework: true })
eq('학생달력: 보여 줄 것 있음', dayHasContent(normalDay), true)

const autoDay = buildDayView('2026-11-21', dayRec({ record_date: '2026-11-21', check_in_at: '2026-11-21T06:31:00+00:00', check_out_at: '2026-11-21T12:30:00+00:00', check_out_auto: true }))
eq('학생달력: 자동 마감은 21:30 을 하원으로 안 보여 준다', attendanceLine(autoDay.attendance), '15:31 등원 · 하원 미확인(자동 마감)')
eq('학생달력: 자동 마감이면 하원 시각 없음', autoDay.attendance?.outAt ?? null, '2026-11-21T12:30:00+00:00')

const inDay = buildDayView('2026-11-22', dayRec({ record_date: '2026-11-22', check_in_at: '2026-11-22T06:30:00+00:00', check_out_at: null, check_out_missing: true }))
eq('학생달력: 재원 중 문구', attendanceLine(inDay.attendance), '15:30 등원 · 아직 학원에 있어요')

const noAtt = buildDayView('2026-11-24', null, { id: 'l1', student_id: 's1', date: '2026-11-24', minutes: 135, problems: 45, academy_minutes: 135, academy_problems: 45, homework_minutes: 0, homework_problems: 0, updated_at: '' })
eq('학생달력: 출결 없이 공부만 있는 날', attendanceLine(noAtt.attendance), '등·하원 기록 없음')
eq('학생달력: 공부만 있는 날 학원 시간', academyTimeText(noAtt), '2시간 15분')
eq('학생달력: 공부만 있는 날 숙제는 기록 없음', homeworkTimeText(noAtt), '기록 없음')

const oldDay = buildDayView('2026-10-15', dayRec({ record_date: '2026-10-15', check_in_at: '2026-10-15T15:10:00+09:00', check_out_at: '2026-10-15T17:20:00+09:00', academy_minutes: 0, academy_problems: 0, homework_minutes: 0, homework_problems: 0 }))
eq('학생달력: 출결만 있는 날(10월) 시각', attendanceLine(oldDay.attendance), '15:10 등원 ~ 17:20 하원')
eq('학생달력: 출결만 있는 날 학원 문구', academyTimeText(oldDay), '공부 시간 기록 없음')
eq('학생달력: 출결만 있어도 보여 줄 것이 있다', [dayHasContent(oldDay), dayDots(oldDay)], [true, { academy: false, homework: false }])

const zeroMin = buildDayView('2026-11-19', dayRec({ record_date: '2026-11-19', academy_minutes: 0, academy_problems: 47, homework_minutes: 0, homework_problems: 0 }))
eq('학생달력: 0분인데 푼 문제만 있으면', academyTimeText(zeroMin), '시간 기록 없음')
eq('학생달력: 0분이어도 문제가 있으면 점', dayDots(zeroMin), { academy: true, homework: false })

const emptyDay = buildDayView('2026-11-25', null, null)
eq('학생달력: 아무 기록 없는 날', [attendanceLine(emptyDay.attendance), academyTimeText(emptyDay), homeworkTimeText(emptyDay), dayHasContent(emptyDay)], ['등·하원 기록 없음', '기록 없음', '기록 없음', false])
eq('학생달력: 아무 기록 없는 날 점 없음', dayDots(emptyDay), { academy: false, homework: false })

/* 두 값을 날짜로 합치기 — DB 함수 값이 study_logs 값보다 우선 */
const merged = buildDayViews(
  [dayRec({}), dayRec({ record_date: '2026-11-21', check_in_at: '2026-11-21T06:31:00+00:00', academy_minutes: 5, academy_problems: 2 })],
  [
    { id: 'l1', student_id: 's1', date: '2026-11-20', minutes: 0, problems: 0, academy_minutes: 0, academy_problems: 0, homework_minutes: 0, homework_problems: 0, updated_at: '' },
    { id: 'l2', student_id: 's1', date: '2026-11-26', minutes: 90, problems: 30, academy_minutes: 90, academy_problems: 30, homework_minutes: 0, homework_problems: 0, updated_at: '' },
  ],
)
eq('학생달력: 함수 값이 기록 값보다 우선', [merged.get('2026-11-20')?.academyMinutes, merged.get('2026-11-20')?.attendance !== null], [131, true])
eq('학생달력: 함수 값에 없는 날은 기록만', [merged.get('2026-11-26')?.academyMinutes, merged.get('2026-11-26')?.attendance ?? null], [90, null])
eq('학생달력: 달력에 그릴 날 수(합집합)', merged.size, 3)

/* 달을 바꿀 때 처음 고를 날 */
eq('학생달력: 이번 달 → 오늘', defaultSelectedDate('2026-11', '2026-11-28'), '2026-11-28')
eq('학생달력: 지난 달 → 마지막 날', defaultSelectedDate('2026-10', '2026-11-28'), '2026-10-31')
eq('학생달력: 지난 달 2월 → 28일', defaultSelectedDate('2026-02', '2026-11-28'), '2026-02-28')
eq('학생달력: 다음 달 → 고를 날 없음', defaultSelectedDate('2026-12', '2026-11-28'), null)
eq('학생달력: 다음 달은 열지 않는다', [canOpenMonth('2026-12', '2026-11-28'), canOpenMonth('2026-11', '2026-11-28'), canOpenMonth('2026-10', '2026-11-28')], [false, true, true])

/* 창 겹겹이 — body 스크롤 잠금 (2026-11-28 숙제 제출 후 화면 멈춤)
   예전에는 창마다 원래 값을 따로 저장해 두어, 창이 두 겹일 때 나중 값(hidden)이 먼저 창의
   "원래 값" 으로 굳고 마지막에 hidden 이 남았다. 이제는 횟수를 세어 마지막에 한 번만 되돌린다. */
const fakeBody = () => ({ style: { overflow: '' as string } })
{
  const body = fakeBody()
  const lock = createScrollLock(() => body)
  lock.lock()
  eq('스크롤잠금: 창 하나 → 잠김', body.style.overflow, 'hidden')
  lock.lock()
  eq('스크롤잠금: 창 두 겹 → 그대로 잠김', [body.style.overflow, lock.count()], ['hidden', 2])
  lock.unlock()
  eq('스크롤잠금: 하나 닫으면 아직 잠김', [body.style.overflow, lock.count()], ['hidden', 1])
  lock.unlock()
  eq('스크롤잠금: 마지막 창이 닫히면 풀림', [body.style.overflow, lock.count()], ['', 0])

  /* 닫는 순서가 뒤집혀도(보낸 창이 나중에 닫혀도) 원래대로 */
  lock.lock()
  lock.lock()
  lock.unlock()
  lock.unlock()
  eq('스크롤잠금: 반대 순서로 닫아도 풀림', body.style.overflow, '')

  /* 처음 값이 hidden 이 아니면 그 값 그대로 */
  const other = { style: { overflow: 'auto' } }
  const otherLock = createScrollLock(() => other)
  otherLock.lock()
  otherLock.lock()
  otherLock.unlock()
  otherLock.unlock()
  eq('스크롤잠금: 처음 값(auto)으로 되돌린다', other.style.overflow, 'auto')

  /* 같은 창을 두 번 풀어도 다른 창의 잠금을 풀지 않는다 */
  const body2 = fakeBody()
  const lock2 = createScrollLock(() => body2)
  lock2.lock()
  lock2.lock()
  lock2.unlock()
  lock2.unlock()
  lock2.unlock()
  eq('스크롤잠금: 남는 unlock 은 무시(음수 없음)', [body2.style.overflow, lock2.count()], ['', 0])

  /* 화면이 통째로 바뀔 때의 안전장치 */
  const body3 = fakeBody()
  const lock3 = createScrollLock(() => body3)
  lock3.lock()
  lock3.lock()
  lock3.reset()
  eq('스크롤잠금: reset 은 한 번에 푼다', [body3.style.overflow, lock3.count()], ['', 0])
}

/* 숙제 제출 직후 — 「제출 N개 · 승인 전」으로 방금 낸 문제 수와 오늘 합계를 구분 (2026-11-29) */
eq('숙제제출직후: 제출 문제 수 문구', submittedProblemsText(12), '제출 12개 · 승인 전')
eq('숙제제출직후: 문제 수가 없으면 0개', submittedProblemsText(null), '제출 0개 · 승인 전')
eq('숙제제출직후: 음수·소수는 정리', [submittedProblemsText(-3), submittedProblemsText(7.6)], ['제출 0개 · 승인 전', '제출 7개 · 승인 전'])
eq('숙제제출직후: 오늘 문제 합계 줄 이름', [approvedProblemsTotalLabel(true), approvedProblemsTotalLabel(false)], ['오늘 문제 합계(승인된 것)', '오늘 문제 합계'])
eq('숙제제출직후: 오늘 기록 줄 이름', [approvedTodayLabel(true), approvedTodayLabel(false)], ['오늘 기록(승인된 것)', '오늘 합계'])
eq('숙제제출직후: 승인 전 안내에 합계 제외 설명', pendingApprovalNote(), '방금 낸 문제 수는 승인 전이라 ‘오늘 문제 합계’에 아직 들어가지 않았어요.')

/* 한글 조합(IME) 중 글자가 지워지지 않게 — 글자 수는 조합이 끝난 뒤에 자른다 (2026-11-29) */
eq('IME: 제한 안이면 그대로', commitImeValue('타자', 200), '타자')
eq('IME: 제한을 넘으면 자른다', [commitImeValue('타자', 1), commitImeValue('아홉글자제한', 3)], ['타', '아홉글'])
eq('IME: 제한 없으면 그대로', [commitImeValue('타자'), commitImeValue('타자', undefined)], ['타자', '타자'])
eq('IME: 조합 중에는 자르지 않는다', shouldTrimNow(true, '타자타자', 2), false)
eq('IME: 조합이 끝나면 자른다', shouldTrimNow(false, '타자타자', 2), true)
eq('IME: 넘지 않으면 안 자른다', [shouldTrimNow(false, '타자', 2), shouldTrimNow(false, '타자', 200)], [false, false])
eq(
  'IME: 이모지를 반토막으로 남기지 않는다',
  [commitImeValue('타😀자', 2), commitImeValue('😀😀', 1)],
  ['타', ''],
)


/* ------------------------------------------------------------------ */
/* 관리자 랭킹 A4 포스터 PDF (2026-12-02 — 훈출에서 이식)               */
/* ------------------------------------------------------------------ */

/* 포스터에는 실명 대신 학년 + 닉네임만 */
eq('포스터: 학년+닉네임', posterStudentLabel({ grade: '중1', nickname: '하늘' }), '중1 하늘')
eq('포스터: 닉네임 없으면 수련생', posterStudentLabel({ grade: '중1', nickname: null }), '중1 수련생')
eq('포스터: 빈 닉네임도 수련생', posterStudentLabel({ grade: '중1', nickname: '   ' }), '중1 수련생')
eq('포스터: 학년이 없으면 닉네임만', posterStudentLabel({ grade: '', nickname: '하늘' }), '하늘')
eq('포스터: 학년·닉네임 모두 없으면 수련생', posterStudentLabel({ grade: null, nickname: null }), '수련생')
eq('포스터: 이름(실명)은 쓰지 않는다', posterStudentLabel({ grade: '고2', nickname: '별' }), '고2 별')

/* 학원 이름은 박아 두지 않고 academy.ts 기본값을 쓴다 */
eq('포스터: 학원 이름 기본값', academyNameOf({}), '훈수학학원')
eq('포스터: 학원 이름이 비면 기본값', academyNameOf({ academyName: '   ' }), '훈수학학원')
eq('포스터: 넘긴 학원 이름', academyNameOf({ academyName: '다른학원' }), '다른학원')

/* 파일명 — 기간·학년·학원 이름을 그대로 */
eq(
  '포스터: 파일명(이번 달)',
  rankingPosterFilename('훈수학학원', '2026년 12월', '전체 학년'),
  '훈수학학원_2026년_12월_랭킹.pdf',
)
eq('포스터: 파일명(전체 누적)', rankingPosterFilename('훈수학학원', '전체 누적', '전체 학년'), '훈수학학원_전체누적_랭킹.pdf')
eq('포스터: 파일명(학년)', rankingPosterFilename('훈수학학원', '2026년 11월', '중2'), '훈수학학원_2026년_11월_중2_랭킹.pdf')
eq('포스터: 파일명에 못 쓰는 글자는 지운다', rankingPosterFilename('A/B 학원', '2026년 11월', '전체 학년'), 'AB_학원_2026년_11월_랭킹.pdf')

/* 카드 줄 배치 — 월초 동점이 수십 명이어도 글씨가 겹치지 않게 */
eq('포스터 줄: 3명은 그대로', posterRowPlan(3, 228), { shown: 3, hidden: 0, rowH: 76, topGap: 0 })
eq('포스터 줄: 7명까지는 그대로', [posterRowPlan(6, 228).hidden, posterRowPlan(7, 228).hidden], [0, 0])
const crowded = posterRowPlan(25, 228)
eq('포스터 줄: 25명은 6명만 싣고 19명 접기', [crowded.shown, crowded.hidden], [6, 19])
eq('포스터 줄: 싣지 못한 사람을 빠짐없이 센다', crowded.shown + crowded.hidden, 25)
eq('포스터 줄: 접어도 줄 높이는 하한 이상', crowded.rowH >= POSTER_MIN_ROW_H, true)
eq('포스터 줄: 두 명 넘치면 두 명을 접는다', [posterRowPlan(8, 228).shown, posterRowPlan(8, 228).hidden], [6, 2])
eq('포스터 줄: 한 명짜리 카드는 가운데', posterRowPlan(1, 228).rowH, 228)

/* ------------------------------------------------------------------ */
/* 관리자 랭킹 기간 — 학기별·연간·전체 누적 첫 기록일 (2026-12-02)      */
/* ------------------------------------------------------------------ */

/* 그 날짜가 속한 학기 — 1·2월은 지난해 2학기 */
eq('기간: 3월 1일은 1학기 시작', currentSemester('2026-03-01'), { year: 2026, semester: 1 })
eq('기간: 8월 31일까지 1학기', currentSemester('2026-08-31'), { year: 2026, semester: 1 })
eq('기간: 9월 1일부터 2학기', currentSemester('2026-09-01'), { year: 2026, semester: 2 })
eq('기간: 12월은 2학기', currentSemester('2026-12-02'), { year: 2026, semester: 2 })
eq('기간: 1월은 지난해 2학기', currentSemester('2026-01-15'), { year: 2025, semester: 2 })
eq('기간: 2월 말일도 지난해 2학기', currentSemester('2026-02-28'), { year: 2025, semester: 2 })

/* 학기·연간 범위 */
eq('기간: 1학기 범위', semesterRange(2026, 1), { start: '2026-03-01', end: '2026-08-31' })
eq('기간: 2학기 범위(다음 해 2월 말일)', semesterRange(2026, 2), { start: '2026-09-01', end: '2027-02-28' })
eq('기간: 윤년 다음 해는 2월 29일까지', semesterRange(2023, 2), { start: '2023-09-01', end: '2024-02-29' })
eq('기간: 연간 범위', yearRange(2026), { start: '2026-01-01', end: '2026-12-31' })
eq('기간: 학기 이름', [semesterLabel(2026, 2), yearLabel(2026)], ['2026년 2학기', '2026년 연간'])

/* 고른 기간의 범위·이름 */
const pickRange = (patch: Partial<RankingPeriodSelection>, today = '2026-12-02', firstRecord: string | null = '2026-11-20') =>
  rankingPeriodRange(
    { period: 'this', pickedMonth: '2026-12', pickedYear: 2026, pickedSemester: 2, ...patch },
    today,
    firstRecord,
  )

eq('기간: 전체 누적은 실제 첫 기록일부터', pickRange({ period: 'all' }), {
  start: '2026-11-20',
  end: '2026-12-02',
  label: '전체 누적',
})
eq('기간: 기록이 없으면 오늘 하루', pickRange({ period: 'all' }, '2026-12-02', null), {
  start: '2026-12-02',
  end: '2026-12-02',
  label: '전체 누적',
})
eq('기간: 첫 기록일이 오늘보다 뒤면 오늘', pickRange({ period: 'all' }, '2026-12-02', '2027-01-05').start, '2026-12-02')
eq('기간: 이번 학기는 오늘까지', pickRange({ period: 'semester' }), {
  start: '2026-09-01',
  end: '2026-12-02',
  label: '2026년 2학기',
})
eq('기간: 지난 학기는 끝까지', pickRange({ period: 'semester', pickedSemester: 1 }), {
  start: '2026-03-01',
  end: '2026-08-31',
  label: '2026년 1학기',
})
eq('기간: 학기 이름은 고른 해·학기 그대로', pickRange({ period: 'semester', pickedYear: 2025, pickedSemester: 2 }), {
  start: '2025-09-01',
  end: '2026-02-28',
  label: '2025년 2학기',
})
eq('기간: 올해 연간은 오늘까지', pickRange({ period: 'year' }), {
  start: '2026-01-01',
  end: '2026-12-02',
  label: '2026년 연간',
})
eq('기간: 지난해 연간은 12월 31일까지', pickRange({ period: 'year', pickedYear: 2025 }), {
  start: '2025-01-01',
  end: '2025-12-31',
  label: '2025년 연간',
})
eq('기간: 아직 오지 않은 학기는 오늘로 접는다', pickRange({ period: 'semester', pickedYear: 2027, pickedSemester: 1 }), {
  start: '2026-12-02',
  end: '2026-12-02',
  label: '2027년 1학기',
})
eq('기간: 이번 달은 1일부터 오늘까지', pickRange({ period: 'this' }), {
  start: '2026-12-01',
  end: '2026-12-02',
  label: '2026년 12월',
})

/* 학기·연도 선택 목록 — 최신부터, 첫 기록이 있는 해까지 */
eq('기간: 학기 목록(첫 기록 2026-11-20)', semesterChoices('2026-11-20', '2026-12-02').map((c) => c.label), [
  '2026년 2학기',
  '2026년 1학기',
])
eq('기간: 학기 목록은 첫 기록 연도까지', semesterChoices('2025-05-01', '2026-12-02').map((c) => c.label), [
  '2026년 2학기',
  '2026년 1학기',
  '2025년 2학기',
  '2025년 1학기',
])
eq('기간: 1월에는 지난해 2학기부터 보여 준다', semesterChoices(null, '2026-01-15').map((c) => c.label), ['2025년 2학기', '2025년 1학기'])
eq('기간: 학기 목록에 아직 오지 않은 학기는 없다', semesterChoices('2026-11-20', '2026-12-02').some((c) => c.label === '2027년 1학기'), false)
eq('기간: 연도 목록은 올해부터 첫 기록 연도까지', yearChoices('2024-05-01', '2026-12-02'), [2026, 2025, 2024])
eq('기간: 기록이 없으면 올해만', yearChoices(null, '2026-12-02'), [2026])
eq('기간: 학기 선택 값', [semesterKey(2026, 2), parseSemesterKey('2026-1'), parseSemesterKey('abc')], ['2026-2', { year: 2026, semester: 1 }, null])

/* 아이폰 사진(.heic/.heif) 판별 — 올릴 때 JPEG 로 바꾸고, 볼 때도 바꿔 보여 준다 (2026-12-06) */
eq('HEIC: 파일 이름 .heic', isHeicName('IMG_0001.heic'), true)
eq('HEIC: 대문자 .HEIC', isHeicName('IMG_0001.HEIC'), true)
eq('HEIC: .heif', isHeicName('photo.heif'), true)
eq('HEIC: JPG 는 아니다', isHeicName('photo.jpg'), false)
eq('HEIC: 이름에 heic 만 있는 경우는 아니다', isHeicName('heic-photo.jpg'), false)
eq('HEIC: 물음표 뒤 서명 토큰은 무시', isHeicName('https://x.supabase.co/storage/v1/object/sign/homework-photos/a/b.heic?token=abc'), true)
eq('HEIC: 빈 값', isHeicName(null), false)
eq('HEIC: 파일 MIME image/heic', isHeicFile({ type: 'image/heic', name: 'x' }), true)
eq('HEIC: MIME 이 비어도 확장자로', isHeicFile({ type: '', name: 'IMG_0001.HEIC' }), true)
eq('HEIC: image/heif', isHeicFile({ type: 'image/heif', name: 'x' }), true)
eq('HEIC: 연속 사진(image/heic-sequence)', isHeicFile({ type: 'image/heic-sequence', name: 'x' }), true)
eq('HEIC: JPG 파일은 아니다', isHeicFile({ type: 'image/jpeg', name: 'photo.jpg' }), false)
eq('HEIC: 파일 없음', isHeicFile(null), false)

/* 창 목록 — 뒤로가기가 앱을 끄지 않고 창부터 닫는다 (2026-12-07) */
{
  const stack = createModalStack()
  const closed: string[] = []
  const offA = stack.push(() => closed.push('a'))
  const offB = stack.push(() => closed.push('b'))
  eq('창: 두 개 등록', stack.count(), 2)
  eq('창: 뒤로가기는 마지막 창부터', stack.closeTop(), true)
  eq('창: 닫힌 순서', closed, ['b'])
  eq('창: 하나 줄어듦', stack.count(), 1)
  eq('창: 다음은 먼저 뜬 창', stack.closeTop(), true)
  eq('창: 둘 다 닫힘', closed, ['b', 'a'])
  eq('창: 빈 목록이면 false', stack.closeTop(), false)
  offA()
  offB()
  eq('창: 이미 닫힌 창 해제는 영향 없음', stack.count(), 0)

  const stack2 = createModalStack()
  const seen: string[] = []
  const off1 = stack2.push(() => seen.push('one'))
  off1()
  eq('창: 스스로 닫힌 창은 목록에서 빠짐', stack2.count(), 0)
  eq('창: 스스로 닫힌 창은 뒤로가기로 다시 닫지 않음', stack2.closeTop(), false)
  eq('창: 다시 닫히지 않음', seen, [])

  const stack3 = createModalStack((error) => seen.push(`err:${String(error)}`))
  stack3.push(() => {
    throw new Error('boom')
  })
  eq('창: 닫다 오류가 나도 뒤로가기는 처리됨', stack3.closeTop(), true)
  eq('창: 오류는 알려 주고 계속', seen, ['err:Error: boom'])

  const stack4 = createModalStack()
  const nested: string[] = []
  stack4.push(() => nested.push('아래창'))
  stack4.push(() => {
    nested.push('위창')
    /* 위 창을 닫는 도중 다시 뒤로가기 — 남은 창이 이어서 닫힌다 */
    stack4.closeTop()
  })
  stack4.closeTop()
  eq('창: 겹겹이 닫기', nested, ['위창', '아래창'])
  eq('창: 다 닫힘', stack4.count(), 0)
}

/* 수학 과정 선택 — 학년·학기로 기본 과정, 선행/복습은 탭으로 (2026-12-07) */
eq('과정: 묶음 3개(초·중·고)', COURSE_GROUPS.map((group) => group.key), ['elementary', 'middle', 'high'])
eq('과정: 전체 목록 수', COURSES.length, 12 + 6 + 7)
eq('과정: 목록 첫 과정', COURSES[0], '초1-1')
eq('과정: 목록 끝 과정', COURSES[COURSES.length - 1], '기하')
eq('과정: 3~8월은 1학기', [3, 8].map(semesterOfMonth), [1, 1])
eq('과정: 9~2월은 2학기', [9, 10, 12, 1, 2].map(semesterOfMonth), [2, 2, 2, 2, 2])
eq('과정: 학년+학기 기본(중1 12월)', defaultCourseFor('중1', 12), '중1-2')
eq('과정: 학년+학기 기본(중1 3월)', defaultCourseFor('중1', 3), '중1-1')
eq('과정: 학년+학기 기본(초5 9월)', defaultCourseFor('초5', 9), '초5-2')
eq('과정: 학년+학기 기본(초1 4월)', defaultCourseFor('초1', 4), '초1-1')
eq('과정: 고1 1학기', defaultCourseFor('고1', 4), '공통수학1')
eq('과정: 고1 2학기', defaultCourseFor('고1', 12), '공통수학2')
eq('과정: 고2 2학기', defaultCourseFor('고2', 9), '미적분1')
eq('과정: 고3 1학기', defaultCourseFor('고3', 3), '미적분2')
eq('과정: 학년 모르면 기본 과정', defaultCourseFor('미지정', 12), DEFAULT_COURSE)
eq('과정: 빈 학년도 기본 과정', defaultCourseFor('', 3), DEFAULT_COURSE)
eq('과정: 올바른 과정', [isCourse('중1-2'), isCourse('공통수학1'), isCourse(' 확률과 통계 ')], [true, true, true])
eq('과정: 잘못된 과정', [isCourse('중4-1'), isCourse('수학상'), isCourse('')], [false, false, false])
eq('과정: 묶음 판별', [courseGroupOf('초3-1'), courseGroupOf('중3-2'), courseGroupOf('공통수학1'), courseGroupOf('수학상')], ['elementary', 'middle', 'high', null])
eq('과정: 묶음 이름', [courseGroupLabel('미적분1'), courseGroupLabel('')], ['고등', ''])
eq('과정: 학년 칸', [gradeOfCourse('중2-1'), gradeOfCourse('공통수학2')], ['중2', ''])
eq('과정: 저장된 과정이 올바르면 그대로', normalizeCourse('중3-1', '초6', 12), '중3-1')
eq('과정: 이상한 과정은 학년 기본으로', normalizeCourse('중4-1', '중2', 12), '중2-2')
eq('과정: 저장 전 다듬기', courseForSave(' 중1-2 '), '중1-2')
eq('과정: 저장 전 빈 값', [courseForSave(''), courseForSave(null)], [null, null])
eq('과정: 저장 전 41자', courseForSave('가'.repeat(41)), null)
eq('과정: 40자까지 저장', courseForSave('가'.repeat(40)), '가'.repeat(40))

eq('AI 범위: 중1 은 연립방정식 금지', courseScope('중1-2').avoid.includes('연립일차방정식'), true)
eq('AI 범위: 중1 은 일차방정식은 배움', courseScope('중1-2').knows.includes('일차방정식'), true)
eq('AI 범위: 중2 는 연립방정식 금지 아님', courseScope('중2-2').avoid.includes('연립일차방정식'), false)
eq('AI 범위: 중2 는 이차방정식 금지', courseScope('중2-1').avoid.includes('이차방정식'), true)
eq('AI 범위: 초3 은 문자 식 금지', courseScope('초3-2').avoid.includes('문자를 쓴 식'), true)
eq('AI 범위: 중3 은 미적분 금지', courseScope('중3-1').avoid.includes('미적분'), true)
eq('AI 범위: 공통수학1 은 삼각함수 금지', courseScope('공통수학1').avoid.includes('삼각함수'), true)
eq('AI 범위: 미적분1 은 미분 배움', courseScope('미적분1').knows.includes('미분'), true)
eq('AI 범위: 모르는 과정은 중1 범위', courseScope('수학상').avoid.includes('연립일차방정식'), true)

/* 2022 개정 교육과정 기준 (2026-12-08 전면 재작성) — 중2-2 피타고라스 사고 */
eq('AI 범위 2022: 중2-2 는 피타고라스를 배움', courseScope('중2-2').knows.includes('피타고라스 정리'), true)
eq('AI 범위 2022: 중2-2 는 피타고라스를 막지 않음', courseScope('중2-2').avoid.includes('피타고라스'), false)
eq('AI 범위 2022: 중2-2 는 도형의 닮음·확률·경우의 수를 배움', ['도형의 닮음', '경우의 수', '확률'].filter((word) => !courseScope('중2-2').knows.includes(word)), [])
eq('AI 범위 2022: 중2-1 은 피타고라스·닮음을 아직 안 배움', ['피타고라스', '도형의 닮음'].filter((word) => !courseScope('중2-1').avoid.includes(word)), [])
eq('AI 범위 2022: 중2-1 은 피타고라스를 배움 아님', courseScope('중2-1').knows.includes('피타고라스'), false)
eq('AI 범위 2022: 중1-2 는 도수분포를 배움', courseScope('중1-2').knows.includes('도수분포표'), true)
eq('AI 범위 2022: 중1-2 에는 대푯값 없음(중3-2)', courseScope('중1-2').knows.includes('대푯값'), false)
eq('AI 범위 2022: 중3-2 에 대푯값이 있음', courseScope('중3-2').knows.includes('대푯값과 산포도'), true)
eq('AI 범위 2022: 중3-2 는 대푯값과 산포도·상자그림·삼각비', ['대푯값과 산포도', '상자그림', '삼각비', '원의 성질'].filter((word) => !courseScope('중3-2').knows.includes(word)), [])
eq('AI 범위 2022: 중3-1 은 이차방정식·피타고라스를 배움(누적)', ['이차방정식', '피타고라스 정리'].filter((word) => !courseScope('중3-1').knows.includes(word)), [])
eq('AI 범위 2022: 초5-2 단원', ['수의 범위와 어림하기', '합동과 대칭', '평균과 가능성'].filter((word) => !courseScope('초5-2').knows.includes(word)), [])
eq('AI 범위 2022: 초6-2 단원(원장님 표)', ['원기둥·원뿔·구', '비례식과 비례배분', '원의 넓이'].filter((word) => !courseScope('초6-2').knows.includes(word)), [])
eq('AI 범위 2022: 초1-2 단원(원장님 표)', ['100까지의 수', '덧셈과 뺄셈', '모양과 시각', '규칙 찾기'].filter((word) => !courseScope('초1-2').knows.includes(word)), [])
eq('AI 범위 2022: 초1-2 는 시계 보기 대신 모양과 시각', [courseScope('초1-2').knows.includes('시계 보기'), courseScope('초1-2').knows.includes('모양과 시각')], [false, true])
eq('AI 범위 2022: 초1-1 은 곱셈·분수를 안 배움', ['곱셈', '분수'].filter((word) => !courseScope('초1-1').avoid.includes(word)), [])
eq('AI 범위 2022: 공통수학1 은 경우의 수·행렬', ['경우의 수', '행렬'].filter((word) => !courseScope('공통수학1').knows.includes(word)), [])
eq('AI 범위 2022: 확률과 통계는 이항정리·조건부확률', ['이항정리', '조건부확률'].filter((word) => !courseScope('확률과 통계').knows.includes(word)), [])
eq('AI 범위 2022: 미적분2 는 수열의 극한·여러 가지 미분법', ['수열의 극한', '여러 가지 미분법'].filter((word) => !courseScope('미적분2').knows.includes(word)), [])
eq('AI 범위 2022: 25개 과정 모두 범위가 있음', COURSES.filter((course) => !courseScope(course).knows || !courseScope(course).avoid), [])
eq('AI 범위 2022: 학기 누적(중2-2 는 중2-1 단원 포함)', courseScope('중2-2').knows.includes('연립일차방정식'), true)
eq('AI 범위 2022: 중1-2 는 중2-2 피타고라스로 막음', courseScope('중1-2').avoid.includes('피타고라스 정리(중2-2)'), true)
eq('AI 범위 2022: 중1-2 는 중3-2 원주각으로 막음', courseScope('중1-2').avoid.includes('원주각'), true)
eq('AI 범위 2022: 중2-2 는 중3-2 원의 성질로 막음', courseScope('중2-2').avoid.includes('원의 성질·원주각(중3-2)'), true)
eq('AI 범위 2022: 중2-2 는 중3-1 이차방정식으로 막음', courseScope('중2-2').avoid.includes('이차방정식(중3-1)'), true)
eq('AI 범위 2022: 중2-2 는 중3-1 제곱근·근호로 막음', courseScope('중2-2').avoid.includes('제곱근·무리수·근호(√)(중3-1)'), true)
eq(
  'AI 범위 2022: 중1-1~중2-2 모두 제곱근·근호로 막힘',
  ['중1-1', '중1-2', '중2-1', '중2-2'].filter((course) => !courseScope(course).avoid.includes('제곱근·무리수·근호(√)(중3-1)')),
  [],
)
eq('AI 범위 2022: 중3-1 은 제곱근·근호를 배워 막지 않음', ['근호(√)', '제곱근·무리수'].filter((word) => courseScope('중3-1').avoid.includes(word)), [])

/* 🤖 AI 풀이 — 프롬프트·오류 말·하루 시작 (2026-12-07) */
eq('AI: 모델 이름', AI_MODEL, 'claude-haiku-5-5')
eq('AI: 하루 한도', AI_DAILY_LIMIT, 30)
eq('AI: 답변 최대 길이', AI_ANSWER_MAX, 8000)
{
  const prompt = buildAiSystemPrompt('중1-2')
  eq('AI 프롬프트: 고른 과정이 들어감', prompt.includes('중1-2'), true)
  eq('AI 프롬프트: 배운 범위', prompt.includes('일차방정식'), true)
  eq('AI 프롬프트: 상위 개념 금지', prompt.includes('연립일차방정식'), true)
  eq('AI 프롬프트: 단계별로', prompt.includes('1단계'), true)
  eq('AI 프롬프트: 안 보이면 다시 찍기', prompt.includes('다시 찍어'), true)
  eq('AI 프롬프트: 확인 필요 표시', prompt.includes('확인'), true)
  eq('AI 프롬프트: 2022 개정 교육과정 기준', prompt.includes('2022 개정 교육과정'), true)
  eq('AI 프롬프트: 같은 학기 단원은 배운 것', prompt.includes('같은 학기 단원은 이미 배운 것으로 본다'), true)
  eq('AI 프롬프트: 배운 개념을 막지 않기', prompt.includes('안 배웠다고 막지 마'), true)
  eq('AI 프롬프트: 중2-2 에 피타고라스가 들어감', buildAiSystemPrompt('중2-2').includes('피타고라스 정리'), true)
  eq('AI 프롬프트: 막을 때 어느 과정·단원인지 짚기', prompt.includes('어느 과정의 어느 단원'), true)
  eq('AI 프롬프트: 막을 때 단원 예시', prompt.includes('원의 성질(원주각)'), true)
  /* 2026-12-09 원장님 지시 — 중2-2 이하에서는 이차방정식·근호(√)를 쓰지 않는다 */
  const noQuad = buildAiSystemPrompt('중2-2')
  eq('AI 프롬프트: 중2-2 에 이차방정식·근호 절', noQuad.includes('[과정 — 이차방정식·근호]'), true)
  eq(
    'AI 프롬프트: 중2-2 는 x² 이차방정식을 세우거나 풀지 않기',
    noQuad.includes('x²이 들어간 이차방정식(x² − 8x + 12 = 0 같은 식)을 세우거나 풀지 않는다'),
    true,
  )
  eq('AI 프롬프트: 중2-2 는 인수분해·근의 공식도 금지', noQuad.includes('인수분해·근의 공식도 쓰지 않는다'), true)
  eq('AI 프롬프트: 중2-2 는 제곱근 기호(√) 금지', noQuad.includes('제곱근 기호(√)도 쓰지 않는다'), true)
  eq('AI 프롬프트: y² = 18 을 3√2 로 바꾸지 않기', noQuad.includes('y = 3√2로 바꾸지 않고 y² = 18 그대로'), true)
  eq('AI 프롬프트: 닮음비에서 y² 그대로 일차방정식', noQuad.includes('9x = y²(3 − x) = 18(3 − x) → 27x = 54 → x = 2'), true)
  eq('AI 프롬프트: 답 내기 전 √·이차방정식 확인', noQuad.includes('풀이에 √나 이차방정식(x² + … = 0)이 들어갔는지 확인해서'), true)
  eq('AI 프롬프트: 초1-2 에도 이차방정식·근호 절', buildAiSystemPrompt('초1-2').includes('[과정 — 이차방정식·근호]'), true)
  eq('AI 프롬프트: 중1-2 에도 이차방정식·근호 절', buildAiSystemPrompt('중1-2').includes('[과정 — 이차방정식·근호]'), true)
  eq('AI 프롬프트: 중3-1 에는 이차방정식·근호 절 없음', buildAiSystemPrompt('중3-1').includes('[과정 — 이차방정식·근호]'), false)
  eq('AI 프롬프트: 공통수학1 에는 이차방정식·근호 절 없음', buildAiSystemPrompt('공통수학1').includes('[과정 — 이차방정식·근호]'), false)
  eq('AI 이하 판정: 중2-2 는 이하', isBelowQuadratic('중2-2'), true)
  eq('AI 이하 판정: 중3-1 은 아님', isBelowQuadratic('중3-1'), false)
  eq('AI 이하 판정: 모르는 과정은 중1-1 처럼 이하', isBelowQuadratic('모르는 과정'), true)
  eq('AI 프롬프트: 범위 안 대안 먼저', prompt.includes('범위 안 방법을 찾아라'), true)
  eq('AI 프롬프트: 이모지 금지', prompt.includes('이모지는 쓰지 않는다'), true)
  /* 2026-12-07 원장님 지시 — 선오공이는 반말로, 짧게 */
  eq('AI 프롬프트: 친근한 반말', prompt.includes('반말'), true)
  eq('AI 프롬프트: 존댓말 금지', prompt.includes('존댓말은 절대 쓰지 않는다'), true)
  eq('AI 프롬프트: 반말 예시', prompt.includes('~하면 돼'), true)
  eq('AI 프롬프트: 딱딱한 문어체 금지', prompt.includes('문어체도 쓰지 않는다'), true)
  eq('AI 프롬프트: 짧게(500자 안쪽)', prompt.includes('500자 안쪽'), true)
  eq('AI 프롬프트: 단계는 2~3개만', prompt.includes('2~3단계만'), true)
  eq('AI 프롬프트: 긴 지침(1,500자) 뺌', prompt.includes('1,500자'), false)
  /* 2026-12-08 원장님 지시 — 도형은 보조선을 그어 정석대로 (연장선·대각선·수선·평행선) */
  eq('AI 프롬프트: 보조선 허용', prompt.includes('보조선을 그어 풀어도 된다'), true)
  eq('AI 프롬프트: 보조선 종류', ['연장선', '대각선', '수선', '평행선'].filter((word) => !prompt.includes(word)), [])
  eq('AI 프롬프트: 보조선은 먼저 한 줄로 밝히기', prompt.includes('먼저 한 줄로 밝힌 뒤'), true)
  eq('AI 프롬프트: 보조선 예시', prompt.includes('AQ를 연장해 BC와 만나는 점 S를 잡을게'), true)
  eq('AI 프롬프트: 보조선도 배운 개념만', prompt.includes('보조선을 그려도 고른 과정까지 배운 개념만 쓴다'), true)
  eq('AI 프롬프트: 좌표로 우회 금지', prompt.includes('좌표를 새로 잡아 푸는 방법은 쓰지 마'), true)
  eq('AI 프롬프트: 보조선은 닮은·이등변삼각형 쪽', prompt.includes('닮은 삼각형이나 이등변삼각형을 만드는 보조선을 먼저'), true)
  /* 2026-12-09 원장님 지시 — 팩토리얼(!) 금지, 거듭제곱은 ^ 대신 위첨자 */
  eq('AI 프롬프트: 팩토리얼 금지', prompt.includes('팩토리얼 기호(!)는 쓰지 않는다'), true)
  eq('AI 프롬프트: 확률과 통계 아니면 팩토리얼 절대 금지', prompt.includes('「확률과 통계」 과정이 아니면 절대 쓰지 마'), true)
  eq('AI 프롬프트: 팩토리얼은 곱셈으로 풀어 쓰기', prompt.includes('5! 대신 5×4×3×2×1'), true)
  /* 2026-12-09 원장님 정석 풀이 사진 — 같은 것이 있는 순열도 곱셈으로 풀어 쓴다 */
  eq('AI 프롬프트: 같은 것이 있는 순열 예시', prompt.includes('6!/(2!·2!·2!) 대신 (6×5)/(2×1) × (4×3)/(2×1) = 90'), true)
  eq('AI 프롬프트: 3개·3개 예시', prompt.includes('6!/(3!·3!) 대신 (6×5×4)/(3×2×1) = 20'), true)
  eq('AI 프롬프트: 1개·1개·4개 예시', prompt.includes('6!/(1!·1!·4!) 대신 6×5 = 30'), true)
  eq('AI 프롬프트: 거듭제곱에 ^ 금지', prompt.includes('거듭제곱에 ^ 기호(3^2, x^2, (1/3)^6)를 쓰지 않는다'), true)
  eq('AI 프롬프트: 위첨자로 쓰기', prompt.includes('3⁶, (1/3)⁶, x², a³처럼 위첨자'), true)
  eq('AI 프롬프트: 확률의 (1/3)⁶ 예시', prompt.includes('(1/3)^6)를 쓰지 않는다') && prompt.includes('확률의 분모도 3⁶처럼 쓴다'), true)
  eq('AI 프롬프트: 위첨자 글자 안내', prompt.includes('⁰¹²³⁴⁵⁶⁷⁸⁹'), true)
  eq('AI 프롬프트: 초·중등은 ^ 절대 금지', prompt.includes('초등·중등 과정에서는 ^ 기호를 절대 쓰지 않는다'), true)
  eq('AI 프롬프트: 초·중등은 곱셈으로 풀어 쓰기', prompt.includes('3×3, 10×10×10처럼 곱셈으로'), true)
  eq('AI 프롬프트: 확률과 통계에서도 ^ 대신 위첨자', prompt.includes('^ 는 여기서도 쓰지 말고 위첨자로 써'), true)
  /* 2026-12-09 원장님 지시 — 「소수」는 문맥을 보고 prime number / decimal 로 스스로 판단해 바로 풀기 */
  eq('AI 프롬프트: 소수 절이 있다', prompt.includes('[용어 — 소수]'), true)
  eq('AI 프롬프트: 소수 뜻은 스스로 판단', prompt.includes('문제에 「소수」가 나오면 그 뜻을 스스로 판단해서 풀어라'), true)
  eq('AI 프롬프트: 소수 뜻 확인으로 미루지 않기', prompt.includes('「소수의 뜻 확인이 필요해」처럼 풀이를 미루거나 답을 비우지 말고'), true)
  eq('AI 프롬프트: 경우의 수·확률은 prime number', prompt.includes('「소수」는 prime number(1보다 크고 약수가 1과 자기 자신뿐인 수: 2, 3, 5, 7, 11, …)로 판단하고 바로 풀어라'), true)
  eq('AI 프롬프트: 소수점 문맥은 decimal', prompt.includes('「소수 첫째 자리」처럼 소수점 아래 수를 다루는 문맥이면 0.xy 같은 소수(decimal — 예: 0.5, 2.7)로 판단해'), true)
  eq('AI 프롬프트: 문맥이 갈리지 않을 때 기준', prompt.includes('없으면 prime number로 정해 풀어라'), true)
  eq('AI 프롬프트: 소수를 무조건 prime으로 단정하지 않는다', prompt.includes('무조건 prime'), false)
  /* 2026-12-09 원장님 지시 — 답변 맨 첫 줄에 질문방 키워드 제목 */
  eq('AI 프롬프트: 제목 절이 있다', prompt.includes('[제목 — 맨 첫 줄]'), true)
  eq('AI 프롬프트: 제목 형식 안내', prompt.includes('「제목: 핵심 키워드」 형식으로 한 줄'), true)
  eq('AI 프롬프트: 제목 예시', prompt.includes('제목: 닮음비 / 제목: 피타고라스 정리 / 제목: 확률의 곱셈 / 제목: 작도 순서'), true)
  eq('AI 프롬프트: 제목은 20자 이내', prompt.includes('20자 이내로 문제의 핵심 개념만'), true)
  eq('AI 프롬프트: 제목에 문장부호 금지', prompt.includes('제목에 따옴표·마침표·물음표 같은 문장부호는 쓰지 않는다'), true)
  eq('AI 프롬프트: 제목 뒤 빈 줄 하나', prompt.includes('빈 줄 하나를 둔 다음 풀이를 시작한다'), true)
  eq('AI 프롬프트: 막는 문제도 제목을 쓴다', prompt.includes('「선생님께 물어보자」로 끝내는 문제도 제목은 맨 첫 줄에 쓴다'), true)
  eq('AI 안내 문구', AI_DISCLAIMER, 'AI 답변은 틀릴 수 있으니 참고용으로만 쓰세요.')
}
eq('AI 글: 과정과 메모', buildAiUserText('중1-2', '  3번에서   막혔어요 '), '과정: 중1-2\n학생 메모: 3번에서 막혔어요\n위 문제 사진을 보고 풀어 줘.')
eq('AI 글: 메모 없음', buildAiUserText('초3-1', null), '과정: 초3-1\n위 문제 사진을 보고 풀어 줘.')
eq('AI 하루 시작: 낮', kstTodayStartIso(Date.UTC(2026, 11, 7, 10, 34)), '2026-12-06T15:00:00.000Z')
eq('AI 하루 시작: 한국 자정 직후', kstTodayStartIso(Date.UTC(2026, 11, 7, 16, 0)), '2026-12-07T15:00:00.000Z')
eq('AI 하루 시작: 한국 자정 전', kstTodayStartIso(Date.UTC(2026, 11, 7, 14, 59)), '2026-12-06T15:00:00.000Z')
eq('AI 오류: 서버 말 우선', aiErrorMessage('busy', '잠시만요'), '잠시만요')
eq('AI 오류: 만들고 있어요', aiErrorMessage('busy').includes('만들고 있어요'), true)
eq('AI 오류: 하루 한도(상태만)', aiErrorMessage(undefined, undefined, 429).includes('충분히'), true)
eq('AI 오류: 사진', aiErrorMessage('photo_type').includes('다시 찍어'), true)
eq('AI 오류: 준비 중', aiErrorMessage('not_configured').includes('준비 중'), true)
eq('AI 오류: 선생님 답변 뒤 요청은 막는다', aiErrorMessage('answered_by_teacher'), '선생님이 이미 답변을 달았어요. AI 풀이는 필요 없어요.')
eq('AI 오류: 상태 409 만 와도 busy 로 읽지 않는다', aiErrorMessage('answered_by_teacher', null, 409), '선생님이 이미 답변을 달았어요. AI 풀이는 필요 없어요.')
eq('AI 오류: 모르는 오류', aiErrorMessage('who_knows').includes('다시 시도'), true)
eq('AI 풀이 다듬기', trimAiAnswer('  가\r\n나  '), '가\n나')
eq('AI 풀이: 별표 굵게 지움', trimAiAnswer('**답: x = 4**'), '답: x = 4')
eq('AI 풀이: 별표·제목 기호 지움', stripAiMarkdown('## 1번\n**구하는 것:** x\n__밑줄__'), '1번\n구하는 것: x\n밑줄')
eq('AI 풀이 최대 길이', trimAiAnswer('가'.repeat(10), 4), '가'.repeat(4))
eq('AI 풀이 빈 값', trimAiAnswer(null), '')
/* 2026-12-09 원장님 지시 — AI 가 실수로 쓴 ^ 를 위첨자로 바꾼다 */
eq('AI 풀이: x^2 → x²', trimAiAnswer('x^2'), 'x²')
eq('AI 풀이: 3^4 → 3⁴', trimAiAnswer('3^4'), '3⁴')
eq('AI 풀이: (x+1)^2 → (x+1)²', trimAiAnswer('(x+1)^2'), '(x+1)²')
eq('AI 풀이: 2^10 → 2¹⁰', trimAiAnswer('2^10'), '2¹⁰')
eq('AI 풀이: 대괄호 뒤 ^', trimAiAnswer('[3]^2'), '[3]²')
eq('AI 풀이: 한글 뒤 ^', trimAiAnswer('넓이^2'), '넓이²')
eq('AI 풀이: 문장 속 ^ 도 바꿈', trimAiAnswer('가로가 x^2이면 3^2을 더해.'), '가로가 x²이면 3²을 더해.')
eq('AI 풀이: 음수 지수', trimAiAnswer('10^-3'), '10⁻³')
eq('AI 풀이: 식 앞의 ^ 는 그대로', trimAiAnswer('^ 2부터 시작'), '^ 2부터 시작')
eq('AI 풀이: ^ 뒤에 숫자가 없으면 그대로', trimAiAnswer('화살표 ^ 표시'), '화살표 ^ 표시')
eq('AI 풀이: ^ 를 여럿 바꿈', trimAiAnswer('x^2 + y^3 = z^10'), 'x² + y³ = z¹⁰')
eq('AI 풀이: 위첨자 함수', superscriptExponents('a^2b^3'), 'a²b³')
eq('AI 풀이: 위첨자 숫자', toSuperscript('2049'), '²⁰⁴⁹')

/* 🤖 AI 답변의 「제목: …」 떼어 내기 (2026-12-09 원장님: "ai가 답변달때 제목도 간단하게") */
eq('AI 제목: 첫 줄에서 떼고 본문만', splitAiTitleLine('제목: 닮음비\n\n1단계: AC와 DF가 평행해.'), { title: '닮음비', body: '1단계: AC와 DF가 평행해.' })
eq('AI 제목: 줄이 없으면 그대로', splitAiTitleLine('1단계: 닮음비로 풀면 돼.\n답: 4'), { title: '', body: '1단계: 닮음비로 풀면 돼.\n답: 4' })
eq('AI 제목: 제목만 있으면 본문은 빈 글', splitAiTitleLine('제목: 닮음비'), { title: '닮음비', body: '' })
eq('AI 제목: 빈 제목은 제목 없이(줄만 지움)', splitAiTitleLine('제목:\n\n1단계: 풀이'), { title: '', body: '1단계: 풀이' })
eq('AI 제목: 빈 제목(공백만)', splitAiTitleLine('제목:    \n1단계: 풀이'), { title: '', body: '1단계: 풀이' })
eq('AI 제목: 40자로 자름', splitAiTitleLine(`제목: ${'가'.repeat(50)}\n\n본문`).title.length, 40)
eq('AI 제목: 자르는 규칙은 질문방 제목과 같다', splitAiTitleLine(`제목: ${'가'.repeat(50)}\n\n본문`).title, normalizeRoomTitle('가'.repeat(50)))
eq('AI 제목: 전각 콜론(：)', splitAiTitleLine('제목：피타고라스 정리\n\n본문').title, '피타고라스 정리')
eq('AI 제목: 콜론 앞 공백', splitAiTitleLine('제목 : 확률의 곱셈\n\n본문').title, '확률의 곱셈')
eq('AI 제목: 별표 굵게로 감싸도', splitAiTitleLine('**제목: 작도 순서**\n\n본문').title, '작도 순서')
eq('AI 제목: 따옴표는 뗀다', splitAiTitleLine('제목: "닮음비"\n\n본문').title, '닮음비')
eq('AI 제목: 끝 마침표는 뗀다', splitAiTitleLine('제목: 닮음비.\n\n본문').title, '닮음비')
eq('AI 제목: 빈 줄을 건너뛰고 첫 줄로', splitAiTitleLine('\n\n제목: 닮음비\n\n본문'), { title: '닮음비', body: '본문' })
eq('AI 제목: 윈도 줄바꿈(CRLF)', splitAiTitleLine('제목: 닮음비\r\n\r\n본문'), { title: '닮음비', body: '본문' })
eq('AI 제목: 첫 줄이 아니면 떼지 않는다', splitAiTitleLine('1단계: 제목: 닮음비처럼 쓰면 안 돼'), { title: '', body: '1단계: 제목: 닮음비처럼 쓰면 안 돼' })
eq('AI 제목: 본문 여러 줄은 그대로', splitAiTitleLine('제목: 경우의 수\n\n1단계: 6×5\n2단계: 30\n답: 30').body, '1단계: 6×5\n2단계: 30\n답: 30')
eq('AI 제목: 본문이 없으면 빈 값', splitAiTitleLine(null), { title: '', body: '' })

/* 서버 함수(api/ask-ai.ts)는 다른 모듈을 import 하지 못해 과정 목록을 따로 갖고 있다 —
 * 앱 쪽 과정 목록과 어긋나면 AI 가 다른 과정으로 풀게 되므로 여기서 대조한다. */
{
  const serverSource = readFileSync('api/ask-ai.ts', 'utf8')
  eq(
    'AI: 서버와 앱의 과정 목록이 같다',
    COURSES.filter((course) => !serverSource.includes(`'${course}'`)),
    [],
  )
  /* 범위 표가 글자까지 같아야 한다 — 서버는 import 를 못 해 표를 따로 갖는다 */
  eq(
    'AI: 서버와 앱의 과정 범위가 같다',
    COURSES.filter((course) => {
      const scope = courseScope(course)
      return !serverSource.includes(`knows: '${scope.knows}'`) || !serverSource.includes(`avoid: '${scope.avoid}'`)
    }),
    [],
  )
  eq('AI: 서버 프롬프트도 2022 개정 기준', serverSource.includes('2022 개정 교육과정 기준'), true)
  eq('AI: 서버 프롬프트도 배운 개념을 막지 않음', serverSource.includes('안 배웠다고 막지 마'), true)
  eq('AI: 서버가 모델 이름을 쓴다', serverSource.includes(`'${AI_MODEL}'`), true)
  eq('AI: 서버에 중1 상위 개념 금지가 있다', serverSource.includes('연립일차방정식'), true)
  eq('AI: 서버에 하루 한도가 있다', serverSource.includes(`DAILY_LIMIT = ${AI_DAILY_LIMIT}`), true)
  eq('AI: 서버 풀이 길이 제한이 앱과 같다', serverSource.includes(`ANSWER_MAX = ${AI_ANSWER_MAX}`), true)
  eq('AI: 서버가 사진 다시 찍기 안내', serverSource.includes('다시 찍어'), true)
  eq('AI: 서버 풀이 한도가 넉넉하다(8,192)', serverSource.includes('const MAX_TOKENS = 8192'), true)
  eq('AI: 서버가 끊김(stop_reason)을 본다', serverSource.includes('stop_reason') && serverSource.includes("'max_tokens'"), true)
  eq('AI: 서버가 끊기면 이어 쓴다', serverSource.includes('MAX_CONTINUATIONS') && serverSource.includes("role: 'assistant'"), true)
  eq('AI: 서버는 끊긴 풀이를 저장하지 않는다', serverSource.includes('ai_truncated'), true)
  eq('AI: 끊긴 풀이 안내 말', serverSource.includes('끝까지 쓰지 못했어요'), true)
  eq('AI: 서버가 이모지 금지', serverSource.includes('이모지는 쓰지 않는다'), true)
  eq('AI: 서버도 친근한 반말', serverSource.includes('반말') && serverSource.includes('존댓말은 절대 쓰지 않는다'), true)
  eq('AI: 서버도 딱딱한 문어체 금지', serverSource.includes('문어체도 쓰지 않는다'), true)
  eq('AI: 서버도 짧게(500자)', serverSource.includes('500자 안쪽'), true)
  eq('AI: 서버가 500자 넘으면 줄여 다시 쓴다', serverSource.includes('ANSWER_SOFT_MAX = 500') && serverSource.includes('자 안쪽으로 줄여서 다시 써'), true)
  eq('AI: 서버도 2~3단계', serverSource.includes('2~3단계만'), true)
  eq('AI 프롬프트: 끝까지 쓰고 끊지 않기', buildAiSystemPrompt('중1-2').includes('문장을 중간에 끊지 않는다'), true)
  eq('AI: 서버도 보조선 지침', serverSource.includes('보조선을 그어 풀어도 된다') && serverSource.includes('먼저 한 줄로 밝힌 뒤'), true)
  /* 2026-12-09 원장님 지시 — 서버도 팩토리얼·^ 금지 + ^ 를 위첨자로 바꿔 저장 */
  eq('AI: 서버도 팩토리얼 금지', serverSource.includes('팩토리얼 기호(!)는 쓰지 않는다'), true)
  eq('AI: 서버도 같은 것이 있는 순열 예시', serverSource.includes('(6×5)/(2×1) × (4×3)/(2×1) = 90'), true)
  eq('AI: 서버도 거듭제곱 ^ 금지', serverSource.includes('거듭제곱에 ^ 기호(3^2, x^2, (1/3)^6)를 쓰지 않는다'), true)
  eq('AI: 서버도 초·중등 ^ 절대 금지', serverSource.includes('초등·중등 과정에서는 ^ 기호를 절대 쓰지 않는다'), true)
  /* 2026-12-09 원장님 지시 — 서버 프롬프트에도 같은 「소수」 판단 지침 */
  eq('AI: 서버도 소수 절이 있다', serverSource.includes('[용어 — 소수]'), true)
  eq('AI: 서버도 소수 뜻을 스스로 판단', serverSource.includes('문제에 「소수」가 나오면 그 뜻을 스스로 판단해서 풀어라'), true)
  eq('AI: 서버도 소수 뜻 확인으로 미루지 않기', serverSource.includes('「소수의 뜻 확인이 필요해」처럼 풀이를 미루거나 답을 비우지 말고'), true)
  eq('AI: 서버도 경우의 수·확률은 prime number', serverSource.includes('「소수」는 prime number(1보다 크고 약수가 1과 자기 자신뿐인 수: 2, 3, 5, 7, 11, …)로 판단하고 바로 풀어라'), true)
  eq('AI: 서버도 소수점 문맥은 decimal', serverSource.includes('0.xy 같은 소수(decimal — 예: 0.5, 2.7)로 판단해'), true)
  /* 2026-12-09 원장님 지시 — 서버도 첫 줄 제목을 떼어 질문방 제목으로 저장 */
  eq('AI: 서버도 제목 절이 있다', serverSource.includes('[제목 — 맨 첫 줄]'), true)
  eq('AI: 서버가 제목 줄을 떼어 낸다', serverSource.includes('function splitAiTitleLine('), true)
  eq('AI: 서버 제목 40자 규칙', serverSource.includes('const ROOM_TITLE_MAX = 40'), true)
  eq('AI: 서버가 제목을 room_title 로 저장', serverSource.includes('room_title: roomTitle'), true)
  eq('AI: 서버는 이미 있는 제목을 덮어쓰지 않는다', serverSource.includes('claim.room_title') && serverSource.includes('split.title && !existingTitle'), true)
  eq('AI: 서버는 room_published 를 건드리지 않는다', /room_published\s*:/.test(serverSource), false)
  eq('AI: 서버 응답에 roomTitle 이 있다', serverSource.includes('...(roomTitle ? { roomTitle } : {})'), true)
  /* 2026-12-09 원장님 지시 — 선생님 답변을 먼저 받은 질문은 AI 풀이를 막는다 */
  eq('AI: 서버가 answered_at 을 읽는다', serverSource.includes('answered_at') && serverSource.includes("'id,student_id,memo,image_path,curriculum,ai_answer,ai_answered_at,ai_started_at,answered_at,room_title'"), true)
  eq('AI: 서버가 답변 완료 질문을 409 answered_by_teacher 로 막는다', serverSource.includes("fail(res, 409, 'answered_by_teacher', MESSAGES.answered_by_teacher)"), true)
  /* 2026-12-09 원장님 지시 — 서버도 중2-2 이하에서는 이차방정식·근호(√)를 쓰지 않게 */
  eq('AI: 서버도 이차방정식·근호 절이 있다', serverSource.includes('[과정 — 이차방정식·근호]'), true)
  eq('AI: 서버도 중2-2 이하 판정 함수', serverSource.includes('function isBelowQuadratic('), true)
  eq('AI: 서버도 x² 이차방정식 금지', serverSource.includes('x²이 들어간 이차방정식(x² − 8x + 12 = 0 같은 식)을 세우거나 풀지 않는다'), true)
  eq('AI: 서버도 제곱근 기호(√) 금지', serverSource.includes('제곱근 기호(√)도 쓰지 않는다'), true)
  eq('AI: 서버도 y² 그대로 일차방정식 예시', serverSource.includes('9x = y²(3 − x) = 18(3 − x) → 27x = 54 → x = 2'), true)
  eq('AI: 서버도 답 내기 전 √ 확인', serverSource.includes('풀이에 √나 이차방정식(x² + … = 0)이 들어갔는지 확인해서'), true)
  eq('AI: 차단 안내 문구', serverSource.includes("answered_by_teacher: '선생님이 이미 답변을 달았어요. AI 풀이는 필요 없어요.'"), true)
  eq('AI: 잠금에 answered_at=is.null 이 들어간다', serverSource.includes('`&answered_at=is.null`'), true)
  eq('AI: 저장도 answered_at·ai_answer 조건부 + 행 수 확인', serverSource.includes("`&answered_at=is.null` +") && serverSource.includes("`&ai_answer=is.null`") && serverSource.includes("prefer: 'return=representation'") && serverSource.includes('if (!stored)'), true)
  eq('AI: 저장 0행이면 잠금을 푼다', /if \(!stored\) \{\s*\n\s*await releaseClaim\(questionId\)/.test(serverSource), true)
  eq('AI: 캐시 응답은 답변 완료보다 먼저(기존 풀이 보존)', serverSource.indexOf('question.ai_answer && question.ai_answer.trim()') < serverSource.indexOf('if (question.answered_at)'), true)
  eq('AI: 제목 줄을 줄일 때도 남긴다', serverSource.includes('맨 첫 줄의 "제목:" 줄은 지우지 말고'), true)
  eq('AI: 서버 풀이도 ^ 를 위첨자로 바꾼다', serverSource.includes('function superscriptExponents(') && serverSource.includes("'⁰', '¹', '²', '³', '⁴', '⁵', '⁶', '⁷', '⁸', '⁹'"), true)
  eq('AI: 서버 다듬기가 위첨자 변환을 거친다', /superscriptExponents\(\s*\n?\s*\(answer/.test(serverSource), true)
  /* 두 프롬프트는 글자까지 같아야 한다 — 서버는 앱 모듈을 import 하지 못해 따로 적는다 */
  {
    const grab = (source: string) => {
      const start = source.indexOf('    `너는 훈수학학원')
      const end = source.indexOf("].join('\\n')", start)
      return source.slice(start, end)
    }
    eq('AI: 앱과 서버의 풀이 지침이 글자까지 같다', grab(serverSource) === grab(readFileSync('src/lib/aiAnswer.ts', 'utf8')) && grab(serverSource).length > 1000, true)
  }
}

/* ✅ 관리자 「AI 답변으로 완료」 — 답변 대기 + AI 풀이가 있을 때만 (2026-12-07) */
{
  const base = {
    id: 'q1',
    student_id: 's1',
    memo: null,
    image_path: 'p.jpg',
    answer: null,
    answer_media_path: null,
    answered_at: null,
    answered_by: null,
    student_read_at: null,
    created_at: '2026-12-07T11:15:00.000Z',
    updated_at: '2026-12-07T11:15:00.000Z',
  } as unknown as StudyQuestion
  eq('AI 완료: 답변 대기 + AI 풀이 있음', canCompleteWithAi({ ...base, ai_answer: '1단계: …' }), true)
  eq('AI 완료: AI 풀이 없음', canCompleteWithAi({ ...base, ai_answer: null }), false)
  eq('AI 완료: AI 풀이 공백', canCompleteWithAi({ ...base, ai_answer: '   ' }), false)
  eq('AI 완료: 이미 답변함', canCompleteWithAi({ ...base, ai_answer: '1단계', answered_at: '2026-12-07T12:00:00.000Z' }), false)
  eq('AI 완료: 선생님 답변 글만 있음', canCompleteWithAi({ ...base, ai_answer: '1단계', answer: '직접 쓴 답' }), false)
  eq('답변 길이 한도는 AI 풀이(8,000자)와 같다', QUESTION_ANSWER_MAX, AI_ANSWER_MAX)
  eq('답변 길이 한도 8,000', QUESTION_ANSWER_MAX, 8000)
}

/* 📢 공지 — 글자 수·저장·팝업·푸시 (2026-12-09) */
{
  eq('공지: 제목 다듬기', normalizeNoticeTitle('  12월 20일\n 휴무  '), '12월 20일 휴무')
  eq('공지: 본문은 줄바꿈을 살린다', normalizeNoticeBody(' 첫줄\r\n둘째\r셋째 '), '첫줄\n둘째\n셋째')
  eq('공지: 글자 수 한도(제목 80 · 본문 2,000 · 목록 20)', [NOTICE_TITLE_MAX, NOTICE_BODY_MAX, NOTICE_LIST_LIMIT], [80, 2000, 20])
  eq('공지: 제목이 비면 막는다', noticeFormError('   ', '내용'), '공지 제목을 적어 주세요.')
  eq('공지: 제목 81자', noticeFormError('가'.repeat(81), '내용'), '공지 제목은 80자까지 쓸 수 있어요.')
  eq('공지: 본문이 비면 막는다', noticeFormError('제목', '\n  '), '공지 내용을 적어 주세요.')
  eq('공지: 본문 2,001자', noticeFormError('제목', '가'.repeat(2001)), '공지 내용은 2000자까지 쓸 수 있어요.')
  eq('공지: 80자·2,000자면 보낼 수 있다', [noticeFormError('가'.repeat(80), '나'.repeat(2000)), canSendNotice('제목', '내용')], [null, true])

  eq('공지: 기기별 열쇠', noticeSeenKey('s1'), `${NOTICE_SEEN_PREFIX}s1`)
  eq('공지: 저장된 본 공지 읽기', parseSeenIds('["a","b",""]'), ['a', 'b'])
  eq('공지: 깨진 저장값', [parseSeenIds('nope'), parseSeenIds(null), parseSeenIds('{"a":1}')], [[], [], []])
  eq('공지: 본 공지 더하기(중복 제거)', mergeSeenIds(['a', 'b'], ['b', 'c']), ['a', 'b', 'c'])
  eq('공지: 본 공지는 100개까지만 남긴다', mergeSeenIds([], Array.from({ length: 120 }, (_, index) => `n${index}`)).length, 100)

  const noticeOf = (id: string, createdAt: string, active = true): Notice => ({
    id,
    title: id,
    body: 'b',
    active,
    created_at: createdAt,
  })
  const list = [
    noticeOf('a', '2026-12-09T10:00:00Z'),
    noticeOf('b', '2026-12-09T11:00:00Z'),
    noticeOf('c', '2026-12-09T12:00:00Z', false),
  ]
  eq('공지: 최신순으로 정리', sortNotices(list).map((notice) => notice.id), ['c', 'b', 'a'])
  eq('공지: 안 본 공지 — 숨긴 것 제외·최신순', unseenNotices(list, ['b']).map((notice) => notice.id), ['a'])
  eq('공지: 팝업은 가장 최근 안 본 공지', [newestUnseen(list, [])?.id, newestUnseen(list, ['a', 'b', 'c'])], ['b', null])
  eq('공지: 안 본 공지 수', [countUnseenNotices(list, []), countUnseenNotices(list, ['a', 'b'])], [2, 0])
  eq('공지: 더 있음 안내', [noticeMoreText(1), noticeMoreText(2), noticeMoreText(3)], ['', '안 본 공지가 하나 더 있어요', '안 본 공지가 2개 더 있어요'])
  eq('공지: 배지 글자', [noticeUnreadText(3), noticeUnreadText(0), noticeUnreadText(120)], ['3', '0', '99+'])
  eq('공지: 날짜(한국 시간)', [noticeDateText('2026-12-09T11:04:00Z'), noticeDayText('2026-12-09T11:04:00Z')], ['12월 9일 (수) 20:04', '12월 9일'])

  eq('공지: 푸시 제목·누를 화면', [NOTICE_PUSH_TITLE, NOTICE_PUSH_URL], ['선오공 공지', '/'])
  eq('공지: 푸시 태그', noticePushTag(' abc '), `${NOTICE_PUSH_TAG_PREFIX}abc`)
  eq('공지: 푸시 본문은 공지 제목', noticePushBody('  12월 20일 휴무  '), '12월 20일 휴무')
  eq('공지: 긴 제목은 푸시 본문에서 줄인다', noticePushBody('가'.repeat(100)).length, 80)
  eq(
    '공지: 발송 요약 — 알림 켠 기기 없음',
    noticePushSummary({ sent: 0, devices: 0 }),
    '공지를 올렸어요. 알림을 켠 학생 기기는 아직 없어서, 앱에 들어오면 팝업·공지함에서 바로 보여요.',
  )
  eq(
    '공지: 발송 요약 — 보냄·만료 정리',
    noticePushSummary({ sent: 2, devices: 2, removed: 1 }),
    '공지를 올리고 알림을 2대에 보냈어요. (만료된 기기 1대는 정리했어요)',
  )
  eq('공지: 발송 요약 — 보내지 못함', noticePushSummary({ sent: 0, devices: 1 }), '공지를 올렸어요. 이번에는 알림을 보내지 못했지만, 앱에 들어오면 팝업·공지함에서 보여요.')

  const pushSource = readFileSync('src/lib/push.ts', 'utf8')
  eq('알림: 구독 저장에 audience 를 함께', pushSource.includes('{ ...row, audience, updated_at'), true)
  eq('알림: 기기 수를 종류별로 센다', pushSource.includes("eq('audience', audience)"), true)
  const notifyQuestion = readFileSync('api/notify-question.ts', 'utf8')
  eq('새 질문 알림은 관리자 기기만', notifyQuestion.includes('push_subscriptions?audience=eq.admin'), true)
  const notifyNotice = readFileSync('api/notify-notice.ts', 'utf8')
  eq('공지 알림은 학생 기기만', notifyNotice.includes('push_subscriptions?audience=eq.student'), true)
  eq(
    '공지 알림은 관리자 확인을 거친다',
    notifyNotice.includes("const ADMIN_HEADER = 'x-sunogong-admin'") &&
      /headerValue\(req, ADMIN_HEADER\) !== adminPassword\(\)/.test(notifyNotice) &&
      notifyNotice.includes('status(401)'),
    true,
  )
  eq(
    '공지 알림 — 제목·학생 앱·태그',
    notifyNotice.includes("const NOTICE_PUSH_TITLE = '선오공 공지'") &&
      notifyNotice.includes("const NOTICE_PUSH_URL = '/'") &&
      notifyNotice.includes('sunogong-notice-'),
    true,
  )
  eq('공지 알림 — 만료 구독 정리(404/410)', notifyNotice.includes('statusCode === 404 || statusCode === 410'), true)
  const swSource = readFileSync('public/sw.js', 'utf8')
  eq(
    '알림 클릭 — 서버가 준 url, 없으면 관리자 질문함',
    swSource.includes('payload.url') && swSource.includes("'/admin?tab=questions'"),
    true,
  )
  const noticeMigration = readFileSync('supabase/migrate-2026-12-09-notices.sql', 'utf8')
  eq(
    '공지 마이그레이션 — 표·audience·RLS·check',
    ['create table if not exists public.notices', 'add column if not exists audience', "check (audience in ('admin', 'student'))", 'notices_anon_all'].every(
      (piece) => noticeMigration.includes(piece),
    ),
    true,
  )
}

/* 🏷️ 과정 미선택 표시 (2026-12-09) */
{
  eq('과정 표시: 고른 과정은 그대로', courseLabel(' 중2-2 '), '중2-2')
  eq('과정 표시: 고르지 않으면 안내 문구', [courseLabel(''), courseLabel(null), NO_COURSE_LABEL], [NO_COURSE_LABEL, NO_COURSE_LABEL, '선택한 과정이 없습니다'])
  eq('과정 표시: 고른 과정 여부', [hasCourse('중1-2'), hasCourse('  '), hasCourse(null)], [true, false, false])
  eq('과정 표시: 자동 선택·선택 안 함 문구', [COURSE_AUTO_PICK, COURSE_NONE_CHIP], ['학년에 맞는 과정 자동 선택', '선택 안 함'])
  eq('과정: 고르지 않은 질문의 카드 문구', courseLabel(courseForSave('')), NO_COURSE_LABEL)
  eq('과정: 초1 12월 기본은 초1-2 (초1-1 로 잡히지 않음)', defaultCourseFor('초1', 12), '초1-2')

  /* 마지막에 고른 과정 이어받기 (2026-12-09 원장님 수정) */
  eq('이어받기: 기기 열쇠', lastCourseKey('s1'), `${LAST_COURSE_PREFIX}s1`)
  eq('이어받기: 저장값은 올바른 과정만', [parseLastCourse(' 중2-2 '), parseLastCourse('중4-1'), parseLastCourse('')], ['중2-2', '', ''])
  eq(
    '이어받기: 기기 저장값이 먼저',
    initialCourse('중3-1', '중2-2'),
    '중3-1',
  )
  eq('이어받기: 저장값이 없으면 최근 질문의 과정', initialCourse('', '중2-2'), '중2-2')
  eq('이어받기: 저장값이 잘못됐으면 최근 질문의 과정', initialCourse('수학상', '초5-1'), '초5-1')
  eq('이어받기: 둘 다 없으면 고르지 않음', [initialCourse('', ''), initialCourse(null, null), initialCourse('중4-1', '수학상')], ['', '', ''])

  const askSource = readFileSync('src/student/QuestionAskForm.tsx', 'utf8')
  eq('이어받기: 질문 폼은 학년 과정을 강제로 고르지 않는다', askSource.includes("const [course, setCourse] = useState('')"), true)
  eq('이어받기: 기기 저장값을 먼저 읽는다', askSource.includes('readLastCourse(studentId)'), true)
  eq('이어받기: 없으면 최근 질문의 과정을 읽는다', askSource.includes('questionsApi.latestQuestionCourse(studentId)'), true)
  eq('이어받기: 늦게 온 값이 고른 과정을 덮지 않는다', askSource.includes('if (!alive || courseDecided.current) return'), true)
  eq('이어받기: 고르면 기기에 남긴다', askSource.includes('rememberCourse(studentId, next)'), true)
  eq('이어받기: 올리면 그 과정을 이어 둔다', askSource.includes('rememberCourse(studentId, course)'), true)
  eq('이어받기: 저장할 때 courseForSave 로 보낸다', askSource.includes('curriculum: courseForSave(course)'), true)
  eq('이어받기: 학년 과정 자동 선택 버튼을 넘긴다', askSource.includes('autoCourse={autoCourse}'), true)
  const questionsSource = readFileSync('src/lib/questions.ts', 'utf8')
  eq('이어받기: 빈 과정은 null 로 저장', questionsSource.includes('curriculum: courseForSave(input.curriculum)'), true)
  eq(
    '이어받기: 최근 질문의 과정을 읽는다',
    questionsSource.includes('export const latestQuestionCourse') &&
      questionsSource.includes(".not('curriculum', 'is', null)") &&
      questionsSource.includes(".order('created_at', { ascending: false })") &&
      questionsSource.includes('.limit(1)'),
    true,
  )
  const pickerSource = readFileSync('src/student/CoursePicker.tsx', 'utf8')
  eq(
    '이어받기: 과정 고르기에 안내·선택 안 함',
    pickerSource.includes('COURSE_PICK_HINT') && pickerSource.includes('COURSE_NONE_CHIP') && pickerSource.includes('COURSE_NONE_HINT') && pickerSource.includes('data-course-auto'),
    true,
  )
  const askServer = readFileSync('api/ask-ai.ts', 'utf8')
  eq('미선택: AI 서버는 학생 학년 기본 과정으로 나간다', /: defaultCourseFor\(\s*await readStudentGrade/.test(askServer), true)
  const boardSource = readFileSync('src/student/QuestionBoardScreen.tsx', 'utf8')
  const roomSource = readFileSync('src/student/QuestionRoomScreen.tsx', 'utf8')
  const adminSource = readFileSync('src/admin/QuestionsPanel.tsx', 'utf8')
  eq(
    '미선택: 학생 카드·질문방·관리자 카드가 같은 문구를 쓴다',
    [boardSource, roomSource, adminSource].every((source) => source.includes('courseLabel(')),
    true,
  )
}

/* 훈개 — R2 chapters.json 자동 연동 (2027-01-01) */
{
  const seed = bundledConceptVideos()
  eq('훈개 시드: 99개 전체', seed.length, 99)
  eq('훈개 시드: 학년·학기·단원 열쇠가 겹치지 않는다', new Set(seed.map((v) => `${v.grade}-${v.semester}-${v.unit}`)).size, 99)
  eq('훈개 시드: 99개 모두 재생 가능', seed.filter((v) => isConceptVideoPlayable(v)).length, 99)
  eq('훈개 시드: 초5 1학기 6개 단원', filterConceptVideos(seed, '초5', 1).map((v) => v.unit), [1, 2, 3, 4, 5, 6])
  eq('훈개 시드: 초1 1학기 5개 단원', filterConceptVideos(seed, '초1', 1).length, 5)
  eq('훈개 시드: 중1 1학기 4개 단원', filterConceptVideos(seed, '중1', 1).length, 4)
  eq('훈개 시드: 학년별 18개 과정 모두 있다', ['초1','초2','초3','초4','초5','초6','중1','중2','중3'].every((g) => [1, 2].every((s) => filterConceptVideos(seed, g as never, s as never).length > 0)), true)
  eq('훈개 시드: 챕터 있는 영상이 있다', seed.filter((v) => (v.chapters ?? []).length > 0).length > 0, true)
  eq('훈개 시드: 영상 주소는 R2 공개 주소', seed.every((v) => v.videoUrl.startsWith('https://pub-a876c4a3e999431b9093eb053deeeb11.r2.dev/')), true)
  eq('훈개 시드: 챕터는 시작 시각 순', seed.every((v) => (v.chapters ?? []).every((c, i, all) => i === 0 || all[i - 1].start <= c.start)), true)

  /* R2 chapters.json 모양 → 화면 목록 */
  const parsed = parseConceptChaptersPayload({
    version: 3,
    videos: {
      '1-1-unit1': { course: 'e1-1', unit: 1, title: ' 9까지의 수 ', videoUrl: 'https://r2.test/1-1-unit1.mp4', duration: 108.79, chapters: [{ title: '개념', start: 21.18 }, { title: '생각해 보기', start: 0 }] },
      'm2-2-unit3': { course: 'm2-2', unit: 3, title: '닮음', videoUrl: 'https://r2.test/v2/m2-2-unit3.mp4', duration: 525 },
      'm1-1-unit2': { unit: 2, title: '열쇠로 읽기', videoUrl: 'https://r2.test/m1-1-unit2.mp4' },
      'bad-1': { course: 'x9-9', unit: 1, title: '버림', videoUrl: 'https://r2.test/bad.mp4' },
      'no-title': { course: 'e2-1', unit: 1, title: '  ', videoUrl: 'https://r2.test/x.mp4' },
      'no-url': { course: 'e2-1', unit: 2, title: '주소 없음' },
    },
  })
  eq('훈개 R2: 과정 코드 e1-1 → 초1·1학기', parsed.find((v) => v.title === '9까지의 수'), { grade: '초1', semester: 1, unit: 1, title: '9까지의 수', videoUrl: 'https://r2.test/1-1-unit1.mp4', ready: true, duration: 108.79, chapters: [{ title: '생각해 보기', start: 0 }, { title: '개념', start: 21.18 }] })
  eq('훈개 R2: m2-2 → 중2·2학기', parsed.find((v) => v.title === '닮음')?.grade, '중2')
  eq('훈개 R2: m2-2 → 2학기', parsed.find((v) => v.title === '닮음')?.semester, 2)
  eq('훈개 R2: course 가 없으면 열쇠로 읽는다', parsed.find((v) => v.title === '열쇠로 읽기')?.grade, '중1')
  eq('훈개 R2: 잘못된 과정·빈 제목은 거른다', parsed.filter((v) => ['버림', ''].includes(v.title)).length, 0)
  eq('훈개 R2: 주소 없는 항목은 재생 불가', parsed.find((v) => v.title === '주소 없음')?.ready, false)
  eq('훈개 R2: 학년 순서로 정렬', parsed.map((v) => `${v.grade}-${v.semester}-${v.unit}`), ['초1-1-1', '초2-1-2', '중1-1-2', '중2-2-3'])
  eq('훈개 R2: videos 가 아니면 빈 배열', [parseConceptChaptersPayload(null), parseConceptChaptersPayload({ videos: [] }), parseConceptChaptersPayload('x')], [[], [], []])

  /* 서버 연동·폴백 구조 */
  const apiSource = readFileSync('api/hungae-chapters.ts', 'utf8')
  eq('훈개 서버: R2 chapters.json 주소', apiSource.includes('https://pub-a876c4a3e999431b9093eb053deeeb11.r2.dev/chapters.json'), true)
  eq('훈개 서버: CDN 캐시 헤더', apiSource.includes('s-maxage=60') && apiSource.includes('stale-while-revalidate'), true)
  eq('훈개 서버: 원본은 다른 모듈을 import 하지 않는다', /^import /m.test(apiSource), false)
  eq('훈개 앱: 같은 주소의 프록시를 부른다', CONCEPT_CHAPTERS_ENDPOINT, '/api/hungae-chapters')
  const screenSource = readFileSync('src/student/ConceptVideoScreen.tsx', 'utf8')
  eq('훈개 앱: 열릴 때 서버 목록을 시도한다', screenSource.includes('fetchConceptVideosFromServer()'), true)
  eq('훈개 앱: 시드로 시작해 실패해도 그대로', screenSource.includes('useState<ConceptVideo[]>(() => bundledConceptVideos())') && !screenSource.includes('await fetch'), true)
  eq('훈개 앱: 장면 버튼이 currentTime 을 옮긴다', screenSource.includes('video.currentTime = target') && screenSource.includes('data-chapter-index'), true)
  eq('훈개 앱: 서버/시드 표시', screenSource.includes("data-concept-source={videosFromServer ? 'server' : 'seed'}"), true)
  eq('훈개 앱: 응답이 JSON 인지 확인한다', readFileSync('src/lib/conceptVideos.ts', 'utf8').includes("contentType.toLowerCase().includes('json')"), true)
}

/* PDF 조립 — JPEG 한 장을 A4 한 페이지에. Blob 을 읽느라 비동기라 마지막에 돌린다 */
void (async () => {
  const fakeJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0xff, 0xd9])
  const pdfBlob = buildA4PdfFromJpeg(fakeJpeg, 1588, 2246)
  const pdfBytes = new Uint8Array(await pdfBlob.arrayBuffer())
  const pdfText = new TextDecoder('latin1').decode(pdfBytes)
  eq('포스터: PDF 형식', pdfBlob.type, 'application/pdf')
  eq('포스터: PDF 머리', pdfText.slice(0, 8), '%PDF-1.4')
  eq('포스터: A4 한 장', /\/Type \/Pages \/Kids \[3 0 R\] \/Count 1/.test(pdfText), true)
  eq('포스터: A4 크기(pt)', pdfText.includes('/MediaBox [0 0 595.28 841.89]'), true)
  eq(
    '포스터: 그림 1장(JPEG)',
    /\/Subtype \/Image \/Width 1588 \/Height 2246 .*\/Filter \/DCTDecode/.test(pdfText),
    true,
  )
  eq('포스터: JPEG 바이트가 그대로', pdfBytes.includes(0xff) && pdfBytes.includes(0xd8), true)
  eq('포스터: 끝맺음', pdfText.trimEnd().endsWith('%%EOF'), true)
  console.log(failed === 0 ? 'ALL LIB TESTS PASSED' : `${failed} FAILED`)
})()