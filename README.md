# 1일 1 영어 독해 챌린지 (충북 고등학교)

방학 동안 평일마다 영어 지문 한 편을 **듣기 → 소리 내어 읽기(녹음) → 직접 해석 → 고급 어휘 10개 테스트** 순서로 공부하는 웹사이트입니다.

- 학생: 학교·학번으로 가입 → 담당 선생님 승인 → 오늘의 과제, 대시보드(별명만 공개), 내 기록, 오답 단어장
- 교사(학교 관리자): 회차 만들기, 학생 승인, 오늘 현황, 학생별 기록(녹음 듣기, 해석, 입력 패턴 확인, 단어 답안), 비밀번호 초기화
- 총괄 관리자: 교사 승인, 학교 목록 관리, 모든 학교 회차 열람
- 지문 100편(1학년 여름·겨울, 2학년 여름·겨울, 3학년 여름 각 20편)과 어휘 1,000개가 들어 있어요. 외워야 할 어휘는 지문에 **굵게** 표시됩니다.

> 완성된 기능: 1단계 전체 + **교사 피드백**(날짜별·종합, 서식·이미지, 해석 문장별 코멘트, 템플릿, 임시 저장, 학생 읽음 확인).
> 그리고 **녹음 일괄 내려받기**(학생별 폴더 zip, 보관 후 서버 녹음 지우기).
> 그리고 **지문 관리**(지문·어휘 수정과 굵게 표시 자동 찾기·직접 지정, 미리 보기, 교사용 해설, 음성 파일 교체, 어휘 엑셀 내려받기·일괄 등록)와
> **독해 시간 분석**(학생별 평균·날짜별 그래프, 결과 엑셀 내려받기), **교사용 자료실**(운영 계획서 초안 .hwp/.hwpx, 전체 관리자가 새 파일로 교체).
> 지문 음성은 `public/audio/<세트>/<일차>.mp3` AI 음성을 재생하고, 파일이 없으면 브라우저의 영어 음성으로 읽어 줍니다.

### 이미 설치한 사이트를 업데이트할 때
새 기능이 데이터베이스 표를 추가하면 `db/migrate-*.sql` 파일이 생깁니다. Supabase **SQL Editor**에서 아직 실행하지 않은 파일을 번호 순서대로 한 번씩 실행하세요. (처음 설치할 때는 `db/schema.sql`에 모두 들어 있어 따로 실행할 필요가 없어요.)
- `db/migrate-002-feedback.sql` — 교사 피드백
- `db/migrate-003-recording-archive.sql` — 녹음 내려받기·보관
- `db/migrate-004-passage-admin.sql` — 지문 관리
- `db/migrate-005-resources.sql` — 교사용 자료실

---

## 처음 한 번만 하는 설치 (약 30분)

준비물: GitHub 계정(이 저장소), Supabase 계정, Vercel 계정. 모두 GitHub 계정으로 가입할 수 있어요.

### 1. Supabase 프로젝트 만들기
1. https://supabase.com → **New project**
2. Region은 **Northeast Asia (Seoul)** 를 고르세요.
3. Database Password를 정하고 따로 적어 두세요. (`DATABASE_URL`에 들어갑니다)

### 2. 데이터베이스 표 만들기
1. Supabase 왼쪽 메뉴 **SQL Editor** → New query
2. 이 저장소의 `db/schema.sql` 내용을 전부 붙여넣고 **Run**
3. 지문·어휘 넣기: 아래 5개 파일을 **하나씩** 새 쿼리에 붙여넣고 **Run** (각 파일 = 지문 20편 + 어휘 200개)
   - `db/seed-1-g1-summer.sql` (1학년 여름방학)
   - `db/seed-2-g1-winter.sql` (1학년 겨울방학)
   - `db/seed-3-g2-summer.sql` (2학년 여름방학)
   - `db/seed-4-g2-winter.sql` (2학년 겨울방학)
   - `db/seed-5-g3-summer.sql` (3학년 여름방학)
   - GitHub에서 파일을 열고 오른쪽 위 **Copy raw file** 버튼을 누르면 전체 내용이 복사돼요.
   - 같은 파일을 두 번 실행해도 중복되지 않아요. (`db/seed.sql`은 5개를 합친 개발자용 파일)

### 3. 파일 저장소(버킷) 만들기
1. 왼쪽 메뉴 **Storage** → **New bucket**
2. 이름 `drc-files`, **Public bucket은 끈 상태(비공개)** 로 만드세요. 학생 녹음이 들어가므로 반드시 비공개여야 합니다.

