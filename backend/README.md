# Roomie — бекенд

API для Roomie: студенти львівських вишів шукають сусіда — анкета, свайпи, метчі, чат, «Буст».
NestJS 11 + Prisma 6 + PostgreSQL 16, Socket.IO для чату, Swagger, Jest (модульні й e2e тести).

- Живий опис API з прикладами кожної відповіді й помилки: **http://localhost:4000/api/docs** (JSON — `/api/docs-json`).
- Правила коду — `CONVENTIONS.md` у корені репозиторію.

---

## 1. Як запустити

Потрібні Docker Desktop і Node.js 22+. Команди — з папки `backend`.

```bash
cp .env.example .env          # один раз; секрети лише в .env
npm ci
docker compose up -d db       # PostgreSQL на localhost:5432
npx prisma migrate deploy     # таблиці
npm run seed                  # демо-студенти, метчі, повідомлення, Бусти
npm run start:dev             # API на http://localhost:4000
```

- **Swagger:** http://localhost:4000/api/docs — кнопка *Authorize*, встав `accessToken` з `/auth/login`.
- **Коди з листів:** поки `SMTP_USER` у `.env` порожній, листи не надсилаються, а код видно в консолі API: `SMTP не налаштовано. 761566 — твій код для Roomie → пошта`.
- **Фронтенд** ходить на `http://localhost:4000` (`NEXT_PUBLIC_API_URL`), сам працює на `http://localhost:3000`: `cd ../frontend && npm ci && npm run dev`.
- **Усе в Docker:** `docker compose up --build -d` піднімає базу й API (міграції застосовуються під час старту), потім `npm run seed`.
- Якщо у твоєму старому `.env` ще `PORT=3000`, зміни на `PORT=4000`, `CORS_ORIGIN=http://localhost:3000`, `PUBLIC_URL=http://localhost:4000`.

### Тестові акаунти після `npm run seed`

Пароль в усіх: **`Roomie2026!`**

| Пошта | Хто це |
|---|---|
| `demo@lpnu.ua` | **головний демо-акаунт** — входь ним |
| `demo.taras@lpnu.ua` | метч із демо-акаунтом, листування, 2 непрочитані |
| `demo.andrii@lnu.edu.ua` | метч із демо-акаунтом, листування прочитане |
| `demo.maksym@lpnu.ua`, `demo.iryna@lnu.edu.ua`, `demo.dmytro@ldufk.edu.ua` | уже лайкнули демо-акаунт — «Так» на них одразу дає «Це метч!» |
| `demo.viktoriia@meduniv.lviv.ua`, `demo.nazar@lpnu.ua` | активний Буст — у стрічці першими |
| `demo.sofiia@lpnu.ua`, `demo.olena@lnu.edu.ua` | метч між собою з листуванням (можна відкрити чат з двох браузерів) |
| ще 6 `demo.*` | різні виші й звички, щоб у стрічці була різна сумісність |

Що є після seed: 15 студентів із 4 вишів з повними анкетами й фото, 4 метчі з 10 повідомленнями, 5 лайків без відповіді, 2 активні Бусти й 1 прострочений.
Фото — згенеровані заглушки (кольоровий фон і силует), не фото людей.

`npm run seed` можна запускати знову: він видаляє **лише** демо-акаунти (`demo@lpnu.ua` і `demo.*@…`) разом з їхніми фото й створює наново. Твої акаунти не чіпає. На продакшені (`NODE_ENV=production`) не запускається без `SEED_FORCE=1`.

---

## 2. Загальні правила API

- Усе в JSON, крім завантаження фото (`multipart/form-data`, поле `photo`).
- Токен: `Authorization: Bearer <accessToken>`. Без токена працюють лише `/auth/register`, `/auth/verify-email`, `/auth/resend-code`, `/auth/login`, `/auth/forgot-password`, `/auth/reset-password`.
- Токен живе 7 днів (`JWT_EXPIRES_IN`). Після зміни або відновлення пароля всі старі токени стають недійсними — зберігай новий `accessToken` з відповіді.
- **Будь-яка помилка** має один формат:

  ```json
  { "error": { "code": "EMAIL_NOT_STUDENT", "message": "Потрібна студентська пошта львівського університету", "field": "email" } }
  ```
  `message` — українською, можна показувати користувачу як є. `field` є, коли помилка стосується конкретного поля форми.
