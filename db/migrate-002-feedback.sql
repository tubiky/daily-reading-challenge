-- 2단계: 교사 피드백 (이미 1단계 schema.sql을 실행한 프로젝트는 이 파일만 SQL Editor에서 한 번 실행)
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
