-- 지문 관리: 교사용 해설, 굵게 표시 형태를 직접 지정했는지 표시
alter table passages add column if not exists teacher_note text not null default '';
alter table passages add column if not exists updated_at timestamptz;
alter table vocab add column if not exists forms_manual boolean not null default false;