- Ліміти запитів з одного IP за хвилину: усе разом — 120; реєстрація, повторний код, «забув пароль», видалення акаунта — 5; вхід, код з листа, новий пароль, зміна пароля, скарги — 10; фото й зміна імені — 20. Понад ліміт — `429 TOO_MANY_REQUESTS`. У сокеті — до 20 повідомлень за 10 с на користувача.
- Дати — ISO-рядки в UTC (`2026-12-09T15:22:16.383Z`), дата народження — `YYYY-MM-DD`.

---

## 3. Ендпоінти

🔒 — потрібен токен (без нього — `401 UNAUTHORIZED`, із поганим — `401 TOKEN_INVALID`). Повні схеми й приклад кожної помилки — у Swagger.

### Акаунт і вхід (`auth`)

| Метод і шлях | | Тіло запиту | Успіх | Помилки |
|---|---|---|---|---|
| `POST /auth/register` | | `{email, password, name}` | `201 {sent: true}` | 400 `EMAIL_NOT_STUDENT` `WEAK_PASSWORD` `INVALID_NAME` · 409 `EMAIL_TAKEN` · 429 `RESEND_TOO_SOON` · 503 `MAIL_SEND_FAILED` |
| `POST /auth/verify-email` | | `{email, code}` | `200 {accessToken, user}` | 400 `CODE_INVALID` `CODE_EXPIRED` · 429 `TOO_MANY_ATTEMPTS` |
| `POST /auth/resend-code` | | `{email}` | `200 {sent: true}` | 400 `ALREADY_VERIFIED` · 404 `USER_NOT_FOUND` · 429 `RESEND_TOO_SOON` · 503 `MAIL_SEND_FAILED` |
| `POST /auth/login` | | `{email, password}` | `200 {accessToken, user}` | 401 `INVALID_CREDENTIALS` · 403 `EMAIL_NOT_VERIFIED` → веди на `/verify` |
| `GET /auth/me` | 🔒 | — | `200 user` | 401 |
| `PATCH /auth/me` | 🔒 | `{name}` | `200 user` | 400 `INVALID_NAME` |
| `POST /auth/change-password` | 🔒 | `{currentPassword, newPassword}` | `200 {accessToken, user}` — **новий токен** | 400 `WRONG_PASSWORD` `WEAK_PASSWORD` `SAME_PASSWORD` |
| `POST /auth/forgot-password` | | `{email}` | `200 {sent: true}` — завжди, навіть якщо такої пошти немає | 400 `EMAIL_NOT_STUDENT` · 429 |
| `POST /auth/reset-password` | | `{email, code, newPassword}` | `200 {accessToken, user}` | 400 `CODE_INVALID` `CODE_EXPIRED` `WEAK_PASSWORD` · 429 `TOO_MANY_ATTEMPTS` |
| `DELETE /auth/me` | 🔒 | `{password}` | `200 {deleted: true}` — разом з анкетою, фото, метчами й листуванням | 400 `WRONG_PASSWORD` |

```json
// 200 /auth/login, /auth/verify-email
{ "accessToken": "eyJhbGciOi…", "user": { "id": "cmxgggn8q0000evgrz5627p4w", "email": "demo@lpnu.ua", "name": "Демо", "verified": true, "onboarded": true } }
```

Код з листа — 6 цифр, діє 10 хвилин, 5 спроб; новий можна попросити раз на 60 с. `onboarded: false` → веди на `/onboarding`.

### Анкета і фото (`profile`)

