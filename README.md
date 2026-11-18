# ion-concentration-app-backend

Бэкенд для лабораторных по РИП. Тема — растворы электролитов (кислоты, щёлочи, соли):
их можно листать лентой, добавлять и публиковать, искать по молярной концентрации,
ставить лайки и удалять.

В этой ветке (ЛР4) только веб-сервис, без интерфейса: **REST API** на **NestJS** с JSON,
**PostgreSQL** (через **TypeORM**) — основное хранилище, **MinIO** — для фото и видео,
**Redis** — хранилище сессий (аутентификация по куке `sessionId`), **Swagger** — описание API.
Страницы на шаблонах (ЛР1–2) остались в ветках `lab1-solutions-design` и
`lab2-solutions-database`.

## Запуск

```bash
npm install
cp .env.example .env                           # параметры подключения
docker compose up -d postgres adminer minio redis   # БД, админка, хранилище файлов и сессий
npm run migrate                                # создать таблицы (один раз)
npm run start:dev
```

Приложение поднимется на `http://localhost:3000`, API — `/api/...`.
Adminer — на `http://localhost:8081`, консоль MinIO — на `http://localhost:9001`,
Swagger — на `http://localhost:3000/api/docs`.

Бакет `solution-assets` в MinIO должен существовать и быть открыт на чтение
(anonymous access: readonly), иначе картинки и видео по ссылкам не откроются.

Тестовые данные — `scripts/seed.sql` (вставить через Adminer или `psql`). Скрипт сначала
очищает таблицы, поэтому повторный запуск безопасен. В нём 4 пользователя (`student`,
`anna`, `boris`, `olga`, у всех пароль `demo123`, в БД лежат хеши), 8 растворов во всех статусах
и лайки от разных пользователей.

## Что где лежит

- `src/solutions/` — растворы: контроллер API, сервис, entity, DTO
- `src/solutions/dto/` — входные DTO с валидацией и сериализатор ответа (`solution-response.dto.ts`)
- `src/solutions/solution-media.service.ts` — загрузка файлов в MinIO
- `src/users/` — пользователи: регистрация, вход и выход (`auth.controller.ts`, `auth.service.ts`), хеширование пароля
- `src/auth/` — сессии в Redis через Lua-скрипты (`session.scripts.ts`, `session.service.ts`), guard'ы (`session.guard.ts`), декоратор `@CurrentUser()`
- `scripts/migrate.ts` — создаёт таблицы по entity, `scripts/seed.sql` — тестовые данные
- `docker-compose.yml` — PostgreSQL, Adminer, MinIO и Redis

## Аутентификация и сессии

Используются сессии в Redis и кука, как в методических указаниях (без ролей: в системе
гость и создатель).

1. `POST /api/auth/login` проверяет логин и пароль (хеш scrypt, сравнение через `timingSafeEqual`).
2. Если данные верны, сервер создаёт в Redis сессию через **Lua-скрипт**
   ([`src/auth/session.scripts.ts`](src/auth/session.scripts.ts)): хеш `session:<uuid>` с полями
   `id` и `username`. В сессии хранится только пользователь (id для проверки прав и логин),
   время в значение не пишется. Скрипт выполняется в Redis атомарно: `HSET` и `EXPIRE` идут
   одной операцией, поэтому сессия не может остаться без срока жизни. Срок отсчитывает TTL ключа
   (`SESSION_TTL_SECONDS`, по умолчанию 1200 с, то есть 20 минут), по истечении ключ удаляется.
   Затем сервер устанавливает куку `sessionId` (`HttpOnly`, `SameSite=Lax`).
3. Браузер или Postman отправляет куку с каждым запросом, guard читает сессию из Redis (Lua-скрипт с `HMGET`) и кладёт
   пользователя в запрос. Из него берутся создатель нового раствора, владелец при публикации
   и удалении, автор лайка и признаки `isLiked` / `isCreator`.
4. `POST /api/auth/logout` удаляет ключ из Redis (Lua-скрипт с `DEL`) и очищает куку, после этого старая кука
   даёт `401`.

Два guard'а в [`src/auth/session.guard.ts`](src/auth/session.guard.ts):

