-- 녹음 보관: 회차 녹음을 zip으로 내려받은 시각, 서버 녹음을 지운 시각
alter table cohorts add column if not exists recordings_downloaded_at timestamptz;
alter table cohorts add column if not exists recordings_deleted_at timestamptz;
alter table daily_records add column if not exists recording_at timestamptz;  -- 녹음을 올린 시각