| Метод і шлях | | Тіло запиту | Успіх | Помилки |
|---|---|---|---|---|
| `GET /profile/me` | 🔒 | — | `200 profile` (до першого збереження — порожня, не 404) | 401 |
| `PUT /profile/me` | 🔒 | будь-яка частина анкети (див. нижче) | `200 profile` | 400 `VALIDATION_ERROR` (`field` каже, яке поле) |
| `POST /profile/me/photos` | 🔒 | `multipart/form-data`, поле `photo` | `201 [{id, url}]` — усі мої фото | 400 `PHOTO_REQUIRED` `PHOTO_INVALID` `TOO_MANY_PHOTOS` · 413 `PAYLOAD_TOO_LARGE` |
| `DELETE /profile/me/photos/:id` | 🔒 | — | `200 [{id, url}]` | 404 `PHOTO_NOT_FOUND` |
| `PUT /profile/me/photos/order` | 🔒 | `{ids: [...]}` — усі свої фото в новому порядку | `200 [{id, url}]` | 400 `INVALID_ORDER` |
| `GET /users/:id` | 🔒 | — | `200` публічна анкета (без пошти й дати народження) | 404 `USER_NOT_FOUND` |

```json
// 200 /profile/me
{
  "id": "cmxgggn8q0000evgrz5627p4w", "name": "Демо", "university": "lpnu",
  "gender": "male", "birthDate": "2007-09-01", "age": 19,
  "degree": "bachelor", "faculty": "Інститут комп’ютерних наук та інформаційних технологій",
  "specialty": "Комп’ютерні науки", "specialization": null, "course": 1,
  "bio": "Шукаю спокійного сусіда в гуртожиток.",
  "habits": { "sleep": "early", "clean": 4, "smoking": false, "guests": "rarely" },
  "looking": { "roommateGender": "any", "housing": "any", "budget": [2000, 5000], "district": "Сихів" },
  "photos": [{ "id": "cmxgggna40002evgrzyeivn69", "url": "http://localhost:4000/uploads/8bd4….webp" }],
  "onboarded": true
}
```

Поля анкети (усі необов’язкові в одному запиті — можна зберігати по кроках):

| Поле | Значення |
|---|---|
| `gender` | `male` · `female` |
| `birthDate` | `YYYY-MM-DD`, вік 16–60 (29 лютого — лише у високосний рік) |
| `degree` | `bachelor` · `master` · `phd` |
| `faculty`, `specialty` | назви зі списку свого вишу (`src/config/academics.data.json`) |
| `specialization` | освітня програма, до 120 символів; `""` — прибрати |
| `course` | бакалавр і PhD 1–4, магістр 1–2 (у ЛНМУ 1–6) |
| `bio` | до 300 символів |
| `habits` | `sleep`: `early` · `late` · `flexible`; `clean`: 1–5; `smoking`: true/false; `guests`: `never` · `rarely` · `often` |
| `looking` | `roommateGender`: `male` · `female` · `any`; `housing`: `dorm` · `flat` · `any`; `budget`: `[від, до]`, 0–100 000 грн; `district` до 60 символів |

`habits` і `looking` замінюються цілком — надсилай об’єкт повністю. `university` береться з домену пошти, його не передають.
Анкета повна (`onboarded: true`), коли є стать, дата народження, ступінь, факультет, спеціальність, курс, звички, «що шукаю» і хоча б одне фото.
Фото: JPG, PNG, WEBP або HEIF до 5 МБ, до 4 штук; сервер перетворює на WEBP до 1080×1350 і прибирає EXIF (GPS). Перше фото — головне.

### Стрічка, свайпи, метчі (`feed`, `swipes`)

| Метод і шлях | | Запит | Успіх | Помилки |
|---|---|---|---|---|
| `GET /feed` | 🔒 | `?limit=10&university=&roommateGender=&housing=&budgetFrom=&budgetTo=&course=` | `200 {items, message?}` | 400 `VALIDATION_ERROR` · 403 `PROFILE_INCOMPLETE` → `/onboarding` |
| `POST /swipes` | 🔒 | `{targetId, liked}` | `201 {match: null}` або `{match: {id, user}}` — «Це метч!» | 400 `CANNOT_SWIPE_SELF` · 403 `PROFILE_INCOMPLETE` · 404 `USER_NOT_FOUND` · 409 `ALREADY_SWIPED` |
| `GET /matches` | 🔒 | — | `200 [...]` спершу найсвіжіша активність | 401 |
| `DELETE /matches/:id` | 🔒 | — | `204` — метч і переписка видалені | 403 `NOT_YOUR_MATCH` · 404 `MATCH_NOT_FOUND` |

