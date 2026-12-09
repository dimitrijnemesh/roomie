# Roomie — backend context

> **For Claude:** this is the context for the Roomie backend. Follow it. When something is marked **OPEN**, ask the lead (Дімітрій Немеш) before deciding.

## What it is
**Roomie** is a web app where students of **Lviv universities** find a roommate, like "Tinder for roommates". The team is from Lviv Polytechnic, but the app is for every university in Lviv. Students sign up with their university email and fill in a profile (habits, budget, what they're looking for). Then they swipe other students. A mutual like creates a **match**, and a match opens a **real-time chat**. The only paid feature is **«Буст»** (Boost): it shows your card higher in the feed. The MVP takes **4 weeks** and is a website only.

- The team is 2 frontend devs, 2 backend devs, and the lead, who is fullstack.
- All user-facing text is in **Ukrainian**, including error messages. Code, commits and identifiers are in English.

## Stack
- **Framework:** NestJS (TypeScript) built as a **modular monolith**, not microservices.
- **Data:** PostgreSQL with Prisma.
- **Auth:** JWT, with bcrypt for passwords.
- **Chat:** Socket.IO.
- **API docs:** Swagger at `/api/docs`.
- **Other services:** Cloudinary for photos, GitHub Actions for CI, Railway for deploy.
- **Run locally:** `docker compose up` starts the API and Postgres. Secrets go in `.env`, and `.env.example` is committed.
- **Email:** Gmail SMTP from roomie.ua@gmail.com. **OPEN:** we may switch to our own domain with Resend.

## Modules
`Auth` · `Mail` · `Profile` · `Photos` · `Feed` · `Swipes` · `Chat` · `Boost` · `Moderation`

Each module has its own folder with `*.module.ts`, `*.controller.ts`, `*.service.ts` and `dto/`. A global JWT guard protects every route except `/auth/*`.

```
request → JWT guard → controller (DTO validation) → service → Prisma → PostgreSQL → JSON
```

## Database
| Table | Fields |
|---|---|
| `users` | id, email, passwordHash, name, verified, onboarded, createdAt |
| `email_codes` | email, codeHash, expiresAt, attempts |
| `profiles` | userId, age, university, institute, course, bio, habits (JSON), looking (JSON) |
| `photos` | id, userId, url, position |
| `swipes` | fromId, toId, liked, createdAt — unique (fromId, toId) |
| `matches` | id, userAId, userBId, createdAt — unique pair |
| `messages` | id, matchId, authorId, text, createdAt, readAt |
| `boosts` | userId, plan, until |
| `reports` | id, fromId, userId, reason |
| `blocks` | fromId, userId |

## API
All requests and responses are JSON. Every route except auth needs the header `Authorization: Bearer <token>`.

### Auth (week 1)
| Endpoint | Body | Success | Errors |
|---|---|---|---|
| `POST /auth/register` | `{email, password, name}` | `201 {sent:true}` | `400 EMAIL_NOT_STUDENT`, `400 WEAK_PASSWORD`, `409 EMAIL_TAKEN` |
| `POST /auth/verify-email` | `{email, code}` | `200 {accessToken, user}` | `400 CODE_INVALID`, `400 CODE_EXPIRED`, `429 TOO_MANY_ATTEMPTS` |
| `POST /auth/resend-code` | `{email}` | `200 {sent:true}` | `429` if less than 60 s since the last code |
| `POST /auth/login` | `{email, password}` | `200 {accessToken, user}` | `401 INVALID_CREDENTIALS`, `403 EMAIL_NOT_VERIFIED` |
| `GET /auth/me` | — | `200 {id, email, name, verified, onboarded}` | `401` |
| `POST /auth/change-password` | `{currentPassword, newPassword}` | `200 {accessToken, user}` — старі токени недійсні | `400 WRONG_PASSWORD`, `400 SAME_PASSWORD`, `400 WEAK_PASSWORD` |
| `POST /auth/forgot-password` | `{email}` | завжди `200 {sent:true}`; лист з кодом лише якщо пошта є | `429` |
| `POST /auth/reset-password` | `{email, code, newPassword}` | `200 {accessToken, user}` — старі токени недійсні | `400 CODE_INVALID`, `400 CODE_EXPIRED`, `400 WEAK_PASSWORD`, `429 TOO_MANY_ATTEMPTS` |
| `PATCH /auth/me` | `{name}` | `200 {id, email, name, verified, onboarded}` | `400 INVALID_NAME` |
| `DELETE /auth/me` | `{password}` | `200 {deleted:true}` — користувач, анкета, фото (і файли), коди | `400 WRONG_PASSWORD` |

The verification code:
- has 6 digits and a purpose: `verify` (sign-up) or `reset` (forgotten password) — one can't be used for the other
- is valid for 10 minutes
- allows at most 5 attempts
- is stored only as a hash

### Later weeks
- **Profile:**
  - `GET /profile/me` returns your own profile.
  - `PUT /profile/me` takes a partial update and returns the full profile.
  - `POST /profile/me/photos` uploads a photo (multipart). Limits: at most 4 photos, each at most 5 MB.
  - `DELETE /profile/me/photos/:id` deletes a photo.
  - `GET /users/:id` returns another user's public profile. It never includes their email.
- **Feed:**
  - `GET /feed?limit=10&university=<code>` returns `{items:[{id,name,age,university,institute,course,photos,habits,compatibility,boosted}]}`.
  - It excludes yourself, people you already swiped, blocked users and incomplete profiles.
  - It sorts Boosted users first, then by `compatibility` (0–100, based on habits and budget).
- **Swipes:**
  - `POST /swipes {targetId, liked}` returns `201 {match:null}` or `{match:{id,user}}`.
  - It returns `409` if you already swiped that person.
- **Chat:**
  - `GET /matches` lists your matches with `lastMessage {text, createdAt, mine}` and `unread`, newest activity first.
  - `GET /matches/:id/messages?before=<msgId>` returns `{items, hasMore}`: 30 messages per page, oldest first (new ones at the bottom). For older messages pass `before` = id of the first item. It returns `403 NOT_YOUR_MATCH` if the match isn't yours.
  - `POST /matches/:id/messages {text}` sends a message, 1–2000 characters (fallback when the socket isn't available). Errors: `400 MESSAGE_EMPTY`, `400 MESSAGE_TOO_LONG`, `403 NOT_YOUR_MATCH`.
  - `POST /matches/:id/read` marks the other person's messages as read and returns `{read}`.
  - `DELETE /matches/:id` removes a match.
- **WebSocket:** Socket.IO on the same port as the API, one room per match.
  - Connect with `io(API_URL, {auth:{token}})` — the same JWT as REST. A bad or old token ends in `connect_error` with message `UNAUTHORIZED`.
  - After the server joins your rooms it sends `ready`; from then on the chat is live.
  - Client → server (answer comes in the acknowledgement, errors as `{error:{code,message}}`): `message:send {matchId, text}` → the message; `message:read {matchId}` → `{read}`; `typing {matchId, isTyping}` (no answer).
  - Server → client: `message:new` (message), `message:read {matchId, readerId, readAt}`, `typing {matchId, userId, isTyping}`, `match:new {matchId}`, `match:removed {matchId}` (deleted or blocked).
  - A message sent through REST also arrives as `message:new`.
- **Boost and moderation:**
  - `GET /boost` returns `{active, until}`.
  - `POST /boost {plan:"week"}` buys a Boost (test payment in the MVP).
  - `POST /reports {userId, reason: spam|fake|rude|other}` reports a user → `201 {reported:true}`. Errors: `400 CANNOT_REPORT_SELF`, `404 USER_NOT_FOUND`; at most 10 per minute.
  - `POST /blocks {userId}` blocks a user → `201 {blocked:true, removedMatchId}`: removes your match with the chat and hides you from each other's feed; neither can swipe the other. Blocking again is not an error. Errors: `400 CANNOT_BLOCK_SELF`, `404 USER_NOT_FOUND`.

## Error format (always)
```json
{"error":{"code":"EMAIL_NOT_STUDENT","message":"Потрібна студентська пошта львівського університету"}}
```

## Allowed university emails
Sign-up is open to students of any Lviv university. The allowed email domains live in **one config list** (for example `ALLOWED_EMAIL_DOMAINS` in `.env`, or a `universities` table with `code, name, emailDomain`), never hard-coded in checks. The university is set from the email domain at sign-up.

Example list (`lpnu.ua` is confirmed; the rest must be checked):

| code | University | Domain |
|---|---|---|
| `lpnu` | Львівська політехніка | `lpnu.ua` |
| `lnu` | ЛНУ ім. Франка | `lnu.edu.ua` — **check** |
| `ucu` | УКУ | `ucu.edu.ua` — **check** |

Add more by appending to the list. No code changes needed.

## Validation
The frontend uses the same rules, but the backend always checks again.

| Field | Rule | Message |
|---|---|---|
| email | trim, lowercase, domain is in the allowed list (see below), ≤254 | «Потрібна студентська пошта львівського університету» |
| password | 8–72 chars, ≥1 letter and ≥1 digit | «Мінімум 8 символів, літера і цифра» |
| name | 2–40 chars: letters, space, `’`, `-` | «Ім’я — від 2 до 40 літер» |
| code | exactly 6 digits | «Код — 6 цифр» |

## Week 1 (backend)
| | Tue | Wed | Thu | Fri |
|---|---|---|---|---|
| **BE1** | Prisma: `users`, `email_codes` | `register`: validation, bcrypt, send code | `verify-email` + `resend-code`, attempt limits | `login` + JWT, `GET /auth/me` |
| **BE2** | NestJS + docker compose, `.env.example` | Mail module + email template | Global validation pipe, error filter, CORS, rate limit | Swagger, GitHub Actions, Railway deploy |

**Week 1 is done when**, on the deployed site, a user can:
1. sign up with a university email
2. get the email and enter the code
3. land on `/app`
4. log out and log in again

## Rules
- **Branches:** one task = one branch, named after the Jira key, for example `ROOM-12-login`. Commit messages look like `ROOM-12: login endpoint`.
- **Merging:** changes go into `main` only through a PR reviewed by the lead.
- **Secrets:** never commit secrets.
- **Done means:** the code runs in Docker without errors and the endpoint is documented in Swagger.

## Open decisions (ask first)
1. Login method: password plus email code (the current plan) or code-only login.
2. Email sending: Gmail SMTP or our own domain with Resend.
3. Token storage: a Bearer token in localStorage (proposed) or httpOnly cookies.
4. The Boost price.
5. The final list of Lviv universities and their real student email domains (do outside emails reach them?).

## Як запустити
```bash
cp .env.example .env        # секрети лише в .env
docker compose up --build   # API на http://localhost:4000, Swagger на /api/docs
```
Локально без Docker для API: `docker compose up -d db`, `npx prisma migrate deploy`, `npm run start:dev`.
Поки `SMTP_USER` у `.env` порожній, код підтвердження не надсилається, а пишеться в консоль API.

API слухає порт `4000` — саме туди за замовчуванням ходить фронтенд (`npm run dev` на `3000`). Якщо у твоєму старому `.env` ще `PORT=3000`, зміни на `PORT=4000`, `CORS_ORIGIN=http://localhost:3000`, `PUBLIC_URL=http://localhost:4000`.

## Як запустити демо локально
Потрібні Docker Desktop і Node.js 22+. Усі команди — з папки `backend`, крім кроку 5.

```bash
# 1. Налаштування (один раз)
cp .env.example .env
npm ci

# 2. База й API в Docker (міграції застосовуються самі під час старту API)
docker compose up --build -d

# 3. Демо-дані: 15 студентів з анкетами й фото, метчі, лайки, Бусти
npm run seed

# 4. Перевірити, що API живий: http://localhost:4000/api/docs

# 5. Фронтенд — в іншому терміналі
cd ../frontend && npm ci && npm run dev    # http://localhost:3000
```

Вхід: **`demo@lpnu.ua` / `Roomie2026!`** (той самий пароль в усіх `demo.*`-акаунтів, наприклад `demo.taras@lpnu.ua`).

Що є після seed:
- **Стрічка** — 9 анкет із сумісністю від 0 до 100 %; Вікторія й Назар з активним Бустом стоять першими. Софії, Олени й Романа демо-акаунт не бачить: двоє шукають лише сусідку, в одного бюджет не перетинається.
- **Метчі** — Тарас і Андрій.
- **«Це метч!» одразу** — Максим, Ірина й Дмитро вже лайкнули демо-акаунт: «Так» на них відкриває вікно метчу.
- **Повідомлень поки немає** — з’являться в seed після злиття таблиць чату (KAN-73).

Повторний `npm run seed` замінює **лише демо-акаунти** (`demo@lpnu.ua` і `demo.*@…`) та їхні фото — твої тестові акаунти лишаються. На продакшені (`NODE_ENV=production`) seed не запускається без `SEED_FORCE=1`. Фото лежать у `backend/uploads`, ця папка підключена в контейнер API, тож фото, завантажені через сайт, не зникають після перезбирання образу.

Без Docker для API (наприклад, щоб бачити логи в терміналі): `docker compose up -d db`, `npx prisma migrate deploy`, `npm run seed`, `npm run start:dev`.

## Тести
Наскрізні (e2e) тести — справжні HTTP-запити до API і окрема база `roomie_test`; листи не надсилаються, коди тести читають напряму.
```bash
docker compose up -d db
docker compose exec db psql -U roomie -c "CREATE DATABASE roomie_test"   # один раз
export TEST_DATABASE_URL=postgresql://roomie:roomie@localhost:5432/roomie_test
DATABASE_URL=$TEST_DATABASE_URL npx prisma migrate deploy
npm run test:e2e
```
GitHub Actions запускає їх на кожен PR, який змінює `backend/`.

## Документація коду
HTML-документація бекенду генерується з JSDoc-коментарів у коді ([TypeDoc](https://typedoc.org)):
```bash
npm run docs        # → backend/docs/
open docs/index.html
```
- Що потрапляє: усе експортоване з `src/` (класи, функції, типи, DTO), разом із коментарями `/** … */`; головна сторінка — цей README. Тести (`*.spec.ts`) не потрапляють.
- `docs/` генерується наново щоразу й лежить у `.gitignore` — у Git не комітимо.
- Найповніше описані: `AuthService` (реєстрація, код з листа, вхід, зміна й відновлення пароля), `PhotosService` (завантаження, видалення, порядок фото), `ProfileService` (збереження анкети), `feed/compatibility` (формула сумісності), `profile/age` (розрахунок віку).
- Як писати коментарі — у `CONVENTIONS.md` у корені репозиторію, розділ «Коментарі»: англійською, пояснювати «чому», над експортованими функціями `/** … */` з `@param`, `@returns`, `@throws`.

## Що вже є
- **Auth:** `POST /auth/register`, `POST /auth/verify-email`, `POST /auth/resend-code`, `POST /auth/login`, `GET /auth/me`, `POST /auth/change-password`, `POST /auth/forgot-password`, `POST /auth/reset-password`, `PATCH /auth/me`, `DELETE /auth/me`
- **Profile:** `GET /profile/me`, `PUT /profile/me` (часткове оновлення; після повної анкети `onboarded = true`), `GET /users/:id`
- **Feed:** `GET /feed` — стрічка з фільтрами й сумісністю (25 % за кожну спільну звичку; бюджет і житло — фільтри)
- **Swipes / matches:** `POST /swipes`, `GET /matches`, `DELETE /matches/:id`
- **Boost:** `GET /boost`, `POST /boost` (тестова оплата)
- **Помилки:** завжди `{"error":{"code","message","field?"}}` — і для перевірки полів, і для 401/404/409/413/429, і коли пошта не надіслала лист (`503 MAIL_SEND_FAILED`)
- Дозволені пошти: `lpnu.ua`, `edu.lpnu.ua`, `lnu.edu.ua`, `ldufk.edu.ua`, `meduniv.lviv.ua` — список у `src/config/universities.ts`
