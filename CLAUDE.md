# iRMS 샘플 App

악성 샘플 조회 앱 (vt_metadata 이식). 해시/진단명 검색, 샘플 상세(벤더별 진단명),
멀티 해시 검색, 단건/배치 다운로드를 제공한다.
BE 는 sample-service (`/api/sample/*`).
통계 화면은 `src/stats/` (사이드바 "통계" — 유입 · 파일 타입 · 진단, 경로 `/stats/*`). 구 통계 앱(`/statistics`)을 흡수했다(옛 주소 넘김은 두지 않음). 권한은 `/sample` 의 `stats` 기능(BE stats_service `features.py`), API 는 BE `stats/*`.
통계 카드 CSV(2026-12-18, 목업 sample-round2 ⑤): 차트 · 표 카드(`ChartCard`) 머리 맨 오른쪽 "CSV" 흐린 단추, KPI 카드에는 없음. `stats` · `export_csv` 둘 다 있을 때만(`StatsLayout` 이 `StatsCsvContext` 로 내림). 카드 본문은 `useCardCsv(데이터, 행 만들기)` 만 부르고(**ChartCard 안쪽에서** — 카드를 그리는 컴포넌트 머리에서 받은 값이면 `<CsvSource data build />` 를 ChartCard 자식으로. 밖에서 부르면 단추가 늘 꺼진다)(`components/CardCsv.tsx`, 행 만들기는 `utils/csvExport.ts`) 이미 받은 응답으로 만든다 — BE 호출 없음. 직렬화는 `utils/csv.ts` `tableToCsv`(BOM), 파일 이름 `<페이지>_<카드>_<고른 값>_<보기>_<날짜>.csv`
데몬 정책(`/daemons`, `pages/DaemonsPage`, 메뉴 이름 2026-12-21 "데몬 관리" → "데몬 정책" — 업데이트 앱과 같은 말)과 수집 제외(`/exclude/:table`, `pages/ExcludePage`)는 2026-12-15 패턴 앱 · 위협정보 앱에서 화면 · 동작 · 문구 그대로 옮겼다(API 만 `/api/sample/*`).
- 데몬 정책: photon-db `policy_daemon` 의 250 데몬 3개(NpClusmal · NpRegiMal · NpSigExt). 위 고정 줄(바로 가기 · 바뀐 값 수 · 되돌리기 · 저장) + 데몬 카드 한 칸 배치(아래만 스크롤), 줄마다 [이름 · 키][값][범위 · 설명], 고친 칸 파랑 · 범위 밖 빨강, 읽기 전용은 회색 자물쇠 그림(업데이트 앱 데몬 정책과 같은 모양). 저장은 확인 창(바뀌는 값 목록). BE 가 주는 키 명세로 칸을 그리고 `utils/policy.ts` 로 먼저 검사한다(정본은 BE `policy_spec.py`, 실제로 막는 건 BE 400 · 409). 156 배포 데몬 3개는 업데이트 앱
- 수집 제외: 사이드바 "수집 제외" 묶음 — `수집 제외 해시`(policy_sample_exclude_hash) · `수집 제외 라벨`(policy_sample_exclude_label). 칸 정의는 BE `GET /tables/meta`, 그리기 · 입력 검사는 `utils/row.ts`(위협정보 앱과 같음). 표 카드 한 장(common `PagedTable`): 맨 위 줄 찾기 · enable 거르기(라벨) · 추가, 아래 띠 표 이름 · 겹치면 안 되는 칸, 줄에 올리면 "고치기"(줄 누르기도), enable 칸은 체크 + 값(1 / 0), 지우기는 고치기 창 아래 빨간 글자 → 확인 창. 메뉴 순서 · 이름은 `src/excludeTables.ts`
- 저장 · 삭제 오류는 확인 창 안에 BE 문구 그대로(`components/ConfirmModal` · `utils/error.ts`). API 는 `services/policyService.ts`(mock 없음)
- 샘플 앱 유입 통계 화면에는 이 둘을 더하지 않는다

