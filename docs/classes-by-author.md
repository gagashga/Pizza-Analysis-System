# Описание классов проекта по авторам и областям ответственности

Документ содержит систематизированный разбор классов, моделей данных, сервисов и интерфейсных компонентов системы **NewFastPizza (Pizza-Analysis-System)** с разбивкой по трём авторам в соответствии с фактическим разделением кода в репозитории и историей разработки.

---

## Сводное распределение зон ответственности

| Автор | Роль в проекте | Область кода | Ключевые классы / сущности |
|---|---|---|---|
| **Ахметов Д.Д.** | Team Lead / ML-инженер / Алгоритмист | `backend/app/ml/` | `KMeansAnalyzer`, `RoutingService`, `ClustersMapGenerator`, `MapGenerator` |
| **Зюзин Н.М.** | Backend-разработчик / DevOps | `backend/app/core/`, `db/`, `repositories/`, `services/`, `schemas/`, `api/`, `scripts/`, Docker & CI/CD | `Settings`, `GraphRegistry`, `GraphSnapshot`, ORM-модели (`User`, `Branch`, `Driver`, `Order`, `ReportTemplate`), `BaseRepository` и 5 репозиториев, сервисы (`AuthService`, `StatsService`, `ReportService`, `GraphService`, `UserAdminService`), ML-адаптеры (`PeriodKMeansAnalyzer`, `FastRoutingService`), 30+ Pydantic-схем |
| **Климов М.Д.** | Frontend-разработчик / QA-инженер | `frontend/src/`, `backend/tests/test_ml_pipeline.py` | Pinia-хранилище `useAuthStore`, сетевой клиент (`ApiError`, `apiRequest`), `router`, 8 Vue-компонентов (Views & Layout), 26 TypeScript-интерфейсов DTO и автотесты ML-конвейера |

> **Архитектурная связка:** ML-классы **Ахметова Д.Д.** спроектированы так, чтобы уметь работать как автономно (на CSV и локальном `.pkl`), так и поверх PostgreSQL. Серверная прослойка **Зюзина Н.М.** не переписывает алгоритмы, а расширяет их через наследование (`PeriodKMeansAnalyzer(KMeansAnalyzer)`, `FastRoutingService(RoutingService)`), добавляя потокобезопасное кэширование графа, ограничения периода, REST API и RBAC. Клиентское SPA-приложение **Климова М.Д.** типизировано интерфейсами, зеркальными Pydantic-схемам, и отображает KPI, отчёты, карты и панели администрирования.

```mermaid
flowchart LR
    subgraph Frontend ["Климов М.Д. (Frontend Vue 3 + TS)"]
        UI["Views: Dashboard, DriverMap, BranchesMap, Reports, Admin"]
        Store["useAuthStore + router"]
        Client["apiRequest / ApiError + DTO interfaces"]
        UI --> Store
        UI --> Client
    end

    subgraph Backend ["Зюзин Н.М. (Backend FastAPI + PostgreSQL)"]
        API["REST API Endpoints + Pydantic Schemas"]
        Svc["Services: Auth, Stats, Report, Graph, UserAdmin"]
        Adapters["Adapters: PeriodKMeansAnalyzer, FastRoutingService"]
        Core["Core: Settings, GraphRegistry, GraphSnapshot, Security"]
        Repo["Repositories: User, Branch, Driver, Order, ReportTemplate"]
        ORM["ORM Models: User, Branch, Driver, Order, ReportTemplate"]
        API --> Svc
        API --> Adapters
        Svc --> Repo
        Adapters --> Core
        Repo --> ORM
    end

    subgraph ML ["Ахметов Д.Д. (ML & Графовое ядро)"]
        KM["KMeansAnalyzer"]
        RS["RoutingService"]
        CMG["ClustersMapGenerator"]
        MG["MapGenerator"]
        CMG --> KM
        MG --> RS
    end

    Client -->|HTTP JSON / CSV / HTML| API
    Adapters -->|Наследование| ML
    KM -->|fetch_df / list_active| Repo
    RS -->|list_active| Repo
```

---

## 1. Ахметов Д.Д. — ML-ядро, теория графов и геовизуализация

Зона ответственности охватывает пакет [`backend/app/ml/`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/app/ml): кластеризацию клиентского спроса методом K-Means, поиск оптимального филиала для курьера на реальном дорожном графе Нижнего Новгорода (OpenStreetMap + алгоритм Дейкстры) и генерацию интерактивных HTML-карт через Folium.

