# Roomie — frontend

Next.js 16 (App Router) + TypeScript + Tailwind CSS 4. Деплой на Vercel.

Контекст проєкту, сторінки, API та дизайн-система — у [кореневому README](../README.md).

```bash
npm install
npm run dev     # http://localhost:3000
npm run build
npm run lint
npm test        # модульні тести (Vitest)
npm run smoke   # димовий тест — після npm run build
```

## Тести

- **Модульні (Vitest):** файли `src/**/*.test.ts` поруч із кодом, напр. `src/lib/validation.test.ts` — правила пошти, пароля, імені й підказка при опечатці в домені. Запуск: `npm test`.
- **Димовий:** `scripts/smoke.mjs` запускає зібраний сайт і перевіряє, що `/`, `/login`, `/register`, `/forgot-password` відповідають 200. Запуск: `npm run build && npm run smoke`.
- **CI:** `.github/workflows/frontend.yml` у кожному PR із змінами у `frontend/` запускає `npm ci` → lint → тести → збірку → димовий тест. PR з червоним CI не зливаємо.

## Сторінки

| Route | Що там |
|---|---|
| `/` | Лендинг: hero, «Про нас», FAQ, футер |
| `/register` | Реєстрація |
| `/verify` | Код підтвердження пошти (6 цифр, таймер повторної відправки) |
| `/login` | Вхід |
| `/app` | Заглушка застосунку |

Форми поки що без валідації і без запитів до API — місця позначені `TODO`.
Список доменів пошт вишів — `src/lib/universities.ts`.