멀티 해시 검색은 별도 페이지가 아니라 메인 검색바에서 처리한다 (VirusTotal 방식):
검색어에 유효 해시가 2개 이상이면 `SearchRequest.mode='multi'` 로 전환되고
필터는 적용되지 않는다. 구 `/multi` 경로는 `/` 리다이렉트로만 남아 있다.

필터는 검색어 내 `key:값` 문법으로 지정한다 (`utils/searchQuery.ts`):
사전 필터 15종(`format/category/spectype/compiler/linker/library/crypter/overlay/
resource/pool/locale/source/vendor/tag/label`)은 `/meta/filters` 의 name/label 을
대소문자 무시로 id 변환해 BE 파라미터로 보낸다.
정확 일치 우선, 없으면 부분 일치 (예: `locale:KR`, `locale:china`) —
tag/label 을 제외한 단일 lookup 필터는 걸린 id 전부를 반복 파라미터로 보내
BE 가 OR(in_) 검색하고, tag/label 은 AND 규약이라 여러 건이면 후보와 함께 에러.
`vendor` 는 "해당 벤더가 진단한 샘플"(미진단 제외, OR)이고, 진단명과 함께 쓰면
BE 가 같은 진단 행으로 매칭한다 (`vendor:kaspersky Trojan.Win32` = 카스퍼스키가 그 진단명을 준 샘플).
`ratio:30..70`/`date:2026-01-01..` 범위 문법 지원.
모르는 key 의 콜론 토큰은 진단명 텍스트로 남긴다 (예: `Trojan:Win32/...`).
진단명은 항상 부분일치(substring)로 검색한다 (매칭 모드 select 없음).
입력 오류(없는 값, tag 모호 등)는 검색바 아래 오류 스트립에 전문 표시.

화면 배치(2026-12-21 개편): 표 카드 한 장 — 검색 줄 56px(common `SearchBar inCard`: 검색창 · 검색 방식 · 필터 · 문법 · 검색) → (필터 판) → 결과 줄 40px(왼쪽 검색 방식, 오른쪽 고른 n건 · 풀기 · 타입 다시 판정 (n) · CSV 내보내기 · 파일 받기) → 표(칸 머리 체크로 모두 고르기) → 쪽 넘김. 풀 · 태그는 회색 꼬리표(태그 1개 + "+n", 눌러 그 태그로 다시 검색), 로케일은 두 글자 코드(올리면 나라 이름). 해시 여러 개 검색이면 못 찾은 해시를 표 아래 상자로 펼친다.
필터 버튼은 검색 줄 아래 판을 펼쳐 사전 필터 15개를 6칸 3줄 + 진단율 · 등록일로 보이고, 고르면 검색어에 `key:값` 토큰을
삽입/교체한다 (`upsertModifierToken`). 펼친 높이는 `SAMPLE_SEARCHBAR_EXPANDED_H`
로 SearchPage 의 useFixedPageSize overhead 에 보정된다(처음 그릴 때 한 번 — 목록이 보이는 중에 펼치면 표가 카드 안에서 스크롤). "문법" 단추는 문법 도움말 +
사전 값 목록(아코디언/검색) 상자 (오버레이).

샘플 상세는 라우트 없이 검색 화면의 오버레이 `Drawer`(720px, 2026-12-21 정한 A — 탭 없이 한 장을 내려 읽기)로 연다
(`components/SampleDetailPanel.tsx`, `ui.tsx` `DrawerShell`) — 검색/페이지 상태가 유지된다. 위에서부터 요약 4칸(진단 · 진단율 · 수집 소스 · 등록일) · 해시 · 2단 정보 · 파일 타입 상세(+ 타입 다시 판정) · 벤더별 진단명 · 근거 패턴 상자, 아래 단추 줄(파일 받기 · 못 받는 이유 | 닫기).
주소 `/sample/?hash=<MD5|SHA256>`(패턴 앱 상세 "샘플 앱에서 보기")로 들어오면 검색창에 넣어 검색하고, 결과가 1건이면(같은 해시가 예외 · 화이트에도 있으면 악성 한 줄) 상세까지 연다.
값은 읽은 뒤 주소에서 지우고, 해시 형식이 아니면 무시한다 (`pages/SearchPage.tsx`).

