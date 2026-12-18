-- 1일 1 영어 독해 챌린지 — 데이터베이스 구조 (PostgreSQL / Supabase)
-- Supabase 대시보드의 SQL Editor에 그대로 붙여 넣어 실행합니다.
-- 웹사이트는 서버에서만 DB에 접근하므로, 모든 표에 RLS를 켜고 공개 접근 정책은 두지 않습니다.

create extension if not exists pgcrypto;

create table if not exists schools (
  id          uuid primary key default gen_random_uuid(),
  neis_code   text unique,
  name        text not null,
  city        text not null,              -- 시·군 (청주, 충주 …)
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);
create index if not exists schools_city_idx on schools(city, name);

create table if not exists teachers (
  id             uuid primary key default gen_random_uuid(),
  school_id      uuid references schools(id),
  name           text not null,
  email          text not null unique,
  password_hash  text not null,
  role           text not null default 'school' check (role in ('school','super')),
  status         text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at     timestamptz not null default now()
);

create table if not exists students (
  id             uuid primary key default gen_random_uuid(),
  school_id      uuid not null references schools(id),
  student_no     text not null,
  name           text not null,
  password_hash  text not null,
  created_at     timestamptz not null default now(),
  unique (school_id, student_no)
);

-- 지문 세트: 1학년 여름, 1학년 겨울, 2학년 여름, 2학년 겨울, 3학년 여름
create table if not exists passage_sets (
  id        text primary key,               -- g1-summer …
  grade     int  not null,
  vacation  text not null check (vacation in ('summer','winter')),
  label     text not null,
  sort      int  not null
);

create table if not exists passages (
  id          uuid primary key default gen_random_uuid(),
  set_id      text not null references passage_sets(id),
  day         int  not null check (day between 1 and 30),
  title       text not null,
  field       text not null,
  body        text not null,
  word_count  int  not null,
  audio_path  text,                         -- AI 음성 파일 (없으면 브라우저 음성으로 대신 읽음)
  unique (set_id, day)
);

create table if not exists vocab (
  id          uuid primary key default gen_random_uuid(),
  passage_id  uuid not null references passages(id) on delete cascade,
  ord         int  not null,
  word        text not null,                -- 기본형
  pos         text not null,
  meaning     text not null,
  example     text not null,
  example_ko  text not null,
  forms       text[] not null default '{}', -- 지문 속 실제 형태 (굵게 표시용)
  unique (passage_id, ord)
);

-- 회차: 한 학교가 한 방학에 여는 챌린지
create table if not exists cohorts (
  id            uuid primary key default gen_random_uuid(),
  school_id     uuid not null references schools(id),
  set_id        text not null references passage_sets(id),
  title         text not null,
  signup_open   boolean not null default true,
  dates         date[] not null,            -- dates[1] = 1일차 공개 날짜 …
  created_by    uuid references teachers(id),
  created_at    timestamptz not null default now()
);

create table if not exists enrollments (
  id          uuid primary key default gen_random_uuid(),
  cohort_id   uuid not null references cohorts(id) on delete cascade,
  student_id  uuid not null references students(id) on delete cascade,
  nickname    text not null,
  status      text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at  timestamptz not null default now(),
  unique (cohort_id, student_id),
  unique (cohort_id, nickname)
);

create table if not exists daily_records (
  id                        uuid primary key default gen_random_uuid(),
  enrollment_id             uuid not null references enrollments(id) on delete cascade,
  day                       int  not null,
  listen_plays              int  not null default 0,
  listen_done_at            timestamptz,
  recording_path            text,
  recording_secs            numeric,
  read_done_at              timestamptz,
  translation               text,
  translation_started_at    timestamptz,
  translation_submitted_at  timestamptz,
  translation_secs          int,
  typing_stats              jsonb,          -- 입력 속도·멈춤·수정·붙여넣기 시도·화면 이탈
  suspicion                 jsonb,          -- 관리자 전용 의심 판단 (학생에게 보이지 않음)
  vocab_answers             jsonb,
  vocab_score               int,
  vocab_done_at             timestamptz,
  completed_at              timestamptz,
  late                      boolean not null default false,
  updated_at                timestamptz not null default now(),
  unique (enrollment_id, day)
);

-- 웹사이트 서버만 접근: RLS를 켜고 정책을 두지 않아 공개 API 접근을 막는다.
alter table schools        enable row level security;
alter table teachers       enable row level security;
alter table students       enable row level security;
alter table passage_sets   enable row level security;
alter table passages       enable row level security;
alter table vocab          enable row level security;
alter table cohorts        enable row level security;
alter table enrollments    enable row level security;
alter table daily_records  enable row level security;

insert into passage_sets (id, grade, vacation, label, sort) values
  ('g1-summer', 1, 'summer', '1학년 여름방학', 1),
  ('g1-winter', 1, 'winter', '1학년 겨울방학', 2),
  ('g2-summer', 2, 'summer', '2학년 여름방학', 3),
  ('g2-winter', 2, 'winter', '2학년 겨울방학', 4),
  ('g3-summer', 3, 'summer', '3학년 여름방학', 5)
on conflict (id) do nothing;

create table if not exists feedback (
  id            uuid primary key default gen_random_uuid(),
  enrollment_id uuid not null references enrollments(id) on delete cascade,
  day           int,                                   -- null 이면 종합 피드백
  body_html     text not null default '',
  comments      jsonb not null default '[]'::jsonb,   -- 해석 문장별 코멘트 [{quote, comment}]
  status        text not null default 'draft' check (status in ('draft','sent')),
  teacher_id    uuid references teachers(id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  sent_at       timestamptz,
  read_at       timestamptz
);
create unique index if not exists feedback_one_per_day on feedback (enrollment_id, coalesce(day, 0));
create index if not exists feedback_by_enrollment on feedback (enrollment_id) where status = 'sent';

create table if not exists feedback_templates (
  id          uuid primary key default gen_random_uuid(),
  teacher_id  uuid not null references teachers(id) on delete cascade,
  title       text not null,
  body_html   text not null,
  created_at  timestamptz not null default now()
);

alter table feedback enable row level security;
alter table feedback_templates enable row level security;

alter table cohorts add column if not exists recordings_downloaded_at timestamptz;
alter table cohorts add column if not exists recordings_deleted_at timestamptz;
alter table daily_records add column if not exists recording_at timestamptz;  -- 녹음을 올린 시각

alter table passages add column if not exists teacher_note text not null default '';
alter table passages add column if not exists updated_at timestamptz;
alter table vocab add column if not exists forms_manual boolean not null default false;

create table if not exists site_files (
  key        text primary key,          -- 'plan-hwp', 'plan-hwpx'
  path       text not null,             -- 저장소 경로
  file_name  text not null,             -- 내려받을 때 파일 이름
  size       int not null,
  updated_at timestamptz not null default now()
);
alter table site_files enable row level security;
