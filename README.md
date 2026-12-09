# NewFastPizza — Pizza-Analysis-System

Интеллектуальная веб-платформа для анализа операционных метрик доставки, формирования отчётности, маршрутизации курьеров по графу дорог с учётом пробок и очередей, а также стратегической оптимизации сети филиалов с помощью машинного обучения.

---

## Основные возможности

* **Аналитика и KPI (`/dashboard`):** сводные показатели (число заказов, доставлено/отменено, `cancel_rate`, среднее/медиана/90-й перцентиль времени доставки), графики динамики по часам/дням/неделям (`Chart.js`), распределение нагрузки филиалов и оперативное управление очередями на кухне.
* **Рекомендации курьеру (`/map/driver`):** подбор оптимального филиала по алгоритму Дейкстры (`FastRoutingService` поверх индекса `BallTree` и `GraphSnapshot`) с учётом времени езды по реальному графу автодорог Нижнего Новгорода и текущей очереди заказов (`score = travel_time_minutes - queue * 2`), плюс интерактивная HTML-карта маршрута (`Folium`).
* **Зоны спроса K-Means (`/map/branches`):** кластеризация доставленных заказов за выбранный период, расчёт расстояний до действующих филиалов, вердикты (*«Открыть филиал»*, *«Закрыть филиал»*, *«Филиал рентабелен»*, *«Спрос низкий»*) и тепловая карта спроса (`HeatMap`).
* **Конструктор отчётов и экспорт CSV (`/reports`):** системные и пользовательские шаблоны, гибкий ad-hoc конструктор метрик, группировок и фильтров, предпросмотр таблицы и потоковый экспорт в CSV (`UTF-8 BOM`, разделители `;` для Excel RU и `,` по RFC 4180).
* **Администрирование (`/admin/users`, `/admin/graph`):** управление пользователями и ролями (RBAC) с защитой последнего администратора и привязкой курьеров, обновление весов пробок (CSV/JSON), загрузка графа (GraphML / node-link JSON) и горячая перезагрузка без простоя.
* **Интерфейс:** корпоративный SPA на Vue 3 + Tailwind CSS с **переключением светлой/тёмной темы** и **адаптивной вёрсткой для мобильных устройств** (выдвижное меню-шторка, адаптивные сетки, таблицы и карты).

---

## Технологический стек

* **Backend:** Python 3.12, FastAPI, Pydantic v2 (`pydantic-settings`), SQLAlchemy 2.0, Alembic, PyJWT, `bcrypt`.
* **ML и графы:** `scikit-learn` (K-Means, `BallTree`), `pandas`, `numpy`, `networkx`, `osmnx`, `folium`.
* **База данных:** PostgreSQL 16 (в модульных тестах — SQLite in-memory).
* **Frontend:** Vue 3 (`<script setup>`), TypeScript, Vite, Pinia, Vue Router, Tailwind CSS, Chart.js, Lucide Icons.
* **Инфраструктура и CI/CD:** Docker, Docker Compose, Nginx (`1.27-alpine`), GitHub Actions (`ci.yml`, `deploy-test.yml`), `ruff`, `pytest`.

---

## Команда и распределение ответственности

| Участник | Роль | Ключевые модули | Подробнее |
|---|---|---|---|
| **Ахметов Д.Д.** | Team Lead / ML-инженер | ML-ядро (`KMeansAnalyzer`, `RoutingService`), генератор данных, карты `Folium` | [docs/classes-by-author.md](docs/classes-by-author.md) |
| **Зюзин Н.М.** | Backend-разработчик / DevOps | FastAPI API, ORM, репозитории, сервисы, `FastRoutingService`, `GraphRegistry`, Docker, CI/CD | [docs/classes-by-author.md](docs/classes-by-author.md) |
| **Климов М.Д.** | Frontend-разработчик / QA | SPA на Vue 3 + TypeScript, UI/UX, тёмная тема и адаптив, QA-тесты ML-пайплайна | [docs/classes-by-author.md](docs/classes-by-author.md) |

---

## Структура репозитория