풀 (2026-12-17, 목업 sample-pools v2): 해시 검색 · 멀티 검색은 악성(Black · Gray) 말고 예외 · 화이트도 낸다(진단명 · 필터 · 기본 목록은 악성만).
- 결과 표 맨 앞 "풀" 칸 꼬리표(`SampleTable` `PoolTag`). 줄 키 · 선택 키는 풀 + 풀 안 id(`utils/pool.ts` `sampleKey`) — 같은 md5 여러 줄의 선택 · 상세 · 다운로드가 섞이지 않는다
- 상세 · 다운로드는 `SampleRef {hash, pool, id}` 로 정확히 그 줄(`?pool=&id=`). 묶음 다운로드는 `items` 로 풀을 골라 보낸다. 다운로드 가능은 BE `downloadable`
- 상세 드로어: 예외 · 화이트는 있는 칸만(`PoolDetailBody`), 없는 정보는 "없음" 한 줄
- 상세 아래 상자 `components/EvidencePatterns` — "이 파일(MD5)이 근거인 패턴 · 예외 키": 줄의 풀과 상관없이 그 MD5 전체(패턴 앱 `sample=<md5>` 와 같은 범위, 리뷰 반영 2026-12-17). 근거 패턴(HDB · HSB · IHB · MDB · LDB) 다음 근거 예외 키(IHB · MDB) 중 개수가 있는 것만. 본문이 뜬 뒤 `GET /samples/{md5}/patterns` 를 따로 부른다. 누르면 `/pattern/?kind=<k>&sample=<md5>`, "전체 탭에서 보기" 는 `/pattern/?sample=<md5>` — 지금 탭 이동(`utils/goTo`). 패턴 앱 `view` 권한(`useFeatures('/pattern')`)이 있을 때만. 0개면 "이 파일이 근거인 패턴 · 예외 키 없음"
  - Photon 다음 tachyon 종류별 수(2026-12-18, 응답 `tachyon: {pe, ppe, …}` 0 인 종류 빠짐) — `T·PE 2` 글자 링크, 누르면 패턴 앱 Tachyon `/pattern/tachyon?kind=<k>&md5=<md5>`(패턴 앱 `readTFilters` 가 받는 쿼리). `tachyon: null`(isarc-db 조회 실패)이면 "tachyon 조회 실패" 작게. 목록 표에는 근거 패턴 칸을 넣지 않는다(사용자 결정)

Tachyon 샘플 검색 (2026-12-18, 목업 sample-round2 ② — 시간 초과 문구만 50초): 사이드바 "샘플 검색" 이 묶음 — Photon(`/`, 지금 검색 화면 · 화면 제목 "Photon") · Tachyon(`/tachyon`, `pages/TachyonPage`). 권한은 `search`, 받기는 `download`.
- 조건(라벨 없는 한 줄, 표 카드 맨 위): 샘플 상태(`/tachyon-samples/meta` states, 전체 기본) · Locale(meta locales — 빈 목록이면 숨김) · 조회 기간(기본 어제~오늘, "전체 날짜" 체크) · 검색어(`hash:` · `diagname:` · `3rdname:`, 접두가 없으면 해시 목록으로 `hash:a;b` — `utils/tachyon.ts` `toQ`). 그 아래 띠에 검색어 접두 도움말 · 정렬 · ZIP 안내. 쪽 크기는 고르지 않고 화면 높이에 맞춘다(2026-12-21 정한 B, `useFixedPageSize`). 정렬은 등록일 최신순 고정
- 상태 1(패턴연동)은 BE 가 NEO 처럼 패턴에서 출발(한 줄 = 패턴 하나, 같은 샘플이 여러 줄) — 기간 라벨 · 날짜 칸 · 정렬 안내가 "패턴 등록일". 근거 샘플이 없는 패턴 줄은 샘플 칸이 null("근거 샘플 없음", 받기 꺼짐). 줄 키는 `tachyonRowKey`(샘플 id + 패턴들)
- 목록을 먼저 그리고 건수는 `/count` 를 따로(첫 쪽에 다 들어오면 세지 않음) — 상한이면 "약 10,000+", 못 세면 "건수를 세지 못했습니다". 쪽 넘김은 `usePagedNav` 커서 이전 · 다음만. 검색마다 결과를 다시 마운트
- 408 too_slow(· 504 · 클라이언트 시간 초과 65초) → 표 위 띠 "조건이 넓어 50초 안에 끝나지 않았습니다. 조건을 좁혀 주세요.", 429 busy → "지금 검색이 몰려 있습니다. 잠시 뒤 다시 시도해 주세요." (패턴 앱 Tachyon 과 같은 처리). 422 는 BE 문구 그대로
- 칸: id · MD5(32자 전체 + 복사) · 진단명 · 타사 진단명(벤더) · 상태(배지: 패턴연동 초록 · 등록실패 빨강 · 예외샘플 주황 · 그 밖 회색, `utils/tachyon.ts` `stateTone`) · Locale · 등록일 · 크기 · 연결 패턴(종류 회색 꼬리표 + 패턴 상태 첫 하나 + "+n", 줄 높이 40 을 지키려고 — 전체는 올리면) · 받기(흐린 작은 단추)(`/api/sample/tachyon/{id}/download`, `<md5>.zip`, 실패는 `DOWNLOAD_ERROR_LABEL` 로 표 위 띠). 줄 누르기 · 상세 · 선택 · CSV 는 없음(목업 범위)