- `SessionGuard` — сессия обязательна, иначе `401`. Стоит на методах создателя.
- `OptionalSessionGuard` — читает сессию, если она есть, и никогда не отказывает. Стоит на
  публичных `GET`: гость получает `isLiked = 0` и `isCreator = 0`, авторизованный — настоящие
  значения. Невалидная или просроченная кука для этих методов ничего не ломает.

Посмотреть сессии в Redis:

```bash
docker exec solutions_redis redis-cli --scan --pattern 'session:*'
docker exec solutions_redis redis-cli hgetall session:<uuid>
docker exec solutions_redis redis-cli ttl session:<uuid>
```

Логины всех активных сессий одним Lua-запросом:

```bash
docker exec solutions_redis redis-cli EVAL "local out = {} for _, key in ipairs(redis.call('KEYS', 'session:*')) do table.insert(out, key .. ' -> ' .. redis.call('HGET', key, 'username')) end return out" 0
```

## Ошибки

Тело ошибки пустое, клиенту достаточно кода (глобальный фильтр
[`src/common/status-only.filter.ts`](src/common/status-only.filter.ts)): `400` — неверные
данные, `401` — нет сессии или неверный пароль, `403` — чужой раствор, `404` — не найдено,
`409` — конфликт состояния. Набор полей в JSON-ответах всегда один и тот же, пустые значения
приходят как `null` или пустая строка.

## Swagger

Документация доступна на `http://localhost:3000/api/docs` (JSON — `/api/docs-json`). У каждого
метода есть описание и ответы. Методы создателя помечены замком: сначала выполните
`POST /api/auth/login` — браузер сохранит куку `sessionId` и будет отправлять её сам. Без
входа в Swagger работают только чтение (список и лента), регистрация и вход.

## REST API

Все адреса начинаются с `/api`. Колонка «Доступ»: гость — без сессии, создатель — нужна кука `sessionId`. Данные — JSON, кроме создания раствора
(`multipart/form-data`). Системные поля (id, статус, создатель, даты) с клиента не
принимаются: лишнее поле в теле запроса даёт `400`. Раствор в статусе `deleted` клиенту
не отдаётся.

### Домен растворов

| № | Метод | URL | Доступ | Описание | Входные данные | Выходные данные |
|---|---|---|---|---|---|---|
| 1 | GET | `/api/solutions` | гость | Список опубликованных растворов с фильтром по молярной концентрации | query: `min?: number`, `max?: number` (оба необязательные, ≥ 0) | `200`, массив растворов (поля ниже); для создателя заполнены `isCreator` и `isLiked` |
| 2 | GET | `/api/solutions/feed` и `/api/solutions/feed/:id` | гость | Лента опубликованных. Без `id` — первый раствор. С `id` — этот раствор, а с `next=true` — следующий за ним (после последнего снова первый) | path: `id?: number`; query: `next?: boolean` | `200`, один раствор; `404`, если раствор не найден или не опубликован |
| 3 | GET | `/api/solutions/draft` | создатель | Черновик текущего пользователя (не больше одного, `id` не указывается) | — | `200`, черновик; `401` — нет сессии; `404`, если черновика нет |
| 4 | POST | `/api/solutions` | создатель | Создание черновика с файлами. Файлы уходят в MinIO под сгенерированными латинскими именами, в БД сохраняются только ключи | `multipart/form-data`: `substanceName: string` (1–70 символов), `image: file` (jpeg, png, webp, gif), `video: file` (mp4, mov, webm) | `201`, созданный раствор; `400` — нет файла, неверный тип или поле; `401` — нет сессии; `409` — черновик у пользователя уже есть |
| 5 | PUT | `/api/solutions/:id/publish` | создатель | Публикация черновика: смена статуса `draft` → `published` и заполнение полей | path: `id: number`; JSON: `description: string` (≤ 500), `molarConcentration: number` (0–99.999, до 3 знаков), `ph: number` (0–14, до 2 знаков) | `200`, опубликованный раствор; `401` — нет сессии; `403` — чужой раствор; `404` — не найден или удалён; `409` — раствор не черновик |
| 6 | DELETE | `/api/solutions/:id` | создатель | Мягкое удаление (статус `deleted`), только своих растворов | path: `id: number` | `204`, без тела; `401` — нет сессии; `403` — чужой; `404` — не найден или уже удалён |
| 7 | POST | `/api/solutions/:id/like` | создатель | Поставить или отменить лайк от текущего пользователя. Повторный запрос ничего не меняет | path: `id: number`; JSON: `value: 0 \| 1` (`1` — поставить, `0` — отменить) | `200`, раствор с обновлённым `likesCount`; `401` — нет сессии; `404` — раствор не опубликован |