```text
Pizza-Analysis-System/
├── .github/workflows/        # CI (ci.yml) и автодеплой на тестовый VPS (deploy-test.yml)
├── backend/                  # REST API на FastAPI (Python 3.12)
│   ├── alembic/              # Миграции схемы БД (0001, 0002)
│   ├── app/
│   │   ├── api/v1/           # Эндпоинты: auth, stats, reports, recommendations, branches, admin, health
│   │   ├── core/             # Settings, JWT/bcrypt (security.py), GraphRegistry/GraphSnapshot
│   │   ├── db/               # SQLAlchemy 2.0 модели, UTCDateTime, сессия БД
│   │   ├── ml/               # Ядро K-Means, RoutingService (Дейкстра), генератор, карты Folium
│   │   ├── repositories/     # Паттерн Repository (User, Branch, Driver, Order, ReportTemplate)
│   │   ├── schemas/          # Pydantic-схемы запросов и ответов
│   │   ├── scripts/          # Идемпотентный скрипт наполнения БД демо-данными (seed.py)
│   │   └── services/         # Сервисы бизнес-логики и адаптеры поверх ML-ядра
│   ├── docker/entrypoint.sh  # Автоприменение миграций Alembic и seed при старте контейнера
│   ├── tests/                # 11 тестовых модулей Pytest (181 тест)
│   ├── Dockerfile            # Production-образ backend API
│   ├── requirements.txt      # Зафиксированные production-зависимости
│   ├── requirements-dev.txt  # Зависимости разработки (pytest, ruff)
│   └── README.md             # Спецификация всех эндпоинтов REST API v1
├── frontend/                 # Клиентское SPA-приложение (Vue 3 + TypeScript + Vite)
│   ├── src/
│   │   ├── api/              # API-клиент с Bearer-авторизацией (client.ts)
│   │   ├── layouts/          # AppLayout с адаптивным меню, переключением темы и ролей
│   │   ├── router/           # Vue Router с RBAC-гвардами
│   │   ├── stores/           # Pinia-хранилища auth.ts и theme.ts
│   │   ├── types/            # TypeScript DTO-контракты
│   │   └── views/            # Login, Dashboard, DriverMap, BranchesMap, Reports, AdminUsers, AdminGraph
│   ├── Dockerfile            # Multi-stage сборка Vite + Nginx runtime
│   ├── nginx.conf            # Проксирование /api/ в backend (лимит загрузки графа 100 МБ)
│   ├── tailwind.config.js    # Tailwind CSS с darkMode: 'class'
│   └── package.json
├── data/                     # Локальные датасеты и кэш графа дорог (nn_graph.pkl)
├── docs/                     # Документация проекта, ER-диаграмма, описание классов и тестов
├── scripts/smoke-test.sh     # Smoke-проверка готовности /api/v1/health/ready при деплое
├── docker-compose.yml        # Единый стек: postgres + backend + frontend
├── .env.example              # Шаблон переменных окружения
└── pyproject.toml            # Конфигурация Ruff и Pytest
```

---

## Требования к окружению

* **Для запуска в Docker (рекомендуется):** Docker Engine + Docker Compose plugin (`docker compose`).
* **Для локальной разработки без Docker:**
  * **Python 3.12** (строго 3.12 для совместимости с зафиксированными версиями `pandas` / `scikit-learn` / `osmnx`);
  * **Node.js 18+** (в Docker используется `node:22-alpine`) и `npm`;
  * **PostgreSQL 16**.

---

## Запуск полного стека через Docker Compose

1. Создайте файл `.env` из шаблона и задайте секреты (`POSTGRES_PASSWORD`, `JWT_SECRET_KEY`, `FIRST_ADMIN_PASSWORD`, `CORS_ORIGINS`):

```bash
cp .env.example .env
nano .env
```

2. Соберите и запустите все три контейнера (`postgres`, `backend`, `frontend`):

```bash
docker compose --env-file .env up --detach --build
```

При первом старте контейнер `backend` автоматически применит миграции Alembic и заполнит БД стартовыми данными (`7` филиалов, `20` курьеров, синтетические заказы и системные шаблоны отчётов).

3. Проверьте готовность:

```bash
sh scripts/smoke-test.sh
```

* **Веб-интерфейс (Nginx + Vue 3):** `http://localhost:8080` (или порт `FRONTEND_PORT` из `.env`, API проксируется по `/api/`).
* **Backend API напрямую (localhost):** `http://127.0.0.1:8000` (`Swagger UI` — `/docs`, `Health Ready` — `/api/v1/health/ready`).