샘플 등록 · 타입 다시 판정 (2026-12-18, 목업 sample-round2 ③ ④). API 는 pattern-service(`/api/pattern/...`, phtracy · 업로드 · 저장소가 그쪽)지만 권한은 이 앱의 `register` · `reclassify`(BE sample_service `features.py`).
- 샘플 등록(`/register`, `pages/RegisterPage`, 사이드바 "샘플 등록"): 왼쪽 400px 에 1 파일 · 2 풀, 오른쪽에 3 미리보기 → 4 결과가 같은 자리에서 바뀜(2026-12-21 개편, 주 단추는 단계마다 하나). 1 파일(끌어 놓기 여러 개) → 2 풀(Black · Gray · 화이트)과 옵션(고른 풀 칸 안, "시그니처도 추출해서 등록"은 Black 안) → "올려서 미리보기"(`POST /jobs/sample-register`, multipart `files` + `root`) → 3 미리보기(`GET /jobs/{id}/sample-register` 를 progress.done == total 까지 1초마다, `hooks/useRegisterJob`) → "등록 (n)"(`POST .../apply` {pool, files}) → 4 결과(성공 · 그대로 · 건너뜀 · 실패 + detail). 409 · 422 는 BE 문구(`utils/error.ts`)
- 미리보기 칩은 고른 풀 + `current` 로 계산(`utils/register.ts` `chipFor`, 목업 처리 규칙 표). 화이트로 올렸는데 이미 Black · Gray 면 "이미 Black — 그대로"(BE 가 그대로 둔다, 사용자 결정). 등록 수는 새로 등록 · 승격만, 보내는 파일은 추출이 끝난 전부. 파일 타입 칸은 type id 를 `/meta/filters` 이름으로(`utils/typeNames.ts`, 없으면 숫자)
- "Black + 시그니처 추출" · "화이트 + 키 추출해서 예외" 는 여기서 하지 않는다 — `root=true` 로 올리고, 결과 아래 "패턴 앱에서 이어서 하기"(`/pattern/tools/extract?job=<job_id>`, 지금 탭). 패턴 앱 `except` 또는 `register` 권한이 있을 때만
- 타입 다시 판정(`components/ReclassifyDialog`): 상세 "파일 타입 상세"(악성) · "파일 타입"(예외) 옆 버튼, 파일이 없으면(`downloadable` false) 끄고 툴팁. 검색 결과 동작 줄 "타입 다시 판정 (n)" — 고른 줄 중 악성 · 예외만, 최대 100. 미리보기(`POST /sample-reclassify/preview`)는 5개씩 차례로(게이트웨이 60초, 진행 n/N), 한 줄이면 9칸 지금 | 새 값(바뀐 칸 노랑), 여러 줄이면 "바뀌는 칸 · 지금 → 새 값" 한 줄 + 바뀌는 줄만 미리 체크. reason 이 있으면 이유 문구 · 적용 못 함. 적용(`/sample-reclassify/apply`)은 한 번에, 성공하면 상세를 다시 읽는다

