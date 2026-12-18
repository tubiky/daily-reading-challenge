-- 교사용 자료실: 전체 관리자가 바꿔 올린 파일 (없으면 사이트에 들어 있는 기본 파일을 쓴다)
create table if not exists site_files (
  key        text primary key,          -- 'plan-hwp', 'plan-hwpx'
  path       text not null,             -- 저장소 경로
  file_name  text not null,             -- 내려받을 때 파일 이름
  size       int not null,
  updated_at timestamptz not null default now()
);
alter table site_files enable row level security;