У стрічці: не я, не ті, кого я вже свайпнув, не заблоковані (в обидва боки), лише повні анкети, стать підходить в обидва боки, житло сумісне, бюджети перетинаються.
Порядок: спершу з активним Бустом, далі за `compatibility` — **25 % за кожну з 4 звичок, що збіглися** (`matchedHabits`). Бюджет і житло — фільтри, а не бали. Фільтри в запиті на цей раз замінюють налаштування з анкети. Порожній `items` приходить разом із `message` для показу.

```json
// 200 /feed?limit=1
{ "items": [{
  "id": "cmxgggnuz001eevgr4z96f64q", "name": "Вікторія", "university": "lnmu", "gender": "female", "age": 21,
  "degree": "master", "faculty": "Стоматологічний факультет", "specialty": "Стоматологія", "specialization": null, "course": 3,
  "bio": "Стоматологиня, люблю порядок і рослини.",
  "habits": { "sleep": "flexible", "clean": 5, "smoking": false, "guests": "rarely" },
  "looking": { "roommateGender": "any", "housing": "any", "budget": [2500, 5000] },
  "photos": [{ "id": "cmxgggnvz001gevgrjrgf8org", "url": "http://localhost:4000/uploads/d50f….webp" }],
  "compatibility": 100, "matchedHabits": ["sleep", "clean", "smoking", "guests"], "boosted": true
}] }

// 200 /matches
[{ "id": "cmxgggnw3001ievgrrbk5irdp",
   "user": { "id": "cmxgggna90003evgr5hha7j00", "name": "Тарас", "age": 20, "university": "lpnu", "photo": "http://localhost:4000/uploads/abd3….webp" },
   "createdAt": "2026-12-07T18:22:16.383Z", "lastActivityAt": "2026-12-09T18:03:16.383Z",
   "lastMessage": { "text": "Близько 16:00 підходить?", "createdAt": "2026-12-09T18:03:16.383Z", "mine": false },
   "unread": 2 }]
```

`lastMessage` — `null`, поки в чаті нічого не написали.

### Чат (`chat`)

| Метод і шлях | | Запит | Успіх | Помилки |
|---|---|---|---|---|
| `GET /matches/:id/messages` | 🔒 | `?before=<id найстарішого повідомлення>` | `200 {items, hasMore}` — по 30, нові знизу | 400 `VALIDATION_ERROR` (`before`) · 403 `NOT_YOUR_MATCH` · 404 `MATCH_NOT_FOUND` |
| `POST /matches/:id/messages` | 🔒 | `{text}`, 1–2000 символів | `201 message` (і `message:new` у сокет обом) | 400 `MESSAGE_EMPTY` `MESSAGE_TOO_LONG` · 403 `NOT_YOUR_MATCH` · 404 `MATCH_NOT_FOUND` |
| `POST /matches/:id/read` | 🔒 | — | `200 {read: 2}` — скільки позначено прочитаними | 403 `NOT_YOUR_MATCH` · 404 `MATCH_NOT_FOUND` |

```json
// 200 /matches/:id/messages
{ "items": [{ "id": "cmxgggnwa001pevgr621paxs4", "matchId": "cmxgggnw3001ievgrrbk5irdp", "authorId": "cmxgggn8q0000evgrz5627p4w",
              "text": "Привіт! Ще шукаєш сусіда в гуртожиток?", "createdAt": "2026-12-09T15:22:16.383Z", "readAt": "2026-12-09T15:23:16.383Z" }],
  "hasMore": false }
```