## 책임

- `GET /api/sample/samples` 검색 목록 (cursor+snapshot_idx 페이지네이션)
- `GET /api/sample/samples/{hash}` 상세 (64hex→sha256, 32hex→md5)
- `POST /api/sample/samples/multi-search` 멀티 검색 (최대 500)
- `GET /api/sample/samples/{hash}/download` 단건 다운로드 (blob — 배치와 같은 AES ZIP `<hash>.zip`, pw `infected`)
- `POST /api/sample/samples/batch-download` 배치 다운로드 (AES ZIP, 최대 200·총 1GiB, pw `infected`)
- `GET /api/sample/meta/filters` 필터 옵션 사전 (id+name)

## 공통 규칙

- 레이어: `pages / components / services / types / utils` — API 호출은 `services/`에서만
- `@common` alias 사용 (`common/` nested submodule). 공통 모듈 규칙은 `common/CLAUDE.md`
- 인증: 공통 `LoginPage`/`useAuthStore`/`useAppAccess("/sample")`. 401 은 apiClient 인터셉터 위임
- 페이지네이션: `@common/hooks/usePagedNav` (cursor 스택 + snapshot_idx echo). 규약은 `common/docs/pagination.md`

## 고유 규칙

- 독립 실행 시 Vite dev server 포트 3005, 게이트웨이 경로 `/sample/`
- **mock**: UI 단독 개발 시에만 `.env`의 `VITE_USE_MOCK=1`로
  `services/mock/` 데이터를 사용한다. 기본값은 실제 BE 연동이다
- 응답의 lookup/dict 필드는 name 문자열, 검색 필터 파라미터는 id — 혼동 주의
- 진단율 색상 규칙은 `utils/format.ts` `detectionColor` 한 곳에서만 정의
  (0 → success, ≤30% → warning, >30% → danger — 테이블/게이지 공통)
- 다운로드는 blob 응답 + `utils/format.ts` `saveBlob`. 실패 시
  `extractErrorDetail` 로 `{"detail": "not_stored"|"file_missing"|"fetch_failed"}` 를 해석해 안내 — 파일 없음 "저장소에 파일이 없어요. 저장 서버에서 지워졌거나 옮겨졌어요." / 연결 실패 "저장소에 연결하지 못했어요. 잠시 뒤 다시 받아 주세요."(2026-12-17 목업 tachyon v3 ⑤, 패턴 앱 Tachyon 상세와 같은 말, `SampleDetailPanel` `DOWNLOAD_ERROR_LABEL`). 묶음 받기는 BE 헤더 `X-Download-Failed` 를 `parseFailedHeader` 로 읽어 못 받은 것이 있으면 창을 닫지 않고 "파일 없음 N · 연결 실패 N · 보관 안 됨 N" 을 보인다(받을 것이 하나도 없는 404 no_files 도 같은 줄)

## 앱·기능 권한 (필수)

- 페이지 진입은 `useAppAccess("/sample")`, **API 를 부르는 메뉴·버튼은 모두 `useFeatures("/sample").can(<기능 키>)` 로 숨긴다**
- 역할(`user.role === ...`)로 직접 분기하지 않는다 — 직위·팀 제한은 관리자가 admin 앱 → 앱 상세 → 기능 권한에서 정한다
- 기능 키는 `src/features.ts` 에 두고 BE 서비스 `src/features.py` 와 같은 값을 쓴다. 새 기능이면 BE 에 먼저 추가한다
- FE 는 숨기기만 한다. 실제 차단은 BE `feature_dependency` 가 JWT·API 키 모두 같은 규칙으로 한다 (403). 상세: `common/docs/auth.md` "useFeatures"
- 이 앱의 기능 키: `src/features.ts` (`search`·`export_csv`·`download`·`stats`, `daemon_view`(데몬 정책 메뉴 · 화면)·`daemon_edit`(입력 칸 · 되돌리기 · 저장)·`exclude_view`(수집 제외 메뉴 · 화면)·`exclude_edit`(추가 · 행 수정 · 삭제 · enable 체크)·`register`(샘플 등록 메뉴 · 화면)·`reclassify`(타입 다시 판정 버튼))
- 사이드바는 권한 있는 메뉴만 보인다(`navigation.tsx`). `/` 에 들어왔는데 `search` 가 없으면 볼 수 있는 첫 메뉴로 보낸다(`firstMenuPath`)

