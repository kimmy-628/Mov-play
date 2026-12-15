# MoV-play

배드민턴 대회 기록과 **출전 가능 급수 찾기** 앱이에요.

- 내가 나간 대회·종목·경기 점수를 기록해요.
- 그 기록과 대회 요강을 맞춰 보고, 다음 대회에 **어느 급수로 나갈 수 있는지** 계산해요.
- 초대 코드로 파트너를 연결하면 같이 나간 기록이 서로에게 들어가요.
- 요강 캡처를 올리면 관리자가 읽어서 등록해요. AI 키가 없어서 **무료**예요.

앱 주소: https://kimmy-628.github.io/mov-play/
폰에서 열고 **홈 화면에 추가**하면 앱처럼 쓸 수 있어요.

## 구조

| 위치 | 내용 |
|---|---|
| `web/index.html` | 앱 화면 전체 (계산 엔진 포함) |
| `web/sb.js` | Supabase 연결층: 로그인, 기록 저장, 영상·요강 캡처 파일 |
| `web/config.js` | Supabase 주소·공개 키. 배포할 때 자동으로 채워져요. 비어 있으면 체험 모드 |
| `supabase/setup.sql` | 표·권한·파일 저장소 설정 |
| `.github/workflows/pages.yml` | `main`에 올라오면 GitHub Pages로 자동 배포 |

기록은 Supabase의 `movplay_docs` 표에 들어가요. 문서마다 경로가 하나씩 있어요.

- `tourneys/…`: 대회 기록
- `rulebooks/…`: 요강 급수 규칙
- `profiles/…`: 이름·성별·초대 코드
- `data/users/<내 id>/…`: 참가비·회고·친구 목록. 나만 봐요.

누가 무엇을 보고 쓸 수 있는지는 `setup.sql`의 권한 규칙이 정해요.

## 처음 설정 (한 번만)

1. **Supabase**: 프로젝트의 **SQL Editor**에 `supabase/setup.sql`을 통째로 붙여넣은 뒤 Run 해요.
   - 새 프로젝트가 아니어도 돼요. 표·저장소·함수 이름이 모두 `movplay`로 시작해서 OWD 프로젝트와 같이 써도 겹치지 않아요. 지금은 OWD 프로젝트를 같이 써요.
2. **Supabase → Authentication → Sign In / Providers → Email**이 켜져 있는지 확인해요.
   - **Confirm email**을 끄면 가입하자마자 로그인돼요.
   - 켜 두면 메일의 확인 링크를 누른 뒤 로그인하면 돼요.
3. **Supabase → Authentication → URL Configuration**
   - Site URL: `https://kimmy-628.github.io/mov-play/`
   - 비밀번호 찾기 메일의 링크가 이 주소로 돌아와요.
   - OWD와 같은 프로젝트를 쓰면 Site URL은 OWD 주소 그대로 두고, **Redirect URLs**에 `https://kimmy-628.github.io/mov-play/**`를 더해요.
4. **GitHub 저장소 → Settings → Secrets and variables → Actions → Variables**에 아래 두 값을 넣어요.
   - `SUPABASE_URL`: `https://xxxx.supabase.co`
   - `SUPABASE_PUBLISHABLE_KEY`: `sb_publishable_…`, 공개 키예요.
   - **secret / service_role 키는 절대 넣지 마세요.**
5. **GitHub 저장소 → Settings → Pages → Source: GitHub Actions**
6. **Actions** 탭에서 "MoV-play 앱 올리기"를 다시 실행하거나, 아무 커밋이나 올려요.
7. 앱에서 가입한 다음 **설정 → 내가 관리자 하기**를 눌러요. 처음 한 번만 하면 돼요.

## 요강 읽기 (무료)

1. 사용자가 대회 화면이나 요강 페이지에서 요강 캡처를 올리면 **읽기 대기**로 들어가요.
2. 관리자는 **설정 → 요강 읽기 대기**에서 '읽기 부탁 글 복사'를 눌러요.
3. 캡처와 그 글을 Claude 채팅에 같이 올려요.
4. Claude가 준 결과(`{"tournament":…, "rules":…}`)를 '결과 붙여넣기'에 넣으면 등록돼요.
   - 등록한 대회는 '확인됨'으로 바뀌고, 모든 사용자의 급수 계산에 바로 쓰여요.
   - 캡처 원본은 이때 지워져요.

## 지키는 것

- 이 저장소는 공개예요. **코드만** 올려요. 실제 기록, 요강 캡처, 백업 파일(`*.json`)은 올리지 않아요.
- Supabase 공개 키는 원래 브라우저에 보이는 값이에요. 데이터를 지키는 것은 `setup.sql`의 권한 규칙이에요.
- 급수 계산 결과는 참고용이에요. 최종 판단은 대회 주최측이 해요.