### 4. 연결 정보 복사하기
| 환경 변수 | 어디서 찾나요 |
|---|---|
| `DATABASE_URL` | Project Settings → Database → Connection string → **Transaction pooler** (포트 6543). `[YOUR-PASSWORD]`를 1번에서 정한 비밀번호로 바꾸기 |
| `SUPABASE_URL` | `https://<프로젝트 ID>.supabase.co` (Project Settings → General의 Project ID) |
| `SUPABASE_SERVICE_ROLE_KEY` | Project Settings → API Keys → **Secret keys**의 키(`sb_secret_…`) (**절대 다른 사람에게 보여주지 마세요**) |
| `SUPABASE_BUCKET` | `drc-files` |
| `SESSION_SECRET` | 임의의 긴 문자열. 예: https://www.random.org/strings 에서 만들거나 아무 문장 40자 이상 |
| `SETUP_TOKEN` | 최초 관리자 만들 때 쓸 설치 코드. 아무 단어나 정하세요 |
| `NEIS_API_KEY` (선택) | https://open.neis.go.kr 에서 인증키 신청 |

### 5. Vercel에 올리기
1. https://vercel.com → **Add New… → Project** → 이 GitHub 저장소 **Import**
2. **Environment Variables**에 4번 값을 모두 넣고 **Deploy**
3. 몇 분 뒤 `https://<프로젝트이름>.vercel.app` 주소가 생깁니다.
4. (권장) Project Settings → Functions → Function Region을 **Seoul (icn1)** 로 바꾸면 더 빨라요.

### 6. 최초 관리자 만들기
1. `https://<내 주소>/setup` 접속
2. 설치 코드(`SETUP_TOKEN`), 내 학교·이름·이메일·비밀번호 입력 → 총괄 관리자 계정이 만들어집니다.
3. 이 페이지는 관리자가 한 명이라도 생기면 더 이상 쓸 수 없어요.

### 7. 학교 목록 넣기
- 관리자 화면 **학교 목록** → `NEIS_API_KEY`가 있으면 **나이스에서 충북 고등학교 불러오기**, 없으면 학교를 직접 추가하세요.

### 8. 회차 만들고 학생 받기
1. **회차 관리 → 새 회차**: 학교, 지문 세트(예: 1학년 겨울방학), 시작일, 쉬는 날을 고르면 평일 20일 일정이 자동으로 만들어집니다.
2. 학생에게 사이트 주소를 알려 주고 **회원가입 → 학생**으로 가입하게 합니다.
3. **가입 승인**에서 승인하면 학생 화면에 과제가 나타납니다.
4. 다른 학교 선생님은 **회원가입 → 교사**로 신청하고, 총괄 관리자가 승인합니다.

---

## 운영 규칙 (사이트에 반영된 것)
- 1~3단계(듣기·읽기·해석)를 마치면 **완료**, 4단계 단어 테스트까지 마치면 **심화 완료**
- 지문은 그날 0시에 열리고, **다음 운영일 자정까지** 제출하면 **지각**으로 인정, 그 뒤에는 닫힙니다. (모든 시간은 한국 시간)
- 해석란은 붙여넣기·끌어 놓기가 막혀 있고, 입력 패턴(붙여넣기 시도, 화면 이탈 직후 대량 입력 등)은 **교사에게만** 표시됩니다. 학생에게는 보이지 않아요.
- 대시보드에는 **별명만** 보이고, 해석 시간·점수는 다른 학생에게 보이지 않아요.

## 무료 요금제에서 주의할 점
- Supabase 무료 프로젝트는 일정 기간 아무도 쓰지 않으면 일시 중지될 수 있어요. 방학 시작 전에 사이트에 한 번 접속해서 깨워 두세요. (Supabase 대시보드에서 Restore 가능)
- 녹음 파일은 Storage 용량을 차지합니다. 방학이 끝나면 2단계의 일괄 다운로드로 내려받아 보관하고 지우는 것을 권장합니다.
- 요금제 한도는 바뀔 수 있으니 Supabase·Vercel 가격 페이지에서 확인하세요.

---

## 개발자용
```bash
npm install
cp .env.example .env.local   # 값 채우기 (Supabase 값이 없으면 파일은 .uploads/ 폴더에 저장)
npm run dev                  # http://localhost:3000
```
- Next.js 15 (App Router, 서버 액션) · postgres.js · 자체 로그인(bcrypt + JWT 쿠키)
- 모든 DB 접근은 서버에서만 합니다. 표에는 RLS가 켜져 있고 정책이 없어서, 공개 키로는 아무것도 읽을 수 없습니다.
- 주요 폴더: `db/`(스키마·지문 데이터), `src/app/app`(학생), `src/app/admin`(교사), `src/app/actions`(서버 액션), `src/lib`(시간·입력 패턴 판정·저장소)