> **Дорожный граф для маршрутизации:** если в `.env` заданы `LOAD_GRAPH_ON_STARTUP=true` и `GRAPH_DOWNLOAD_IF_MISSING=true`, сервер при отсутствии файла `nn_graph.pkl` в volume `graph_data` самостоятельно скачает граф Нижнего Новгорода из OpenStreetMap (занимает ~1–3 минуты в фоне). Либо оставьте скачивание отключённым и загрузите файл в формате GraphML / node-link JSON через раздел админки `/admin/graph`.

Подробная инструкция по настройке VPS на Ubuntu 22.04 и GitHub Actions — в [docs/deployment.md](docs/deployment.md).

---

## Быстрый старт для локальной разработки

### 1. База данных (PostgreSQL)

```bash
docker run -d --name pizza-pg \
  -e POSTGRES_USER=pizza \
  -e POSTGRES_PASSWORD=pizza \
  -e POSTGRES_DB=pizza \
  -p 5432:5432 postgres:16-alpine
```

### 2. Backend API

```bash
py -3.12 -m venv .venv
.venv\Scripts\activate            # Linux/macOS: source .venv/bin/activate

python -m pip install -r backend/requirements-dev.txt
alembic -c backend/alembic.ini upgrade head
python -m backend.app.scripts.seed
uvicorn backend.app.main:app --reload --port 8000
```

После запуска доступны:
* **Swagger UI:** http://localhost:8000/docs
* **ReDoc:** http://localhost:8000/redoc
* **OpenAPI JSON:** http://localhost:8000/openapi.json
* **Health Ready:** http://localhost:8000/api/v1/health/ready

### 3. Frontend SPA

```bash
cd frontend
npm install
npm run dev
```

Приложение откроется на **http://localhost:5173** (запросы `/api/*` автоматически проксируются на `http://localhost:8000` через `vite.config.ts`).

---

## Тестирование и контроль качества

### Backend (Pytest + Ruff)

```bash
# Полный набор модульных и интеграционных тестов (181 тест на SQLite in-memory)
pytest -q

# Подробный вывод по тестам ML-пайплайна
pytest -v backend/tests/test_ml_pipeline.py

# Проверка линтера и форматирования
ruff check backend
ruff format --check backend
```

### Frontend (TypeScript + Vite)

```bash
cd frontend
npm run typecheck
npm run build
```

---

## Ролевая модель доступа (RBAC)

Аутентификация основана на OAuth2 Password Flow с выдачей JWT (`HS256`).

| Раздел интерфейса | `admin` | `manager` | `executive` | `driver` |
|---|:---:|:---:|:---:|:---:|
| **Аналитика и KPI** (`/dashboard`) | ✓ | ✓ | ✓ | — |
| **Рекомендации курьеру** (`/map/driver`) | ✓ | ✓ | — | ✓ |
| **Зоны спроса K-Means** (`/map/branches`) | ✓ | ✓ | ✓ | — |
| **Отчеты и экспорт CSV** (`/reports`) | ✓ | ✓ *(свои + системные)* | ✓ *(чтение/экспорт)* | — |
| **Управление пользователями** (`/admin/users`) | ✓ | — | — | — |
| **Граф дорог и пробки** (`/admin/graph`) | ✓ | — | — | — |

---

## Документация проекта

* [backend/README.md](backend/README.md) — полная спецификация эндпоинтов REST API v1, параметры и коды ответов.
* [docs/deployment.md](docs/deployment.md) — развёртывание на тестовый VPS (Ubuntu 22.04), настройка GitHub Actions и секретов (`ENV_FILE`).
* [docs/er-diagram.md](docs/er-diagram.md) — ER-диаграмма, ограничения целостности и индексы БД.
* [docs/classes-by-author.md](docs/classes-by-author.md) — описание всех классов, моделей, сервисов и UI-компонентов по авторам.
* [docs/tests-description.md](docs/tests-description.md) — подробный каталог всех 181 автотестов и smoke-проверок.
* Проектная документация по курсу в папке `docs/`: `1. Концепция проекта.docx`, `2. Структура проекта.docx`, `3. Функциональная спецификация.docx`, `4. Спецификации и сценарии тестов.docx`, `5. Тестирование и отчеты об ошибках.docx`.