Раствор в ответах (`SolutionResponseDto`):

| Поле | Тип | Описание |
|---|---|---|
| `id` | number | идентификатор |
| `substanceName` | string | название вещества |
| `description` | string | описание (у черновика пустая строка) |
| `molarConcentration` | number \| null | молярная концентрация, моль/л |
| `ph` | number \| null | водородный показатель |
| `imageUrl`, `videoUrl` | string \| null | ссылки на файлы в MinIO (`null`, если ключ в БД пуст) |
| `likesCount` | number | число лайков |
| `isLiked` | 0 \| 1 | текущий пользователь поставил лайк (для гостя всегда `0`) |
| `isCreator` | 0 \| 1 | текущий пользователь — создатель раствора (для гостя всегда `0`) |

Статус раствора есть только в БД, в ответах API его нет. Статусы нельзя менять с любого на любой: `draft` → `published` или `deleted`,
`published` → `deleted`, из `deleted` переходов нет (таблица `ALLOWED_TRANSITIONS` в
`src/solutions/solutions.service.ts`). Вернуть раствор в черновик нельзя.

### Домен пользователей

| № | Метод | URL | Доступ | Описание | Входные данные | Выходные данные |
|---|---|---|---|---|---|---|
| 8 | POST | `/api/users` | гость | Регистрация. Пароль хранится в виде `соль:хеш` (scrypt) | JSON: `username: string` (3–50), `password: string` (6–72) | `201`, `{ id, username }`; `409` — логин занят; `400` — неверные поля |
| 9 | POST | `/api/auth/login` | гость | Аутентификация: создаёт сессию в Redis и ставит куку `sessionId` | JSON: `username: string`, `password: string` | `200`, `{ id, username }` и `Set-Cookie: sessionId`; `401` — неверный логин или пароль |
| 10 | POST | `/api/auth/logout` | любой | Деавторизация: удаляет сессию из Redis и очищает куку | — | `204`, без тела |

## База данных

Три таблицы (ER-диаграмма и диаграмма классов — в StarUML). Каскадного удаления нет.

**`solutions`** — растворы

| Колонка | Тип | Описание |
|---|---|---|
| `solution_id` | integer, PK | идентификатор |
| `name` | varchar(70) | название вещества |
| `molar_concentration` | numeric(5,3), null | молярная концентрация, моль/л (заполняется при публикации) |
| `ph` | numeric(4,2), null | водородный показатель (заполняется при публикации) |
| `description` | varchar(500), null | краткое описание |
| `image` | varchar(255) | ключ изображения в MinIO |
| `video` | varchar(255) | ключ видео в MinIO |
| `status` | varchar(10) | `draft` / `published` / `deleted` |
| `created_at` | timestamp | дата создания |
| `published_at` | timestamp, null | дата публикации |
| `creator_id` | integer, FK → `users.user_id` | создатель |

**`users`** — пользователи

| Колонка | Тип | Описание |
|---|---|---|
| `user_id` | integer, PK | идентификатор |
| `username` | varchar(50), unique | логин |
| `password` | varchar(255) | хеш пароля |

**`likes`** — лайки (связь «многие ко многим» между пользователями и растворами)

| Колонка | Тип | Описание |
|---|---|---|
| `like_id` | integer, PK | идентификатор |
| `user_id` | integer, FK → `users.user_id` | кто поставил |
| `solution_id` | integer, FK → `solutions.solution_id` | какому раствору |

У каждого пользователя не больше одного раствора в статусе `draft`.

## MinIO

Бакет `solution-assets` (порт 9000, консоль — 9001). Адрес для ссылок задаётся
переменной `MEDIA_BASE_URL`, параметры подключения — переменными `MINIO_*`
(значения по умолчанию совпадают с `docker-compose.yml`, см. `.env.example`). Имена
загруженных файлов генерируются на латинице: `solution-image-<uuid>.<расширение>` и
`solution-video-<uuid>.<расширение>`.