## 사용 안내

- 2026-12-21 화면 개편으로 모두 올림(한 번 다시 뜬다): `sample/search@4`(메뉴 · 검색 줄 · 결과 줄 · 칸 머리 체크 · 못 찾은 해시 상자 · 상세) · `sample/tachyon@2`(메뉴 · 조건 · 검색어 · 결과 · 받기) · 통계 화면들(`sample/stats@3` — 메뉴 · 기간 · 숫자 칸 · 카드 · CSV) · `sample/daemons@2`(바로 가기 · 카드 · 저장) · `sample/exclude@2`(찾기 · 추가 · 표 이름 · 행) · `sample/register@2`(파일 · 풀 · 미리보기 · 등록 · 결과) · 검색 화면 `sample-reclassify-many` 단계(타입 다시 판정). 화면에 기능을 더하면 안내 단계도 같이 고친다

## BE API 대응

| 서비스 함수 | 엔드포인트 | 메서드 | BE 대응 |
| --- | --- | --- | --- |
| `getSamples` | `/api/sample/samples` | GET | sample-service 검색 |
| `getSampleDetail` | `/api/sample/samples/{hash}?pool=&id=` | GET | 상세 |
| `getSamplePatterns` | `/api/sample/samples/{md5}/patterns` | GET | 근거 패턴 · 예외 키 수 (MD5 전체) + tachyon 종류별 수 |
| `listTachyonSamples` · `countTachyonSamples` · `getTachyonMeta` | `/api/sample/tachyon-samples` · `/count` · `/meta` | GET | tachyon 샘플 검색 (408 too_slow · 429 busy) |
| `downloadTachyonSample` | `/api/sample/tachyon/{id}/download` | GET | tachyon 샘플 받기 |
| `multiSearch` | `/api/sample/samples/multi-search` | POST | 멀티 검색 |
| `getFilterMeta` | `/api/sample/meta/filters` | GET | 필터 사전 |
| `downloadSample` | `/api/sample/samples/{hash}/download` | GET | 단건 다운로드 |
| `batchDownload` | `/api/sample/samples/batch-download` | POST | 배치 ZIP + 이유별 실패 개수(`X-Download-Failed`) |
| `listDaemonPolicies` · `updateDaemonPolicies` | `/api/sample/daemon-policies` | GET · PUT | 데몬 정책 |
| `getExcludeMeta` · `listRows` | `/api/sample/tables/meta` · `/api/sample/tables/{table}` | GET | 수집 제외 표 정의 · 행 |
| `createRow` · `updateRow` · `deleteRow` | `/api/sample/policies/{table}[/{id}]` | POST · PUT · DELETE | 수집 제외 행 변경 |
| `createRegisterJob` · `getRegisterJob` · `applyRegister` (`services/registerService.ts`) | `/api/pattern/jobs/sample-register` · `/jobs/{id}/sample-register` · `/apply` | POST · GET · POST | pattern-service 샘플 등록 (권한 `register`) |
| `previewReclassify` · `applyReclassify` | `/api/pattern/sample-reclassify/preview` · `/apply` | POST | pattern-service 타입 다시 판정 (권한 `reclassify`) |

계약 SoT: `iRMS_BE/docs/plan/vt-sample-service.md` (구현 후 Swagger).

## 상세 정책

| 정책 | 문서 |
| --- | --- |
| API 클라이언트 | `common/docs/api-client.md` |
| 페이지네이션 | `common/docs/pagination.md` |
| 레이아웃/중앙 메시지 | `common/docs/layout.md` |
| 테마/팔레트 | `common/docs/theme.md` |