Моє повідомлення — коли `authorId` дорівнює моєму `id` з `/auth/me`. `readAt: null` — ще не прочитане. Старіші сторінки: `before` = `id` першого (найстарішого) повідомлення з `items`, поки `hasMore: true`.

### Модерація (`moderation`)

| Метод і шлях | | Тіло | Успіх | Помилки |
|---|---|---|---|---|
| `POST /reports` | 🔒 | `{userId, reason}`, `reason`: `spam` · `fake` · `rude` · `other` | `201 {reported: true}` | 400 `CANNOT_REPORT_SELF` `VALIDATION_ERROR` · 404 `USER_NOT_FOUND` · 429 (понад 10/хв) |
| `POST /blocks` | 🔒 | `{userId}` | `201 {blocked: true, removedMatchId}` | 400 `CANNOT_BLOCK_SELF` · 404 `USER_NOT_FOUND` |

Блок прибирає метч разом із перепискою (обидва отримують `match:removed`), ховає обох одне від одного в стрічці, свайпнути заблокованого не можна. `removedMatchId` — `null`, якщо метчу не було. Повторний блок — не помилка. Скарга сама по собі не блокує.

### Буст (`boost`)

| Метод і шлях | | Тіло | Успіх | Помилки |
|---|---|---|---|---|
| `GET /boost` | 🔒 | — | `200 {active: false, until: null, price: 99}` | 401 |
| `POST /boost` | 🔒 | `{plan: "week"}` | `200 {active: true, until, price}` | 400 `VALIDATION_ERROR` (`plan`) · 403 `PROFILE_INCOMPLETE` |

Тестова оплата — гроші не списуються. `week` — 7 днів; якщо Буст ще діє, продовжується від поточного кінця. `price` — з `BOOST_PRICE_UAH`; `null`, якщо змінна порожня.

---

## 4. WebSocket (чат у реальному часі)

Socket.IO на тому ж порту, що й API. Вхід тим самим JWT:

```ts
import { io } from "socket.io-client";
const socket = io(API_URL, { auth: { token } });
socket.on("connect_error", (e) => { /* e.message === "UNAUTHORIZED" — токена немає або він недійсний: на /login */ });
socket.on("ready", ({ userId }) => { /* кімнати всіх моїх чатів підключені — з цього моменту нічого не загубиться */ });
```

`ready` приходить одразу після підключення, коли сервер додав сокет у кімнати всіх метчів користувача. Нові метчі додаються самі, без перепідключення. Після `ready` варто перечитати `GET /matches`, щоб підтягнути те, що прийшло, поки сокета не було.

**Клієнт → сервер** (відповідь приходить в ack у тому самому форматі, що й REST):

| Подія | Дані | Ack при успіху | Ack при помилці `{error: {code, message}}` |
|---|---|---|---|
| `message:send` | `{matchId, text}` | повідомлення (як у REST) | `MESSAGE_EMPTY`, `MESSAGE_TOO_LONG`, `NOT_YOUR_MATCH`, `MATCH_NOT_FOUND`, `VALIDATION_ERROR` (немає `matchId`), `TOO_MANY_REQUESTS` (понад 20 за 10 с) |
| `message:read` | `{matchId}` | `{read: 2}` | `NOT_YOUR_MATCH`, `MATCH_NOT_FOUND`, `VALIDATION_ERROR` |
| `typing` | `{matchId, isTyping}` | без ack | — |

```ts
const reply = await socket.timeout(5000).emitWithAck("message:send", { matchId, text: "Привіт!" });
if ("error" in reply) showError(reply.error.message);
```

**Сервер → клієнт:**

| Подія | Дані | Коли |
|---|---|---|
| `ready` | `{userId}` | сокет підключений до всіх моїх чатів |
| `message:new` | `{id, matchId, authorId, text, createdAt, readAt}` | нове повідомлення в моєму чаті — і моє теж (надіслане з сокета чи REST, з будь-якої вкладки) |
| `message:read` | `{matchId, readerId, readAt}` | хтось прочитав повідомлення; якщо `readerId` не я — мої повідомлення до `readAt` прочитані |
| `typing` | `{matchId, userId, isTyping}` | співрозмовник друкує / перестав |
| `match:new` | `{matchId}` | новий метч (обом) |
| `match:removed` | `{matchId}` | метч прибрали або заблокували (обом) — закрий чат |

