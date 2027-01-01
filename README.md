# PMS — 팀 프로젝트 관리 서비스

[![CI](https://github.com/Dearonfox/PMS/actions/workflows/ci.yml/badge.svg)](https://github.com/Dearonfox/PMS/actions/workflows/ci.yml)

Space를 중심으로 프로젝트와 작업을 관리하고, 팀원의 역할에 따라 접근 권한을 구분하는 협업 도구입니다.

단순한 Todo CRUD를 넘어 실제 팀 협업에 필요한 **역할 기반 권한**, **칸반 보드**, **개인 작업함**, **진행 현황 리포트**, **공개 커뮤니티**를 하나의 서비스로 구현했습니다.

## 주요 기능

### Space와 역할 기반 권한

- Space 생성·수정·삭제 및 이메일 기반 멤버 초대
- `admin`, `member`, `viewer` 역할 관리
- 역할에 따른 프론트엔드 UI 제어와 백엔드 API 권한 검증

| 역할 | Space·Project 관리 | 멤버 관리 | 작업 생성·수정 | 조회 |
| --- | :---: | :---: | :---: | :---: |
| admin | O | O | O | O |
| member | X | X | O | O |
| viewer | X | X | X | O |

### 프로젝트와 작업

- Space별 프로젝트와 작업 CRUD
- 프로젝트 즐겨찾기와 사이드바 상단 표시. 같은 브라우저에서 계정별로 저장
- Todo / In Progress / Done 칸반 보드와 목록 보기. 목록에서 헤더 정렬, 상태 변경, 수정 폼 열기 지원
- 드래그 앤 드롭 상태 변경
- 스페이스 멤버를 담당자로 선택하고 배정 알림과 내 작업에 연결. 마감일과 설명 관리
- 작업 검색과 상세 패널. 공유 링크를 열면 로그인 후 해당 스페이스의 작업으로 이동
- 상태·담당자·마감 위험 필터, 제목·생성일·마감일 정렬 및 URL 조건 보존
- 월간 캘린더에서 마감 작업 확인, 월·오늘 이동 및 작업 상세 연결
- Task별 파일 첨부·권한 다운로드·업로더/관리자 삭제와 10MB 형식 검증
- 작업별 댓글 작성·수정·삭제와 상태·담당자·마감일 변경 활동 타임라인
- 작업 배정·댓글 알림 센터, 사용자별 읽음 및 전체 읽음 처리
- 인증 기반 실시간 알림 스트림과 자동 재연결
- 댓글 `@표시이름`·`@이메일` 멘션 자동완성과 전용 알림
- Task 댓글 최신 20개 우선 로드와 커서 기반 이전 댓글 페이지네이션
- 작업별 체크리스트와 실시간 완료율
- 생성 기간·담당자·프로젝트별 상세 통계와 완료율 비교, 필터 결과 CSV 다운로드
- 작업 우선순위 설정·배지·필터 및 긴급도 정렬

### 개인화된 업무 화면

- **My Tasks**: 로그인 사용자에게 할당된 작업
- **Inbox**: 마감 지연·마감 임박 작업 중심의 알림형 목록
- **알림 센터**: 작업 배정과 담당 작업 댓글 알림, 관련 작업 바로 열기
- **캘린더**: Space 전체 작업의 마감 일정을 월간 뷰로 확인
- **Reporting**: 상태별 작업 수, 완료율, 프로젝트별 진행률
- 로딩·오류·빈 데이터·검색 결과 없음 상태를 구분한 UI

### 인증과 커뮤니티

- 이메일·비밀번호 회원가입과 자체 JWT 로그인
- `/auth/me`를 이용한 사용자 세션 복구
- 공개 게시글 목록·검색·페이지네이션·상세 조회
- 게시글과 댓글 CRUD 및 작성자 소유권 검증
- 게시글 작성 중 페이지 이탈 방지

## 기술 스택

| 영역 | 기술 |
| --- | --- |
| Frontend | React 19, TypeScript 5, Vite 7, React Router 7, CSS |
| Backend | FastAPI, SQLAlchemy 2, Pydantic |
| Database | MySQL, PyMySQL |
| Auth | PBKDF2 비밀번호 해싱, HS256 JWT |

## 프로젝트 구조

```text
PMS/
├─ frontend/
│  └─ src/
│     ├─ api/            # API 요청과 DTO
│     ├─ pages/          # 워크스페이스, 인증, 게시판 화면
│     ├─ App.tsx         # 인증 상태와 라우팅
│     └─ theme.css       # 공통 디자인 토큰
├─ backend/
│  ├─ app/
│  │  ├─ api/v1/         # REST API 엔드포인트
│  │  ├─ models/         # SQLAlchemy 모델
│  │  ├─ repositories/   # 데이터 접근과 권한 검증
│  │  └─ schemas/        # 요청·응답 DTO
│  └─ tests/             # API 통합·권한 회귀 테스트
└─ docs/                 # 기능 명세와 구현 문서
```

```text
React UI
  → JWT가 포함된 Fetch 요청
  → FastAPI endpoint
  → 역할·리소스 소유권 검증
  → SQLAlchemy repository
  → MySQL
```

## 로컬 실행

### 사전 준비

- Node.js 및 npm
- Python 3.11 이상
- MySQL 8.x 또는 Docker Desktop

### 빠른 실행: Docker

웹 앱, API, MySQL을 함께 실행하려면 저장소 루트에서 다음 명령을 사용합니다.

```powershell
docker compose up --build
```

- API: <http://127.0.0.1:8000>
- Swagger UI: <http://127.0.0.1:8000/docs>
- 웹 앱: <http://127.0.0.1:8080>

Docker Compose의 계정과 JWT 키는 로컬 개발 전용입니다. 운영 배포에서는 반드시 별도 비밀값으로 교체해야 합니다.

### 데모 흐름

1. 웹 앱에서 로컬 데모 계정 `owner@pms.local` / `password123`으로 로그인합니다.
2. 프로젝트에서 작업을 만들고 보드와 목록을 전환합니다. 목록에서 작업 상태를 변경하고 우선순위로 정렬합니다.
3. 작업 상세에 체크리스트와 댓글을 추가합니다. **작업 링크 복사**를 누른 뒤 새 브라우저 세션에서 로그인해 같은 작업이 열리는지 확인합니다.
4. **Reporting**에서 프로젝트나 생성 기간을 선택한 뒤 **CSV 다운로드**로 필터 결과를 내보냅니다.

### 직접 실행

#### 1. 백엔드 설치

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install --upgrade pip
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
```

#### 2. 백엔드 환경변수

`backend/.env.example`을 복사해 `backend/.env`를 생성하고 실제 MySQL 접속 정보와 비밀키를 입력합니다.

```powershell
Copy-Item .env.example .env
```

```env
DATABASE_URL=mysql+pymysql://USER:PASSWORD@127.0.0.1:3306/DATABASE_NAME
JWT_SECRET_KEY=충분히-길고-예측하기-어려운-문자열
ACCESS_TOKEN_EXPIRE_MINUTES=60
```

#### 3. 백엔드 실행

```powershell
.\.venv\Scripts\python.exe -B -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

- API: <http://127.0.0.1:8000>
- Swagger UI: <http://127.0.0.1:8000/docs>
- 로컬 seed 계정: `owner@pms.local` / `password123`

seed 계정은 로컬 개발 전용이며 운영 환경에서 사용하면 안 됩니다.

### 프론트엔드 실행

```powershell
cd frontend
npm ci
npm run dev -- --host 127.0.0.1
```

<http://127.0.0.1:5173>으로 접속합니다. API 주소가 다르면 `frontend/.env`를 설정합니다.

```env
VITE_API_BASE_URL=http://127.0.0.1:8000/api/v1
```

## 검증

GitHub Actions는 push와 pull request마다 프론트 린트·테스트·브라우저 E2E·빌드, 백엔드 테스트, Docker Compose 이미지 빌드를 실행합니다.

```powershell
cd frontend
npm run lint
npm test
npx playwright install chromium
npm run test:e2e
npm run build
```

```powershell
cd backend
.\.venv\Scripts\python.exe -B -m pytest
```

백엔드 테스트는 별도 SQLite 데이터베이스를 사용해 로컬 MySQL 데이터를 변경하지 않습니다.
브라우저 E2E는 고정된 API 응답과 Chromium으로 공유 링크 로그인 복귀, 목록 상태 변경, 새로고침 후 보기 복원을 확인합니다.

## 구현에서 중점적으로 고민한 부분

### 프론트와 백엔드의 이중 권한 검증

역할에 따라 사용할 수 없는 버튼과 드래그 기능을 UI에서 제한하는 동시에 API에서도 Space 멤버십과 역할을 다시 검증합니다. UI 조작이나 직접 API 호출만으로 권한을 우회할 수 없도록 구성했습니다.

### Space 단위 데이터 격리

프로젝트와 작업 조회는 현재 사용자가 가입한 Space 범위로 제한됩니다. 클라이언트가 필터를 생략하더라도 다른 Space 데이터가 노출되지 않도록 저장소 계층에서 멤버십 조건을 적용했습니다.

### 사용 상태를 고려한 화면 구성

로딩, 오류, 데이터 없음, 검색 결과 없음, 요청 처리 중 상태를 구분했습니다. 데이터가 변경되는 동작에는 중복 요청 방지와 삭제 확인을 적용했습니다.

### 동시 작업 변경의 실패 복구

상태 변경은 해당 작업의 상태 필드만 서버에 전달합니다. 같은 작업의 중복 요청을 막고, 실패하면 해당 작업의 상태만 복원합니다. 한 작업의 실패가 다른 작업의 저장 결과를 덮지 않는지 회귀 테스트로 확인합니다.

## 운영 전 확인할 항목

- 현재 스키마 초기화와 일부 컬럼 추가는 앱 시작 시 실행됩니다. 여러 인스턴스에 배포하기 전에는 변경 이력을 추적하는 별도 마이그레이션 과정이 필요합니다.
- 실시간 알림은 연결마다 DB에서 변경을 확인합니다. 동시 접속 규모에 맞춰 부하를 측정해야 합니다.

## 완료한 품질 개선

- 워크스페이스 화면을 도메인별 컴포넌트와 custom hook으로 분리
- 공통 API client를 도입해 JWT 헤더와 오류 처리 중앙화
- React Testing Library 기반 권한·작업 흐름 테스트 추가
- 키보드 조작과 모달 포커스 관리를 포함한 접근성 개선
- 백엔드 의존성 파일, 환경변수 예시와 Docker 기반 실행 환경 제공
- 사용하지 않는 Firebase 코드와 의존성 제거
- 보드·인증 로딩 스켈레톤과 전역 성공·실패 토스트 제공
- 작업 삭제와 멤버 변경에 낙관적 업데이트 및 실패 롤백 적용
- Nginx 기반 프론트 프로덕션 이미지와 전체 스택 Compose 구성

## 상세 문서

- [게시판 구현 문서](docs/BOARD_IMPLEMENTATION.md)

## 라이선스

학습 및 포트폴리오 목적으로 개발한 프로젝트입니다. 별도의 오픈소스 라이선스는 아직 지정하지 않았습니다.
