# Лайм-нагляд · Тернопільська область

Регіональний вебдашборд епідеміологічного нагляду за хворобою Лайма. Інтерфейс, компоненти, маршрути, графіки, карти й дизайн-система перенесені з `ternopil-tick-watch`; цей репозиторій розгортається окремо як Cloudflare Worker `lyme-disease-dashboard`.

## Стек
React 19 · TypeScript · Vite · TanStack Start/Router · Tailwind CSS v4 · Recharts · Leaflet · Cloudflare Workers/Nitro.

## Розділи
1. **Випадки** — фільтри за роком, районом, громадою, місяцем і віком; огляд, помісячна динаміка, карта громад, вікова й лабораторна структура, таблиця громад і прогноз.
2. **Захворюваність** — багаторічна динаміка України й області, рівні на 100 тис. населення та показники дослідження кліщів.
3. **Індикаторні показники** — абсолютні значення, структура, динаміка та комбіноване представлення з перевіркою знаменників.
4. **Активність кліщів** — сезонна динаміка й карта біотопів з вуличною/супутниковою підкладкою, зведенням за громадами та експортом.
5. **Присмоктування кліщів** — річний тренд і сезонний профіль за місяцями.

## Дані та конфіденційність
Дані завантажуються серверними функціями з опублікованих Google Sheets. У браузер передаються лише дозволені знеособлені поля; ПІБ, адреси, дати народження, ідентифікатори випадків і точні координати проживання не повинні потрапляти до клієнтських відповідей.

## Локальний запуск
Потрібні Bun і Node.js 22+.
```bash
bun install --frozen-lockfile
bun run dev
bun run test
bun run build
```

## Налаштування Cloudflare Workers Builds

Цей застосунок призначений для **Cloudflare Workers**, а не для Cloudflare Pages Static Assets. Налаштування Git/CI зберігаються в Cloudflare, окремо від `wrangler.toml`.

У Workers & Pages → потрібний Worker → Settings → Build перевірте:
- Repository: `TarasB88/Lyme_disease`
- Production branch: `main`
- Root directory: `/` (корінь репозиторію; не `public`, `src` чи інша підпапка)
- Build command: `bun run build`
- Deploy command: `bun run deploy`

Скрипт `build` спочатку запускає `scripts/cloudflare-preflight.sh`. У логах має з'явитися рядок `[cloudflare-preflight] package: lyme-disease-dashboard`. Якщо його немає, Cloudflare збирає не цей корінь/manifest або не актуальну гілку.

Wrangler використовує Nitro Worker `.output/server/index.mjs` і статичні ресурси з `.output/public`.
```bash
bun install --frozen-lockfile
bun run build
bun run deploy
```
Перед публікацією перевірте Cloudflare-акаунт і Worker. GitHub Actions запускає тести й збірку, але не публікує Worker автоматично.

## Розробник
Burda Taras · [LinkedIn](https://www.linkedin.com/in/taras-burda-410401318) · [burdataras@gmail.com](mailto:burdataras@gmail.com)