---

## 5. Коди помилок

| Код | HTTP | Що означає |
|---|---|---|
| `VALIDATION_ERROR` | 400 | поле не пройшло перевірку; `field` каже яке |
| `EMAIL_NOT_STUDENT` | 400 | пошта не з дозволених доменів (`lpnu.ua`, `edu.lpnu.ua`, `lnu.edu.ua`, `ldufk.edu.ua`, `meduniv.lviv.ua`) |
| `WEAK_PASSWORD` | 400 | пароль не 8–72 символи або без літери, цифри й спецсимволу |
| `INVALID_NAME` | 400 | ім’я не 2–40 літер (можна пробіл, `’`, `-`) |
| `CODE_INVALID` | 400 | код не 6 цифр або неправильний |
| `CODE_EXPIRED` | 400 | код старший за 10 хвилин — попроси новий |
| `ALREADY_VERIFIED` | 400 | пошта вже підтверджена — на вхід |
| `WRONG_PASSWORD` | 400 | пароль неправильний (зміна пароля, видалення акаунта) |
| `SAME_PASSWORD` | 400 | новий пароль такий самий, як старий |
| `PHOTO_REQUIRED` · `PHOTO_INVALID` · `TOO_MANY_PHOTOS` | 400 | немає файлу · не картинка · вже 4 фото |
| `INVALID_ORDER` | 400 | у новому порядку не всі свої фото або є повтори |
| `CANNOT_SWIPE_SELF` · `CANNOT_REPORT_SELF` · `CANNOT_BLOCK_SELF` | 400 | дія над собою |
| `MESSAGE_EMPTY` · `MESSAGE_TOO_LONG` | 400 | порожнє повідомлення · довше за 2000 символів |
| `UNAUTHORIZED` | 401 | немає токена |
| `TOKEN_INVALID` | 401 | токен зіпсований, прострочений або старий після зміни пароля — на `/login` |
| `INVALID_CREDENTIALS` | 401 | неправильна пошта або пароль (одна помилка для обох) |
| `EMAIL_NOT_VERIFIED` | 403 | пошта не підтверджена — на `/verify` |
| `PROFILE_INCOMPLETE` | 403 | анкета неповна — на `/onboarding` |
| `NOT_YOUR_MATCH` | 403 | чужий метч |
| `USER_NOT_FOUND` · `MATCH_NOT_FOUND` · `PHOTO_NOT_FOUND` | 404 | немає такого (або прихований: неповна анкета, блок) |
| `EMAIL_TAKEN` | 409 | пошта вже зареєстрована — на вхід |
| `ALREADY_SWIPED` | 409 | цю людину вже свайпнули |
| `PAYLOAD_TOO_LARGE` | 413 | фото більше 5 МБ або завеликий запит |
| `RESEND_TOO_SOON` | 429 | новий код — не частіше ніж раз на 60 с |
| `TOO_MANY_ATTEMPTS` | 429 | 5 неправильних кодів — попроси новий |
| `TOO_MANY_REQUESTS` | 429 | забагато запитів (ліміти — розділ 2) |
| `MAIL_SEND_FAILED` | 503 | лист не надіслано — можна одразу спробувати ще раз |
| `INTERNAL_ERROR` | 500 | непередбачена помилка сервера |

---

## 6. Змінні оточення (`.env`)