*(Примечание: генератор синтетических заказов в [`generator.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/app/ml/data_generation/generator.py) реализован в процедурном стиле функцией `generate_orders()` без классов и формирует эталонные данные для seed БД и автономного запуска ML.)*

### 1.1. `KMeansAnalyzer`

* **Файл:** [`backend/app/ml/services/kmeans_service.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/app/ml/services/kmeans_service.py#L91-L247)
* **Назначение:** Выявление территориальных зон спроса и формирование управленческих рекомендаций по развитию сети филиалов (открыть новый филиал, закрыть нерентабельный, подтвердить рентабельность) на основе координат доставленных заказов.
* **Основные атрибуты:**
  * `n_clusters: int` — целевое число кластеров (по умолчанию `7`);
  * `session: Session | None` — опциональная SQLAlchemy-сессия для чтения из БД;
  * `coverage_radius_km: float` — радиус покрытия действующего филиала (по умолчанию `2.0` км);
  * `high_demand_threshold: int` / `low_demand_threshold: int` — пороги заказов в кластере (`130` и `80`);
  * `branches: list[dict]` — список активных филиалов;
  * `model: sklearn.cluster.KMeans` — модель кластеризации (`random_state=42`, `n_init=10`).
* **Ключевые методы и принцип работы:**
  1. `load_branches(session)` — загружает активные филиалы: сначала из явно переданного списка `_explicit_branches`, затем из БД через `BranchRepository.list_active()`, а в автономном режиме — из константы `DEFAULT_BRANCHES`.
  2. `load_data(session, date_from, date_to)` — выгружает только заказы со статусом `OrderStatus.DELIVERED`: либо через `OrderRepository.fetch_df(...)`, либо из локального `data/synthetic_orders.csv`.
  3. `_find_nearest_branch(lat, lon)` — перебирает активные филиалы и вычисляет сферическое расстояние функцией `haversine_km()` (формула гаверсинуса с радиусом Земли `6371.0` км).
  4. `analyze_demand(df, session, date_from, date_to)` — запускает `KMeans` по матрице `[client_lat, client_lon]` (адаптируя число кластеров `min(n_clusters, len(df))`, если точек меньше), получает центроиды и число заказов в каждом кластере, затем классифицирует каждую зону:
     * нет филиала в радиусе `coverage_radius_km` и заказов $\ge$ `high_demand_threshold` $\rightarrow$ **«Открыть филиал»** (иначе **«Спрос низкий»**);
     * филиал рядом есть и заказов $<$ `low_demand_threshold` $\rightarrow$ **«Закрыть филиал»** (иначе **«Филиал рентабелен»**).

### 1.2. `RoutingService`

* **Файл:** [`backend/app/ml/services/routing_service.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/app/ml/services/routing_service.py#L24-L147)
* **Назначение:** Базовый движок маршрутизации курьера: загрузка дорожного графа города и расчёт оптимального филиала назначения с учётом времени езды по дорогам и текущей очереди заказов на кухне.
* **Основные атрибуты:**
  * `session: Session | None` — сессия БД для подгрузки актуальных очередей филиалов;
  * `graph_path: Path | None` — путь к файлу кэша графа (`data/nn_graph.pkl`);
  * `branches: dict[int, dict]` — словарь активных филиалов с координатами и полем `queue`;
  * `graph: nx.MultiDiGraph` — ориентированный мультиграф автодорог OpenStreetMap с предрасчитанными весами `travel_time`.
* **Ключевые методы и принцип работы:**
  1. `load_branches_from_db(session)` / `refresh_branches(session)` — забирают актуальные очереди `current_queue` и координаты активных филиалов через `BranchRepository.list_active()` (без БД используется `DEFAULT_BRANCHES_DICT`).
  2. `_load_or_download_graph()` — если кэш-файл `.pkl` существует, десериализует его; иначе скачивает граф через `osmnx.graph_from_point((56.32, 44.00), dist=15000, network_type="drive")`, обогащает рёбра скоростями (`ox.add_edge_speeds`) и временем проезда (`ox.add_edge_travel_times`) и сохраняет на диск.
  3. `get_driver_recommendation(driver_lat, driver_lon, session)` — находит ближайший узел графа к курьеру (`ox.distance.nearest_nodes`), для каждого активного филиала запускает кратчайший путь Дейкстры (`nx.shortest_path_length` по весу `travel_time`), переводит секунды в минуты и минимизирует целевую функцию:
     `score = travel_time_minutes - (queue * 2)`.
     Для победившего филиала возвращает словарь с `branch_id`, `branch_name`, `travel_time_minutes`, `queue_size`, `driver_node`, `branch_node` и последовательностью узлов `route_nodes`.

### 1.3. `ClustersMapGenerator`

* **Файл:** [`backend/app/ml/visualization/clusters_map_generator.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/app/ml/visualization/clusters_map_generator.py#L14-L137)
* **Назначение:** Генератор интерактивной HTML-карты спроса и кластеров K-Means для управленческого дашборда.
* **Основные атрибуты:** `analyzer: KMeansAnalyzer` (в т.ч. принимает подкласс `PeriodKMeansAnalyzer`).
* **Ключевые методы и принцип работы:**
  * `generate_clusters_map(output_filename="clusters_map.html")` — получает выборку `analyzer.load_data()` и результаты `analyzer.analyze_demand(df=df)`, создаёт карту `folium.Map` со светло-серой подложкой Esri World Gray Canvas, накладывает слой плавной тепловой карты (`folium.plugins.HeatMap`), расставляет синие маркеры действующих филиалов, а поверх рисует цветокодированные маркеры и `CircleMarker` центроидов кластеров (красный — «Открыть филиал», оранжевый — «Закрыть филиал», зелёный — «Филиал рентабелен», синий — «Спрос низкий») с HTML-подсказками и сохраняет итог в `data/`.

### 1.4. `MapGenerator`

* **Файл:** [`backend/app/ml/visualization/route_map_generator.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/app/ml/visualization/route_map_generator.py#L18-L176)
* **Назначение:** Генератор интерактивной HTML-карты маршрута курьера от текущей позиции до рекомендованного филиала поверх дорожной сети города.
* **Основные атрибуты:** `router: RoutingService` (совместим с `FastRoutingService`), `session: Session | None`.
* **Ключевые методы и принцип работы:**
  * `_extract_edge_lines(graph)` — обходит рёбра графа с дедупликацией неориентированных пар узлов, извлекая геометрию `LineString` или прямые координаты конечных вершин.
  * `_load_orders_df()` — берёт до 300 доставленных заказов из БД (через `OrderRepository`) либо из CSV для фоновой визуализации точек доставки.
  * `generate_route_map(recommendation, output_filename="route_map.html")` — строит карту Folium вокруг позиции курьера: серый слой всех дорог, оранжевые точки заказов, красную линию оптимального маршрута (`folium.PolyLine`), маркеры всех филиалов (красный — рекомендованный, синие — остальные) и зелёный флаг водителя.

---

## 2. Зюзин Н.М. — Backend API, БД, сервисный слой и DevOps

Зона ответственности охватывает весь серверный контур FastAPI в [`backend/app/`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/app): конфигурацию и безопасность, схему БД на SQLAlchemy 2.0 и миграции Alembic, слой репозиториев, прикладные сервисы, высокопроизводительные адаптеры для ML, валидацию через Pydantic и инфраструктуру Docker / CI/CD.

### 2.1. Конфигурация, безопасность и состояние графа (`backend/app/core/`)

| Класс | Файл | Назначение и принцип работы |
|---|---|---|
| `Settings(BaseSettings)` | [`config.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/app/core/config.py#L23-L88) | Читает конфигурацию из переменных окружения и `.env` (строка подключения к PostgreSQL, параметры JWT, `CORS_ORIGINS`, флаги загрузки графа `LOAD_GRAPH_ON_STARTUP` / `GRAPH_DOWNLOAD_IF_MISSING`, лимит загрузки `GRAPH_UPLOAD_MAX_MB`, реквизиты первого администратора). Валидатор `_parse_cors_origins` принимает как JSON-массив, так и строку через запятую; `_default_graph_path` вычисляет путь `<DATA_DIR>/nn_graph.pkl`. Кэшируется через `get_settings()`. |
| `InvalidTokenError(Exception)` | [`security.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/app/core/security.py#L24-L25) | Исключение, выбрасываемое функцией `decode_token()` при повреждённой подписи, истёкшем `exp` или отсутствии обязательных claim'ов в JWT. |
| `TokenPayload` | [`security.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/app/core/security.py#L29-L32) | Неизменяемый dataclass (`frozen=True, slots=True`) для результата декодирования JWT-токена: `user_id: int`, `role: str \| None`, `expires_at: datetime`. |
| `GraphStatus(StrEnum)` | [`graph_state.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/app/core/graph_state.py#L29-L33) | Перечисление состояний графа в памяти процесса: `NOT_LOADED`, `LOADING`, `READY`, `FAILED`. |
| `BBox` | [`graph_state.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/app/core/graph_state.py#L37-L41) | Неизменяемый dataclass географической рамки графа (`min_lat`, `min_lon`, `max_lat`, `max_lon`). |
| `GraphSnapshot` | [`graph_state.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/app/core/graph_state.py#L45-L82) | Неизменяемый снимок загруженного графа: хранит `nx.MultiDiGraph`, версию, источник, `bbox`, массив `_node_ids`, пространственный индекс `sklearn.neighbors.BallTree` (метрика `haversine`) и кэш ближайших узлов филиалов `_branch_nodes`. Метод `nearest_node(lat, lon)` находит ближайший перекрёсток за $O(\log N)$ без перестроения дерева на каждый запрос; `branch_node(lat, lon)` кэширует узел филиала. |
| `GraphRegistry` | [`graph_state.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/app/core/graph_state.py#L146-L228) | Потокобезопасный реестр текущего графа (хранится в `app.state.graph_registry`). Использует `threading.RLock` и `mutation_lock`. Метод `replace_graph()` собирает новый `GraphSnapshot` **до** захвата блокировки и атомарно подменяет ссылку, благодаря чему уже выполняющиеся запросы дорабатывают на прежнем снимке без гонок. Также содержит `load_from_file()`, `mark_loading()`, `mark_failed()` и `info()`. |

### 2.2. ORM-модели, типы БД и наполнение (`backend/app/db/`, `backend/app/scripts/`)

#### Базовый слой (`backend/app/db/base.py`)
* **`UTCDateTime(TypeDecorator[datetime])`** ([`base.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/app/db/base.py#L29-L52)) — кастомный тип колонок SQLAlchemy. На запись (`process_bind_param`) требует timezone-aware `datetime` и нормализует его к UTC; на чтение (`process_result_value`) восстанавливает UTC-пояс даже в SQLite (где `tzinfo` не сохраняется).
* **`Base(DeclarativeBase)`** ([`base.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/app/db/base.py#L55-L58)) — общий декларативный корень всех ORM-моделей с единой `NAMING_CONVENTION` для консистентных имён индексов и ограничений в Alembic.
* **`IdMixin`**, **`CreatedAtMixin`**, **`UpdatedAtMixin`** ([`base.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/app/db/base.py#L61-L78)) — миксины стандартных столбцов (`id` PK, `created_at`, `updated_at` в `UTCDateTime`) с `sort_order` для аккуратного порядка колонок.

#### Доменные модели (`backend/app/db/models/`) и сидинг
* **`UserRole(StrEnum)`** и **`User(IdMixin, CreatedAtMixin, UpdatedAtMixin, Base)`** ([`user.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/app/db/models/user.py#L16-L42)) — таблица `users`. Роли (`admin`, `manager`, `executive`, `driver`) ограничены `CHECK`-ограничением для совместимости PostgreSQL и SQLite. Хранит `username`, `email`, `full_name`, `password_hash`, `role`, `is_active` и связи 1:1 с `Driver` и 1:N с `ReportTemplate`.
* **`Branch(IdMixin, CreatedAtMixin, Base)`** ([`branch.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/app/db/models/branch.py#L15-L30)) — таблица `branches`. Координаты пиццерии (`lat`, `lon`), флаг `is_active` и `current_queue` (с `CheckConstraint("current_queue >= 0")`). Связана с `drivers` и `orders`.
* **`Driver(IdMixin, CreatedAtMixin, Base)`** ([`driver.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/app/db/models/driver.py#L16-L35)) — таблица `drivers`. Профиль курьера (`full_name`, `phone`, `is_active`), привязка к филиалу (`branch_id`, `SET NULL`) и уникальная привязка к учётной записи пользователя (`user_id`, `unique=True`).
* **`OrderStatus(StrEnum)`** и **`Order(IdMixin, CreatedAtMixin, Base)`** ([`order.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/app/db/models/order.py#L17-L57)) — таблица `orders`. Статусы: `Pending`, `InDelivery`, `Delivered`, `Canceled`. Хранит `external_id` (например `ORD-0001`), координаты клиента (`client_lat`, `client_lon`), внешние ключи на филиал и курьера, метки времени `order_time`/`delivered_at`, `delivery_time_minutes` ($\ge 0$) и составные индексы по времени, филиалу и статусу для быстрой аналитики.
* **`ReportTemplate(IdMixin, CreatedAtMixin, UpdatedAtMixin, Base)`** ([`report_template.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/app/db/models/report_template.py#L14-L41)) — таблица `report_templates`. Хранит переиспользуемые и системные (`is_system=True`, `owner_id=NULL`) шаблоны конструктора отчётов; настройки отчёта лежат в переносимой колонке `config: JSON`, а частичный уникальный индекс `uq_report_templates_system_name` гарантирует уникальность имён системных шаблонов.
* **`BranchSeed(NamedTuple)`** ([`backend/app/scripts/seed.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/app/scripts/seed.py#L34-L38)) — вспомогательная структура для идемпотентного начального наполнения БД (`name`, `lat`, `lon`, `queue` 7 филиалов Нижнего Новгорода).

### 2.3. Слой репозиториев (`backend/app/repositories/`)

Реализован паттерн Repository с generic-типизацией Python 3.12 для изоляции SQLAlchemy-запросов от бизнес-логики:

| Класс | Файл | Назначение и основные методы |
|---|---|---|
| `BaseRepository[ModelT: Base]` | [`base.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/app/repositories/base.py#L12-L44) | Базовый CRUD-репозиторий: `get(obj_id)`, `list(offset, limit)`, `add(obj)` (с `flush()` для получения `id`), `add_all()`, `delete()`, `commit()`. |
| `BranchRepository(BaseRepository[Branch])` | [`branch.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/app/repositories/branch.py#L11-L19) | Выборка филиалов: `get_by_name(name)`, `list_active()` (отсортированный список работающих филиалов для ML и расписания). |
| `DriverRepository(BaseRepository[Driver])` | [`driver.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/app/repositories/driver.py#L11-L24) | Выборка курьеров: `get_by_full_name()`, `get_by_user_id()`, `list_by_branch(branch_id, only_active=True)`. |
| `OrderRepository(BaseRepository[Order])` | [`order.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/app/repositories/order.py#L27-L78) | Поиск дубликатов (`get_by_external_id`, `existing_external_ids`) и ключевой метод аналитики `fetch_df(date_from, date_to, branch_ids, status)`: выгружает заказы за полуоткрытый интервал `[date_from; date_to)` в `pandas.DataFrame` с колонками `ORDER_DF_COLUMNS`, приводя даты к UTC и числовые nullable-поля к `Int64`. Формат полностью совместим с CSV генератора для бесшовной работы `KMeansAnalyzer` и `StatsService`. |
| `ReportTemplateRepository(BaseRepository[ReportTemplate])` | [`report_template.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/app/repositories/report_template.py#L11-L40) | Доступ к шаблонам отчётов: `list_available(owner_id)` (системные + личные), `get_system_by_name()`, `list_all()` (для администратора), `get_by_owner_and_name()`. |
| `UserRepository(BaseRepository[User])` | [`user.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/app/repositories/user.py#L12-L67) | Работа с пользователями: `get_by_username()`, `get_by_email()`, `count_by_role()`, пагинированный поиск `search(role, is_active, query, offset, limit)` с безопасным экранированием `%`/`_` для `ILIKE`, а также `lock_active_admins()` (`SELECT ... FOR UPDATE`) для защиты от одновременного удаления последних администраторов. |

### 2.4. Сервисы бизнес-логики и ML-адаптеры (`backend/app/services/`)

#### `AuthService` и исключения аутентификации
* **Файл:** [`backend/app/services/auth_service.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/app/services/auth_service.py#L22-L84)
* **Исключения:** `AuthError` $\leftarrow$ `RegistrationDisabledError`, `UserAlreadyExistsError`, `InvalidCredentialsError`, `InactiveUserError`.
* **Как работает:** Изолирован от HTTP. Метод `register()` проверяет флаг `ALLOW_PUBLIC_REGISTRATION`, уникальность `username`/`email`, хэширует пароль через `bcrypt` и всегда создаёт пользователя с минимальной ролью `driver` (обрабатывая гонки `IntegrityError`). Метод `authenticate()` проверяет пароль через `verify_password()` (с фиктивным хэшем при отсутствии пользователя для защиты от timing-атак) и статус активности `is_active`.

#### `StatsService`
* **Файл:** [`backend/app/services/stats_service.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/app/services/stats_service.py#L296-L345)
* **Как работает:** Выгружает данные за период через `OrderRepository.fetch_df()` и делегирует расчёты векторизованным чистым функциям на Pandas/NumPy:
  * `kpi()` $\rightarrow$ общие метрики (`total_orders`, `delivered`, `canceled`, `cancel_rate`, среднее/медиана/p90 времени доставки);
  * `branch_load()` $\rightarrow$ нагрузка по филиалам (включая активные филиалы с 0 заказов), доля %, отклонение от среднего числа заказов по сети;
  * `timeseries()` $\rightarrow$ временной ряд по гранулярности `hour` / `day` / `week` с автоматическим заполнением пропущенных временных интервалов (`fill_gaps=True`).

#### `ReportService` и исключения отчётов
* **Файл:** [`backend/app/services/report_service.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/app/services/report_service.py#L113-L337)
* **Исключения:** `ReportError` $\leftarrow$ `TemplateNotFoundError`, `ReportPermissionError`, `TemplateNameConflictError`.
* **Как работает:** Управляет CRUD-операциями над шаблонами отчётов с проверкой матриц прав (`can_read`, `can_modify`, `can_create`: только `admin` управляет системными шаблонами; `manager`/`executive` редактируют свои; `driver` не имеет доступа) и контролем уникальности имён. Метод `build_report(config, period)` фильтрует заказы, подставляет названия филиалов/ФИО водителей при группировке и переиспользует функцию `aggregate()` из `stats_service` для формирования итогового `DataFrame` (отдаваемого далее в JSON-превью или потоковый CSV с BOM и разделителем `;`/`,`).

#### `PeriodKMeansAnalyzer(KMeansAnalyzer)` и `NotEnoughOrdersError`
* **Файл:** [`backend/app/services/demand_adapter.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/app/services/demand_adapter.py#L19-L62)
* **Назначение:** Адаптер REST API над `KMeansAnalyzer` (**Ахметова Д.Д.**) без изменения исходного ML-кода.
* **Как работает:** Сохраняет `date_from` и `date_to` по умолчанию в конструкторе, пробрасывая их в `super().load_data()` — благодаря этому не только API расчёта зон, но и `ClustersMapGenerator` строит карту строго за выбранный период. Метод `load_checked_data()` проверяет перед запуском кластеризации, что число доставленных заказов $\ge$ `n_clusters`, иначе поднимает `NotEnoughOrdersError` (переводится в HTTP 422).

#### `FastRoutingService(RoutingService)` и `PointOutsideGraphError`
* **Файл:** [`backend/app/services/routing_adapter.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/app/services/routing_adapter.py#L30-L146)
* **Назначение:** Оптимизированный подкласс над `RoutingService` (**Ахметова Д.Д.**) для быстрого ответа REST API без чтения `.pkl` с диска и повторной индексации графа на каждый запрос.
* **Как работает:**
  1. Принимает готовый `GraphSnapshot` из памяти;
  2. Ищет ближайший к водителю узел через предрасчитанный `BallTree` (`snapshot.nearest_node()`) и при превышении `max_snap_distance_km` выбрасывает `PointOutsideGraphError` (HTTP 422);
  3. Узлы филиалов берёт из кэша `snapshot.branch_node()`;
  4. Вместо 2N независимых вызовов `networkx` запускает функцию `dijkstra_to_targets()` — **один** проход алгоритма Дейкстры от позиции водителя с досрочным выходом, как только достигнуты все узлы филиалов, и восстанавливает путь через массив предков `_path_to()`. Метод `route_coords()` конвертирует ID вершин в список `[lat, lon]` для фронтенда.

#### `GraphService`, `WeightRow` и исключения администрирования графа
* **Файл:** [`backend/app/services/graph_service.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/app/services/graph_service.py#L44-L79) и [`L231-L485`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/app/services/graph_service.py#L231-L485)
* **Классы исключений:** `GraphAdminError(status_code=400)` $\leftarrow$ `GraphFormatError(422)`, `UnsupportedFormatError(415)`, `UploadTooLargeError(413)`, `GraphBusyError(409)`, `GraphNotReadyError(503)`, `GraphFileMissingError(404)`, `GraphPersistError(500)`.
* **Вспомогательный класс:** `WeightRow` (`@dataclass(frozen=True, slots=True)`) — провалидированная строка обновления веса ребра (`row`, `u`, `v`, `key`, `travel_time`, `multiplier`).
* **Как работает:** Управляет состоянием дорожного графа под блокировкой `registry.mutation_lock`:
  * `info()` — собирает сводку по текущему снимку, `bbox`, числу кэшированных филиалов и файлу на диске;
  * `update_weights()` — принимает CSV/JSON (отклоняя небезопасный `pickle`), применяет новые веса `travel_time` или коэффициенты пробок `multiplier` к копии графа, атомарно сохраняет на диск (`_persist_and_replace`) и формирует отчёт о применённых/пропущенных строках;
  * `upload()` — принимает новый граф в формате GraphML или node-link JSON, валидирует структуру, сохраняет и заменяет снимок в `GraphRegistry`;
  * `reload()` — перечитывает граф с диска без перезапуска сервера.

#### `UserAdminService` и исключения управления пользователями
* **Файл:** [`backend/app/services/user_admin_service.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/app/services/user_admin_service.py#L23-L195)
* **Исключения:** `UserAdminError` $\leftarrow$ `UserNotFoundError`, `AdminProtectionError`, `DriverLinkError`.
* **Как работает:** Обеспечивает поиск с фильтрацией (`list`), получение (`get`), создание сотрудников с любой ролью (`create`), частичное обновление (`update`) и мягкую деактивацию (`deactivate`). Содержит два критических инварианта:
  * `_check_admin_protection()` — запрещает админу понизить или деактивировать самого себя, а также (через `lock_active_admins()`) последнего активного администратора в системе;
  * `_link_driver()` / `_unlink_driver()` — гарантирует привязку карточки `Driver` строго к пользователю с ролью `driver` и автоматическую отвязку при смене роли.

### 2.5. Схемы валидации Pydantic и служебные классы API (`backend/app/schemas/`, `endpoints/`)

* **Аутентификация ([`schemas/auth.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/app/schemas/auth.py)):** `Token` (OAuth2-совместимый ответ `access_token`, `token_type="bearer"`, `expires_in`).
* **Пользователи ([`schemas/user.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/app/schemas/user.py)):** `UserRegister` (валидация логина regex и длины пароля $\le 72$ байт для bcrypt), `UserRead`, `UserCreate`, `UserUpdate` (`extra="forbid"`), `UserAdminRead`, `UserList`.
* **Статистика ([`schemas/stats.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/app/schemas/stats.py), [`endpoints/stats.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/app/api/v1/endpoints/stats.py#L40-L49)):** `StatsPeriod`, `KpiSummary`, `KpiResponse`, `BranchLoadItem`, `BranchLoadResponse`, `TimeseriesPoint`, `TimeseriesResponse`, а также dataclass `StatsFilters` для DI-зависимости query-параметров.
* **Рекомендации и филиалы ([`schemas/recommendations.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/app/schemas/recommendations.py)):** `DriverRecommendation` (включая массив координат маршрута и `elapsed_ms`), `DemandZone`, `DemandZonesResponse`, `BranchRead`, `BranchQueueUpdate` (`0..10000`).
* **Отчёты ([`schemas/reports.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/app/schemas/reports.py)):** `ReportFilters`, `ReportConfig` (автодедупликация метрик через `@model_validator`), `ReportPeriod` (приведение к UTC и проверка `date_from <= date_to`), `ReportTemplateBase`, `ReportTemplateCreate`, `ReportTemplateUpdate`, `ReportTemplateRead`, `ReportRequest`, `ReportColumn`, `ReportPreview`.
* **Граф дорог ([`schemas/graph.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/app/schemas/graph.py)):** `GraphBBox`, `GraphInfo`, `WeightSkip`, `WeightsUpdateReport`, `GraphChangeResult`.
* **Мониторинг здоровья ([`endpoints/health.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/app/api/v1/endpoints/health.py#L31-L45)):** `HealthResponse`, `ComponentStatus`, `ReadinessResponse` (возвращает HTTP 503 при неготовности БД или обязательного графа).

---

## 3. Климов М.Д. — Frontend SPA (Vue 3 + TypeScript) и QA

Зона ответственности охватывает весь клиентский интерфейс в [`frontend/src/`](file:///g:/SHKODING%20G/Pizza-Analysis-System/frontend/src) и QA-покрытие ML-ядра ([`backend/tests/test_ml_pipeline.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/tests/test_ml_pipeline.py)).

> **Особенности ООП-реализации на Frontend и в тестах:**
> * Клиентское приложение написано на **Vue 3 Composition API (`<script setup lang="ts">`)** и **Pinia Setup Stores**. В современном TypeScript/Vue вместо громоздких ES6-`class` для моделей данных используются строгие `export interface` / `export type`, для глобального состояния и методов авторизации — Pinia-хранилище (`useAuthStore`), а инкапсуляцию экранной логики и реактивного состояния обеспечивают однофайловые Vue-компоненты (`.vue`).
> * В `backend/tests/test_ml_pipeline.py` (274 строки) используется идиоматический функциональный стиль Pytest (набор функций `test_*` без тест-классов), покрывающий `generate_orders`, `KMeansAnalyzer` и `RoutingService`.

### 3.1. Управление состоянием, сеть и маршрутизация

| Сущность | Файл | Назначение и принцип работы |
|---|---|---|
| `useAuthStore` (Pinia Store) | [`stores/auth.ts`](file:///g:/SHKODING%20G/Pizza-Analysis-System/frontend/src/stores/auth.ts#L6-L155) | Центральный контроллер аутентификации и RBAC на клиенте. Хранит реактивные `token`, `user`, `isLoading`, вычисляет `isAuthenticated`, `role` и флаги ролей (`isAdmin`, `isManager`, `isExecutive`, `isDriver`). Реализует методы `login()` (OAuth2 `x-www-form-urlencoded` + запрос профиля `/auth/me`), `register()`, `fetchMe()`, `setDemoUser()` (быстрое переключение демо-ролей для отладки) и `logout()`. Синхронизирует сессию с `localStorage`. |
| `apiRequest<T>` и `ApiError` | [`api/client.ts`](file:///g:/SHKODING%20G/Pizza-Analysis-System/frontend/src/api/client.ts#L3-L67) | Типизированная обёртка над `fetch` к префиксу `/api/v1`. Автоматически подставляет `Authorization: Bearer <token>`, корректно обрабатывает `FormData` (не затирая multipart boundary), перехватывает `401 Unauthorized` со сбросом сессии и редиректом на `/login`, а ошибки сервера приводит к единому контракту `ApiError { status, message, detail }`. |
| `router` (Vue Router) | [`router/index.ts`](file:///g:/SHKODING%20G/Pizza-Analysis-System/frontend/src/router/index.ts#L13-L105) | Маршрутизация SPA (7 маршрутов + редиректы). Глобальный navigation guard `beforeEach` проверяет `meta.requiresAuth`, `meta.requiresGuest` и ролевые разрешения `meta.roles`, автоматически перенаправляя курьера (`driver`) на `/map/driver`, а менеджмент/админа — на `/dashboard`. |

### 3.2. Компоненты-представления (Layout & Views)

Каждый экранный компонент инкапсулирует собственное реактивное состояние, запросы к API, обработку ошибок, фильтры и отображение:

* **`AppLayout.vue`** ([`layouts/AppLayout.vue`](file:///g:/SHKODING%20G/Pizza-Analysis-System/frontend/src/layouts/AppLayout.vue)) — базовый каркас приложения: боковое навигационное меню с динамической фильтрацией пунктов по текущей роли из `useAuthStore`, шапка пользователя и кнопка выхода.
* **`LoginView.vue`** ([`views/LoginView.vue`](file:///g:/SHKODING%20G/Pizza-Analysis-System/frontend/src/views/LoginView.vue)) — экран входа и саморегистрации водителей с валидацией обязательных полей и отображением серверных ошибок.
* **`DashboardView.vue`** ([`views/DashboardView.vue`](file:///g:/SHKODING%20G/Pizza-Analysis-System/frontend/src/views/DashboardView.vue)) — аналитический дашборд: запрашивает сводные KPI, нагрузку филиалов и временные ряды (`hour`/`day`/`week`) за выбранный период, строит графики через `Chart.js` (`LineController`, `BarController`) и таблицу отклонений от средней нагрузки.
* **`DriverMapView.vue`** ([`views/DriverMapView.vue`](file:///g:/SHKODING%20G/Pizza-Analysis-System/frontend/src/views/DriverMapView.vue)) — рабочее место курьера/диспетчера: ввод координат (вручную, по пресетам районов Нижнего Новгорода или через браузерный GPS `navigator.geolocation`), запрос оптимального филиала и встраивание интерактивной HTML-карты маршрута `MapGenerator`, плюс обработка статуса `503` при фоновой загрузке графа.
* **`BranchesMapView.vue`** ([`views/BranchesMapView.vue`](file:///g:/SHKODING%20G/Pizza-Analysis-System/frontend/src/views/BranchesMapView.vue)) — стратегическая карта спроса K-Means: управление числом кластеров `n_clusters` и периодом с клиентской валидацией дат, отображение таблицы рекомендаций по зонам («Открыть/Закрыть/Рентабелен») и интерактивной тепловой карты `ClustersMapGenerator`.
* **`ReportsView.vue`** ([`views/ReportsView.vue`](file:///g:/SHKODING%20G/Pizza-Analysis-System/frontend/src/views/ReportsView.vue)) — модуль отчётности с двумя вкладками: готовые системные/личные шаблоны и гибкий конструктор отчётов (выбор метрик `ReportMetric`, группировок `ReportGroupBy`, фильтров), предпросмотр таблицы `ReportPreview` и скачивание CSV с выбором разделителя (`;` или `,`).
* **`AdminUsersView.vue`** ([`views/AdminUsersView.vue`](file:///g:/SHKODING%20G/Pizza-Analysis-System/frontend/src/views/AdminUsersView.vue)) — панель управления доступом (только `admin`): пагинированный список пользователей с поиском и фильтрами по роли/активности, модальные окна создания сотрудника, редактирования роли/профиля, привязки к записи водителя и деактивации.
* **`AdminGraphView.vue`** ([`views/AdminGraphView.vue`](file:///g:/SHKODING%20G/Pizza-Analysis-System/frontend/src/views/AdminGraphView.vue)) — панель администрирования дорожного графа (только `admin`): мониторинг `GraphInfo` (статус, версия, `nodes`/`edges`, `bbox`, размер файла), загрузка CSV/JSON с обновлением весов рёбер (`GraphWeightsResponse`), загрузка нового файла графа (GraphML/JSON) и горячая перезагрузка `reload`.

### 3.3. TypeScript-интерфейсы и типы данных (контракты DTO)

Все интерфейсы сосредоточены в [`frontend/src/types/index.ts`](file:///g:/SHKODING%20G/Pizza-Analysis-System/frontend/src/types/index.ts) (плюс `ApiError` в `client.ts`) и строго соответствуют Pydantic-схемам бэкенда:

* **Пользователи и авторизация:** `Role` (`'admin' | 'manager' | 'executive' | 'driver'`), `User`, `UserCreatePayload`, `UserUpdatePayload`, `UsersListResponse`, `AuthResponse`, `ApiError`.
* **Филиалы и аналитика KPI:** `Branch`, `Granularity`, `StatsPeriod`, `KpiResponse`, `BranchLoadItem`, `BranchLoadResponse`, `TimeseriesPoint`, `TimeseriesResponse`.
* **ML и рекомендации:** `DriverRecommendation`, `ClusterCentroid`, `NearestBranchInfo`, `ClusterItem`, `BranchRecommendationResponse`.
* **Конструктор отчётов:** `ReportMetric`, `ReportGroupBy`, `OrderStatusName`, `CsvDelimiter`, `ReportFilters`, `ReportConfig`, `ReportTemplate`, `ReportTemplateCreate`, `ReportTemplateUpdate`, `ReportPreview`.
* **Администрирование графа:** `GraphBBox`, `GraphInfo`, `GraphWeightsResponse`.