| Змінна | Приклад | Навіщо |
|---|---|---|
| `PORT` | `4000` | порт API і сокета |
| `CORS_ORIGIN` | `http://localhost:3000` | адреси фронтенду через кому; без значення — будь-яка |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | `roomie` | для контейнера бази в `docker compose` |
| `DATABASE_URL` | `postgresql://roomie:roomie@localhost:5432/roomie?schema=public` | підключення Prisma |
| `JWT_SECRET` | довгий випадковий рядок | підпис токенів; на продакшені — обов’язково свій |
| `JWT_EXPIRES_IN` | `7d` | скільки живе токен |
| `SMTP_HOST`, `SMTP_PORT` | `smtp.gmail.com`, `465` | поштовий сервер |
| `SMTP_USER`, `SMTP_PASS` | пошта і app password Gmail | порожній `SMTP_USER` — коди пишуться в консоль |
| `MAIL_FROM` | `"Roomie <roomie.ua@gmail.com>"` | від кого листи |
| `BOOST_PRICE_UAH` | `99` | ціна тижня Бусту; порожньо — `price: null` |
| `TRUST_PROXY` | `1` на Railway | щоб ліміти бачили IP студента, а не проксі |
| `UPLOAD_DIR` | `uploads` | куди зберігаються фото |
| `PUBLIC_URL` | `http://localhost:4000` | з нього будуються посилання на фото |
| `NODE_ENV`, `SEED_FORCE` | `production`, `1` | seed на продакшені — лише з `SEED_FORCE=1` |

Тести самі підставляють тестову базу (`TEST_DATABASE_URL`), порожні SMTP і ціну Бусту — див. `test/setup-env.ts`.

---

## 7. Що змінилось у цьому PR (KAN-109)

- **`npm run seed`** — демо-дані: 15 студентів, метчі з листуванням (у чаті з Тарасом 2 непрочитані), лайки, Бусти. Тестові акаунти — розділ 1.
- **Сокет:** `message:send` обмежений — 20 повідомлень за 10 с на користувача; понад ліміт ack `{error: {code: "TOO_MANY_REQUESTS"}}`. Варто показати `message` і не очищати поле вводу.
- **`DELETE /matches/:id`:** якщо обидва прибирають метч одночасно, другий отримує `404 MATCH_NOT_FOUND`, а не 500.
- **Помилки пошти й гонок** тепер теж у форматі `{error}` (`503 MAIL_SEND_FAILED` тощо).
- **`BOOST_PRICE_UAH=99`** у `.env.example` — `GET /boost` повертає `price: 99`.
- **Swagger:** у кожного ендпоінта є приклад для кожної помилки; тест перевіряє, що приклади збігаються з реальними відповідями.
- Індекс для стрічки (виш, стать, курс). Нових полів чи ендпоінтів для фронтенду немає.

---

## 8. Прийняті рішення

| Питання | Рішення |
|---|---|
| Вхід | пошта + пароль, пошта підтверджується 6-значним кодом |
| Листи | Gmail SMTP |
| Токен | `Authorization: Bearer`, на фронтенді в `localStorage` |
| Виші | 5 доменів: `lpnu.ua`, `edu.lpnu.ua` (Політехніка), `lnu.edu.ua` (ЛНУ), `ldufk.edu.ua` (ЛДУФК), `meduniv.lviv.ua` (ЛНМУ) — `src/config/universities.ts` |
| Сумісність | 25 % за кожну з 4 звичок; бюджет і житло — фільтри |
| Ціна Бусту | `BOOST_PRICE_UAH`, у прикладі 99 грн за тиждень; оплата тестова |
| Фото | локально в `UPLOAD_DIR` |

---

## 9. Тести

```bash
npm run lint && npm run build && npm test     # лінтер, збірка, модульні тести
```
e2e — справжні HTTP-запити й сокети до API та окрема база `roomie_test`:
```bash
docker compose up -d db
docker compose exec db psql -U roomie -c "CREATE DATABASE roomie_test"   # один раз
export TEST_DATABASE_URL=postgresql://roomie:roomie@localhost:5432/roomie_test
DATABASE_URL=$TEST_DATABASE_URL npx prisma migrate deploy
npm run test:e2e
```
GitHub Actions запускає все це на кожен PR, який змінює `backend/`.

## 10. Документація коду

`npm run docs` генерує HTML-документацію з JSDoc-коментарів у `backend/docs/` (у Git не комітимо), відкрий `docs/index.html`. Як писати коментарі — `CONVENTIONS.md`, розділ «Коментарі».
