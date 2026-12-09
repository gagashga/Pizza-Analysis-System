# Описание тестов системы NewFastPizza

Документ содержит подробное описание всех автоматических тестов репозитория **Pizza-Analysis-System**: архитектуры тестового окружения, фикстур, каждого тестового модуля, проверяемых сценариев и порядка запуска в CI/CD.

---

## 1. Общая сводка

Тестовая база состоит из **11 модулей Pytest** в [`backend/tests/`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/tests) (150 тестовых функций, развёртывающихся с учётом `@pytest.mark.parametrize` в **181 тестовый сценарий**) и **smoke-скрипта** [`scripts/smoke-test.sh`](file:///g:/SHKODING%20G/Pizza-Analysis-System/scripts/smoke-test.sh) для проверки развёрнутого Docker Compose-стека.

| Модуль / файл | Область проверки | Функций | Кейсов | Уровень | Автор |
|---|---|---:|---:|---|---|
| [`conftest.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/tests/conftest.py) | Базовые фикстуры (SQLite in-memory, `TestClient`, настройки) | 5 фикстур | — | Инфраструктура | Зюзин Н.М. |
| [`test_health.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/tests/test_health.py) | Liveness/Readiness пробы, OpenAPI, Swagger/ReDoc, `Settings` | 6 | 6 | Unit / Integration | Зюзин Н.М. |
| [`test_repositories.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/tests/test_repositories.py) | ORM-модели, ограничения целостности, `UTCDateTime`, репозитории, `fetch_df` | 13 | 13 | Integration (DB) | Зюзин Н.М. |
| [`test_seed.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/tests/test_seed.py) | Идемпотентность сидинга и маппинг полей CSV в БД | 2 | 2 | Integration (DB) | Зюзин Н.М. |
| [`test_auth.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/tests/test_auth.py) | `bcrypt`, JWT-токены, регистрация, вход, RBAC, бутстрап первого админа | 25 | 31 | Unit / Integration | Зюзин Н.М. |
| [`test_admin_users.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/tests/test_admin_users.py) | CRUD пользователей, поиск/фильтры, защита последнего админа, привязка `Driver` | 9 | 9 | Integration (API) | Зюзин Н.М. |
| [`test_stats.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/tests/test_stats.py) | Чистые функции KPI/нагрузки/временных рядов и эндпоинты `/stats/*` | 19 | 23 | Unit / Integration | Зюзин Н.М. |
| [`test_reports.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/tests/test_reports.py) | Конфигурация отчётов, матрица прав, CRUD шаблонов, CSV, миграция `0002` | 19 | 19 | Unit / Integration / Migration | Зюзин Н.М. |
| [`test_ml_pipeline.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/tests/test_ml_pipeline.py) | Генератор `generate_orders`, `KMeansAnalyzer`, `RoutingService` | 10 | 10 | Unit / QA | Климов М.Д. |
| [`test_ml_services.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/tests/test_ml_services.py) | `haversine_km`, работа `KMeansAnalyzer` и `RoutingService` с БД | 3 | 3 | Integration (ML+DB) | Ахметов Д.Д. |
| [`test_recommendations.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/tests/test_recommendations.py) | `FastRoutingService`, `GraphRegistry`, `/recommendations/*`, `/branches/*`, HTML-карты | 21 | 27 | Unit / Integration | Зюзин Н.М. |
| [`test_admin_graph.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/tests/test_admin_graph.py) | Обновление весов пробок, загрузка GraphML/JSON, запрет `pickle`, `reload` | 22 | 38 | Unit / Integration | Зюзин Н.М. |
| [`scripts/smoke-test.sh`](file:///g:/SHKODING%20G/Pizza-Analysis-System/scripts/smoke-test.sh) | Опрос `/api/v1/health/ready` после деплоя на тестовый VPS | 1 скрипт | — | Smoke (Deploy) | Зюзин Н.М. |
| **Итого Pytest** | **11 тестовых модулей** | **150** | **181** | **181 passed (~28.8 с)** | — |

---

## 2. Тестовое окружение и фикстуры (`conftest.py`)

Модуль [`backend/tests/conftest.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/tests/conftest.py) обеспечивает полную изоляцию тестов от внешней инфраструктуры (PostgreSQL, сеть OpenStreetMap, локальный `.env`):

* `engine` — создаёт отдельную БД **SQLite in-memory** для каждого теста с `StaticPool` (одно соединение на все сессии внутри теста) и событием `PRAGMA foreign_keys=ON` для проверки ограничений внешних ключей;
* `session_factory` / `db_session` — фабрика и сессия SQLAlchemy поверх изолированного движка;
* `make_test_settings(**overrides)` / `test_settings` — формирует `Settings(_env_file=None)` с детерминированным тестовым JWT-секретом и флагами `LOAD_GRAPH_ON_STARTUP=False`, `GRAPH_DOWNLOAD_IF_MISSING=False` (граф дорог OSM никогда не скачивается из интернета при прогоне тестов);
* `make_client` / `client` — фабрика `fastapi.testclient.TestClient`, запускающая `create_app()` с полным жизненным циклом `lifespan` и переопределяющая зависимость `get_db` на тестовую сессию.

> **Важно:** Вместо скачивания реального графа Нижнего Новгорода в тестах маршрутизации используются компактные детерминированные мультиграфы `nx.MultiDiGraph` из 3–7 узлов с заранее заданными координатами и весами `travel_time`.

---

## 3. Инфраструктура API, БД, репозитории и сидинг

### 3.1. `test_health.py` — Состояние сервиса, OpenAPI и настройки (6 тестов)
Файл: [`backend/tests/test_health.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/tests/test_health.py)

* `test_health_liveness` — проверяет `GET /api/v1/health` (HTTP 200, `status == "ok"`, имя приложения).
* `test_health_ready_with_database` — проверяет `GET /api/v1/health/ready`: при рабочей БД и отключённой автозагрузке графа возвращает 200, `database: "ok"`, `graph: "not_configured"`.
* `test_health_ready_database_unavailable` — подменяет БД на несуществующий файл SQLite и проверяет возврат HTTP `503 Service Unavailable`, `status == "not_ready"` и `components.database.status == "error"`.
* `test_openapi_schema` — проверяет доступность `/openapi.json`, заголовок схемы и наличие health-маршрутов.
* `test_docs_pages` — проверяет доступность UI-документации `/docs` (Swagger) и `/redoc`.
* `test_settings_parse_cors_and_graph_path` — проверяет парсинг `CORS_ORIGINS` из строки через запятую и вычисление пути `GRAPH_PATH` по умолчанию (`<DATA_DIR>/nn_graph.pkl`).

### 3.2. `test_repositories.py` — Модели ORM и слой репозиториев (13 тестов)
Файл: [`backend/tests/test_repositories.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/tests/test_repositories.py)

* **Пользователи и ограничения:**
  * `test_user_repository` — CRUD `UserRepository` (`add`, `get`, `get_by_username`, `count_by_role`, значения по умолчанию `is_active` и timezone-aware `created_at`).
  * `test_user_unique_username` — уникальность логина (`IntegrityError` при дубле).
  * `test_user_role_check_constraint` — проверка SQL-ограничения `CHECK` на допустимые роли (`superuser` отклоняется).
* **Филиалы и курьеры:**
  * `test_branch_list_active` — разделение `list()` и `list_active()` (неактивный филиал отфильтровывается), поиск `get_by_name()`.
  * `test_branch_queue_non_negative` — проверка ограничения `current_queue >= 0`.
  * `test_driver_repository` — выборка `list_by_branch()` и поиск `get_by_full_name()`.
  * `test_base_repository_delete_and_paging` — пагинация `list(offset, limit)`, удаление `delete()` и `existing_external_ids()`.
* **Время UTC и выгрузка в Pandas:**
  * `test_datetime_is_utc_aware` — проверка, что `UTCDateTime` при чтении из SQLite возвращает дату с часовым поясом UTC.
  * `test_naive_datetime_rejected` — запрет записи «наивного» `datetime` без `tzinfo`.
  * `test_fetch_df_columns_and_types` — соответствие колонок `OrderRepository.fetch_df()` эталону `ORDER_DF_COLUMNS`, UTC-типа и nullable `Int64`.
  * `test_fetch_df_filters` — фильтрация `fetch_df` по полуоткрытому периоду `[date_from; date_to)`, списку `branch_ids`, одному и нескольким `status`.
  * `test_fetch_df_empty_keeps_columns` — возврат пустого `DataFrame` со всеми обязательными колонками.
* **Шаблоны отчётов:**
  * `test_report_templates` — разделение системных и чужих шаблонов (`list_available`), чтение JSON-поля `config` и проверка `UniqueConstraint("owner_id", "name")`.

### 3.3. `test_seed.py` — Скрипт начального наполнения БД (2 теста)
Файл: [`backend/tests/test_seed.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/tests/test_seed.py)

* `test_seed_is_idempotent` — проверяет, что повторный запуск `seed()` не дублирует филиалы (`BRANCHES`), курьеров (`DRIVERS_COUNT`), заказы и системные шаблоны отчётов (`new_orders == 0`, `new_report_templates == 0`).
* `test_seed_maps_csv_fields` — проверяет корректный маппинг полей CSV (привязка филиала/водителя, конвертация локального времени Нижнего Новгорода UTC+3 в UTC, расчёт `delivered_at` и `NULL` для отменённых заказов).

---

## 4. Аутентификация, безопасность и управление пользователями

### 4.1. `test_auth.py` — Хеширование, JWT, регистрация, RBAC и бутстрап админа (25 функций / 31 кейс)
Файл: [`backend/tests/test_auth.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/tests/test_auth.py)

* **Безопасность (`core/security.py`):**
  * `test_password_hashing` — проверка `hash_password` / `verify_password` (включая случай `password_hash=None`).
  * `test_password_over_72_bytes_rejected` — отклонение паролей длиннее 72 байт UTF-8 (лимит `bcrypt`).
  * `test_token_roundtrip` — кодирование и декодирование `access_token` (`user_id`, `role`).
  * `test_token_requires_exp` — отклонение токена без поля `exp` исключением `InvalidTokenError`.
* **Саморегистрация (`/api/v1/auth/register`):**
  * `test_register_returns_driver_without_password_hash` — нормализация `email` в нижний регистр, присвоение роли `driver`, сокрытие хэша пароля в ответе.
  * `test_register_ignores_role_field` — защита от подмены роли при саморегистрации (переданный `"role": "admin"` игнорируется).
  * `test_register_duplicate_username_conflict` / `test_register_duplicate_email_conflict` — возврат HTTP `409` при занятых логине или email.
  * `test_register_validation` *(4 параметризованных кейса)* — отклонение (`422`) короткого пароля, длинного кириллического пароля, невалидного email и логина с пробелом.
  * `test_register_disabled` — возврат `403`, если `ALLOW_PUBLIC_REGISTRATION=False`.
* **Вход и проверка токена (`/auth/login`, `/auth/me`):**
  * `test_login_and_me` — OAuth2-вход, формат Bearer-токена и получение профиля `/me`.
  * `test_wrong_password_and_unknown_user_same_401` — неразличимость ответов `401` для неверного пароля и несуществующего логина.
  * `test_me_without_token`, `test_expired_token`, `test_tampered_token` — отказ `401` без токена, с просроченным токеном, при ручной подмене `role` в payload, чужой подписи или мусорной строке.
  * `test_token_of_deleted_user` — `401` для валидного JWT несуществующего пользователя.
  * `test_inactive_user` — немедленная блокировка (`403`) при `is_active=False` даже по ранее выданному валидному токену.
* **Ролевая модель (RBAC) и OpenAPI:**
  * `test_require_roles` *(4 параметризованных кейса)* — проверка зависимости `require_roles(ADMIN, MANAGER)` для всех 4 ролей (`200` / `403`).
  * `test_require_roles_without_token` — `401` без токена.
  * `test_role_change_applies_immediately` — изменение роли в БД сразу отзывает доступ, несмотря на старый JWT.
  * `test_openapi_token_url_matches_login` — согласованность `OAuth2PasswordBearer.tokenUrl` в схеме OpenAPI.
* **Бутстрап первого администратора (`ensure_first_admin`):**
  * `test_first_admin_bootstrap_idempotent` — создание первого админа и отсутствие утечки пароля в логи (`caplog`).
  * `test_first_admin_not_configured`, `test_first_admin_skipped_when_admin_exists`, `test_first_admin_can_login` — граничные сценарии автосоздания и входа.

### 4.2. `test_admin_users.py` — Администрирование пользователей (9 тестов)
Файл: [`backend/tests/test_admin_users.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/tests/test_admin_users.py)

* `test_non_admin_forbidden` — доступ к `/api/v1/admin/users` разрешён только `admin` (`403` для остальных ролей, `401` без авторизации).
* `test_create_and_login` — создание сотрудника, нормализация email, вход с новым паролем, проверки конфликтов `409` и валидации `422`.
* `test_list_filters_and_pagination` — `limit`/`offset`, фильтры по `role` и `is_active`, регистронезависимый поиск `search` с проверкой буквального поиска спецсимволов `%` и `_`.
* `test_get_patch_and_password_reset` — просмотр карточки, обновление роли/ФИО/пароля (проверка нового хэша в БД), запрет передачи лишних полей (`username` $\rightarrow$ `422`) и `404`.
* `test_deactivate_blocks_access` — мягкая деактивация (`DELETE`) блокирует `/me` (`403`), с возможностью последующего восстановления через `PATCH`.
* `test_admin_cannot_demote_or_deactivate_self` — возврат `409` при попытке админа понизить или деактивировать самого себя.
* `test_admin_can_demote_another_admin` — снятие прав со второго админа мгновенно закрывает ему доступ.
* `test_last_active_admin_protected` — прямая проверка `UserAdminService` (`AdminProtectionError`) на запрет удаления/понижения последнего активного администратора (неактивный второй админ не считается).
* `test_driver_link` — привязка к карточке `Driver`, запрет привязки занятого водителя (`409`) или не к роли `driver` (`422`), `404` для несуществующего водителя, автоматическая отвязка при смене роли на `manager`.

---

## 5. Аналитика KPI, отчёты и экспорт CSV

### 5.1. `test_stats.py` — Сервис статистики и эндпоинты `/api/v1/stats` (19 функций / 23 кейса)
Файл: [`backend/tests/test_stats.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/tests/test_stats.py)

* **Unit-тесты чистых функций агрегации (`stats_service.py`) на эталонном DataFrame:**
  * `test_summary_kpi_exact_values` — точная сверка `total_orders`, `delivered`, `canceled`, `cancel_rate`, `avg`, `median` и `p90` времени доставки.
  * `test_summary_kpi_empty_frame` / `test_summary_kpi_all_canceled` — граничные случаи: 0 заказов и 100% отмен (`None` для времени доставки, без `ZeroDivisionError`).
  * `test_branch_load_exact_values` / `test_branch_load_empty` — доли `%`, отклонения от среднего (`deviation_from_mean`, `deviation_pct`), включение активного филиала без заказов (`include_ids`) и отсутствие `NaN` перед JSON-сериализацией.
  * `test_timeseries_day_fills_gaps` — проверка заполнения пустых дней нулями (`fill_gaps=True`).
  * `test_timeseries_week_and_hour` / `test_timeseries_empty_and_bad_granularity` — группировка по неделям (с понедельника) и часам, `ValueError` при неизвестной гранулярности (`"month"`).
  * `test_aggregate_by_driver_and_hour_of_day` / `test_aggregate_empty_and_unknown_names` — многомерные группировки `driver` (включая `driver_id=None`), `["branch", "day"]`, `hour_of_day` и валидация неизвестных ключей/метрик.
* **Интеграционные тесты REST API (`/api/v1/stats/*`):**
  * `test_fetch_df_matches_hand_built_frame` — идентичность KPI из SQLite-репозитория и эталонного `DataFrame`.
  * `test_kpi_endpoint` *(3 роли)* — доступ `admin`, `manager`, `executive` к `/stats/kpi`.
  * `test_stats_roles` *(3 эндпоинта)* — `401` без токена и `403` для `driver` на всех `/stats/*`.
  * `test_kpi_date_filter_and_empty_period` — полуоткрытый интервал `[date_from; date_to)`, трактовка дат без `tzinfo` как UTC и пустой период.
  * `test_date_validation` — отклонение (`422`) периода с `date_from > date_to` и невалидного формата даты.
  * `test_branch_load_endpoint`, `test_kpi_branch_filter`, `test_timeseries_endpoint` — фильтрация по `branch_id`, исключение закрытых филиалов без заказов, проверка гранулярностей.
  * `test_openapi_documents_utc` — проверка наличия упоминания UTC в описании эндпоинтов в OpenAPI.

### 5.2. `test_reports.py` — Шаблоны отчётов, конструктор, CSV и миграция 0002 (19 тестов)
Файл: [`backend/tests/test_reports.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/tests/test_reports.py)

* **Валидация схем конфигурации:**
  * `test_schema_names_match_stats_service` — синхронность типов `ReportMetric` и `ReportGroupBy` со словарями `METRICS` и `GROUP_KEYS` в `stats_service`.
  * `test_config_validation` / `test_api_rejects_invalid_config` — автодедупликация метрик, сортировка фильтров и отклонение некорректных метрик, группировок, периодов и разделителей CSV (`422`).
* **Права доступа и CRUD шаблонов:**
  * `test_driver_and_anonymous_have_no_access` — `401`/`403` к шаблонам, предпросмотру и экспорту.
  * `test_other_users_template_is_forbidden` — изоляция личных шаблонов между менеджерами (`403`).
  * `test_executive_reads_and_exports_only` — роль `executive` может читать/экспортировать системные шаблоны и делать предпросмотр, но получает `403` на создание/изменение/удаление.
  * `test_system_templates_editable_only_by_admin` / `test_admin_manages_user_templates` — только `admin` создаёт и редактирует системные шаблоны и имеет доступ ко всем пользовательским.
  * `test_template_crud` / `test_template_name_conflict` — полный цикл CRUD, проверка конфликтов имён (`409`) в пределах одного владельца и среди системных шаблонов.
* **Сборка отчёта и экспорт CSV:**
  * `test_build_report_frame_reuses_aggregate` — совпадение цифр с `stats_service.aggregate`, подстановка имён филиалов и ФИО курьеров.
  * `test_resolve_period_default_days` / `test_preview_matches_stats_service` — вычисление периода из `default_period_days`, русские заголовки колонок `ReportColumn` в `POST /preview`.
  * `test_template_export_csv` / `test_adhoc_export_csv_comma` / `test_csv_helpers` — проверка `UTF-8 BOM`, разделителей `;` и `,`, локализованной запятой в числах, `CRLF`, ASCII-безопасного заголовка `Content-Disposition` с `filename*=UTF-8''` по RFC 5987 и санитизации имени файла в `report_filename()`.
* **Сидинг и миграция Alembic:**
  * `test_seed_system_templates_idempotent` — идемпотентность создания системных шаблонов и валидность их `config`.
  * `test_system_name_unique_in_model` / `test_migration_system_name_unique` — прогон реальных миграций Alembic (`upgrade head` и `downgrade 0001`), проверяющий частичный уникальный индекс `uq_report_templates_system_name` из ревизии `0002` (уникальность имён только при `is_system=True`).

---

## 6. ML-конвейер, графовые алгоритмы и рекомендации

### 6.1. `test_ml_pipeline.py` — QA unit-тесты генератора, K-Means и Дейкстры (10 тестов)
Файл: [`backend/tests/test_ml_pipeline.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/tests/test_ml_pipeline.py) *(QA-задача Issue #25, Климов М.Д.)*

* **Генератор заказов (`generate_orders`):**
  * `test_generate_orders_schema_and_types` — проверка всех 8 колонок и количества строк в сгенерированном CSV.
  * `test_generate_orders_reproducibility` — воспроизводимость при одинаковом `seed` и различие при разных `seed`.
  * `test_generate_orders_business_logic_consistency` — координаты в границах Нижнего Новгорода (`56.15..56.45`, `43.70..44.20`), `branch_id` в `1..7`, `driver_id` в `1..20`, наличие `delivery_time_minutes` (`15..60`) строго у `Delivered` и `NaN` у `Canceled`.
  * `test_generate_orders_empty_or_small` — граничный случай `num_orders=1` (`ORD-0001`).
* **Кластеризация K-Means (`KMeansAnalyzer`):**
  * `test_kmeans_analyzer_empty_database_returns_empty_list` — возврат `[]` на пустой БД без падения.
  * `test_kmeans_analyzer_fewer_orders_than_clusters_handled` — адаптация числа кластеров при `len(df) < n_clusters`.
  * `test_kmeans_analyzer_output_contract_and_order_sum` — проверка схемы словаря каждой зоны и равенства суммы `order_count` исходному числу заказов.
* **Маршрутизация Дейкстры (`RoutingService`):**
  * `test_routing_service_no_active_branches` — возврат `None`, если все филиалы неактивны.
  * `test_routing_service_score_formula_and_queue_weight` — проверка формулы `score = travel_time_minutes - queue * 2` (более дальний филиал с большой очередью выигрывает у ближнего пустого).
  * `test_routing_service_unreachable_branch_ignored` — игнорирование изолированной вершины без пути в графе (исключение `NetworkXNoPath` не роняет расчёт).

### 6.2. `test_ml_services.py` — Интеграция ML-сервисов с БД (3 теста)
Файл: [`backend/tests/test_ml_services.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/tests/test_ml_services.py) *(Ахметов Д.Д.)*

* `test_haversine_distance` — нулевое расстояние в одной точке и реальная дистанция (~14 км) между центром Нижнего Новгорода и Автозаводом.
* `test_kmeans_analyzer_reads_orders_and_branches_from_db` — сквозная проверка чтения филиалов (исключение неактивных) и доставленных заказов из БД с получением всех трёх целевых рекомендаций (`«Филиал рентабелен»`, `«Закрыть филиал»`, `«Открыть филиал»`).
* `test_routing_service_reads_and_refreshes_branches_from_db` — проверка автоматического пересчёта выбора филиала при изменении `current_queue` в таблице `branches` в БД.

### 6.3. `test_recommendations.py` — Рекомендации водителю/менеджменту и `GraphRegistry` (21 функция / 27 кейсов)
Файл: [`backend/tests/test_recommendations.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/tests/test_recommendations.py)

* **Алгоритм `FastRoutingService` и `dijkstra_to_targets`:**
  * `test_dijkstra_to_targets_known_path` — выбор минимального из параллельных рёбер и восстановление пути по предкам.
  * `test_fast_path_matches_original_routing_service` *(4 параметризованных сценария)* — строгая эквивалентность результатов `FastRoutingService` и исходного `RoutingService.get_driver_recommendation()`.
  * `test_fast_path_rejects_point_outside_graph` — генерация `PointOutsideGraphError` для координат в Москве (> 2 км от графа).
* **Жизненный цикл `GraphRegistry` и `lifespan`:**
  * `test_registry_replace_graph_recomputes_branch_cache` — атомарная замена снимка, инкремент версии, пересчёт кэша филиалов на новом снимке при неизменности старого снимка.
  * `test_registry_rejects_invalid_graph` — отказ загрузки пустого графа (`ValueError`).
  * `test_lifespan_loads_graph_from_pickle` / `test_lifespan_missing_graph_fails_without_download` — фоновая загрузка графа при старте приложения из `.pkl`, переход в `READY` или `FAILED` без обращения к OSM и перевод `/health/ready` и рекомендаций в `503`.
  * `test_health_graph_optional_when_startup_loading_disabled` — режим `LOAD_GRAPH_ON_STARTUP=False`.
* **Эндпоинты `/recommendations/*` и `/branches/*`:**
  * `test_driver_recommendation` — структура `DriverRecommendation`, координаты маршрута и время расчёта.
  * `test_driver_recommendation_503_while_loading` / `test_driver_recommendation_503_when_not_loaded` — возврат `503` с заголовком `Retry-After: 30`.
  * `test_driver_recommendation_errors` *(4 параметризованных кейса)* — `422` (точка вне графа, неверная широта, отсутствие параметра) и `404` (маршрут до изолированной вершины не найден).
  * `test_driver_recommendation_roles` — `401` без токена, `403` для `executive`.
  * `test_queue_update_changes_recommendation`, `test_branch_queue_validation_and_roles`, `test_list_branches` — изменение очереди через `PATCH /branches/{id}/queue` меняет маршрут курьера; валидация `current_queue >= 0`, RBAC и фильтрация неактивных филиалов.
  * `test_driver_map_returns_html` — возврат HTML-карты Leaflet без засорения папки `data/` временными файлами.
* **Кластеризация `/recommendations/branches`:**
  * `test_branch_recommendations`, `test_branch_recommendations_period_and_errors`, `test_branch_recommendations_roles`, `test_branch_map_returns_html` — расчёт зон по периоду, ошибка `422` при нехватке заказов (`n_clusters > orders_count`) и неверных границах дат, проверка RBAC (`driver` $\rightarrow$ `403`) и генерация HTML-карты кластеров.

### 6.4. `test_admin_graph.py` — Администрирование дорожного графа `/admin/graph` (22 функции / 38 кейсов)
Файл: [`backend/tests/test_admin_graph.py`](file:///g:/SHKODING%20G/Pizza-Analysis-System/backend/tests/test_admin_graph.py)

* **Доступ и диагностика:**
  * `test_graph_endpoints_admin_only` — строгий доступ только для `admin` (`401`/`403` для остальных).
  * `test_info` — проверка ответа `GET /admin/graph/info` (`status`, `version`, `nodes`, `edges`, `bbox`, `file_exists`, `upload_max_mb`).
* **Обновление весов пробок (`POST /admin/graph/weights`):**
  * `test_weights_change_recommendation_and_persist` — обновление весов по CSV (`multiplier=10`) меняет рекомендуемый филиал для водителя, сохраняет исходный `travel_time_base` (множитель не накапливается при повторной загрузке), снимает пробки через JSON (`multiplier=1`) и атомарно записывает `.pkl` без `.tmp`.
  * `test_weights_travel_time_with_key` — точечное обновление одного из параллельных рёбер по ключу `key`.
  * `test_weights_skipped_reasons` / `test_weights_all_invalid_keeps_graph` — детальный отчёт о 8 причинах пропуска строк (нет узла/ребра/ключа, некорректный вес $\le 0$, заданы оба поля) и усечение списка до 50 причин (`skipped_truncated=True`) без изменения версии графа, если все строки битые.
  * `test_weights_bad_files` *(7 параметризованных кейсов)* — ошибки `422` на неверные CSV/JSON/кодировку и `415` на `.pkl` / бинарный pickle.
  * `test_weights_without_graph_503` — возврат `503`, если граф ещё не загружен в память.
* **Загрузка и перечитывание графа (`/upload`, `/reload`):**
  * `test_upload_graphml`, `test_upload_graphml_with_string_ids`, `test_upload_osmnx_graphml` — загрузка GraphML (в т.ч. со строковыми ID и в формате OSMnx) с восстановлением числовых типов координат и немедленным изменением маршрутизации.
  * `test_upload_node_link` *(2 кейса: `"edges"` и `"links"`)* и `test_upload_node_link_undirected_becomes_directed` — конвертация неориентированного JSON-графа в направленный `MultiDiGraph`.
  * `test_upload_rejects_pickle` — блокировка небезопасной десериализации `pickle` даже при маскировке расширения под `.json`/`.graphml` (проверка магического байта протокола `0x80` $\rightarrow$ `415`).
  * `test_upload_invalid_graph_422` *(10 параметризованных кейсов)* и `test_upload_validation_errors_listed` — отклонение графов без `travel_time`, без координат `x`/`y`, с отрицательным временем проезда, битым XML/JSON или пустыми узлами; возврат списка всех ошибок валидации.
  * `test_upload_unknown_format_415`, `test_upload_too_large_413`, `test_upload_while_loading_409` — контроль неподдерживаемых форматов (`415`), лимита `GRAPH_UPLOAD_MAX_MB` (`413`) и конфликта при фоновой загрузке (`409`).
  * `test_persist_failure_keeps_graph` / `test_persist_graph_atomic` — при сбое `os.replace` (эмуляция переполнения диска) прежний граф в памяти сохраняется нетронутым, а временный файл удаляется (`500`).
  * `test_reload` — перечитывание `.pkl` с диска (`404` при отсутствии файла, `422` при битом файле с сохранением текущей рабочей версии графа в памяти).

---

## 7. Smoke-тестирование и CI/CD-пайплайн

### 7.1. Smoke-тест развёртывания (`scripts/smoke-test.sh`)
Файл: [`scripts/smoke-test.sh`](file:///g:/SHKODING%20G/Pizza-Analysis-System/scripts/smoke-test.sh)

Используется при ручном и автоматическом деплое контейнеров на тестовый VPS. В цикле (до `SMOKE_ATTEMPTS=30` попыток с паузой `SMOKE_DELAY_SECONDS=2` сек.) опрашивает через `curl --fail` эндпоинт readiness-пробы `http://127.0.0.1:8000/api/v1/health/ready`, убеждаясь, что PostgreSQL и FastAPI полностью поднялись и готовы принимать запросы. При неудаче всех попыток возвращает код `1` и останавливает деплой-пайплайн.

### 7.2. Автоматический запуск в GitHub Actions и локально

1. **Pull Request CI** ([`.github/workflows/ci.yml`](file:///g:/SHKODING%20G/Pizza-Analysis-System/.github/workflows/ci.yml)) — обязательная проверка для PR в `main` на Python 3.12:
   * `ruff check --output-format=github backend` — статический анализ кода;
   * `ruff format --check backend` — проверка единого форматирования;
   * `pytest -q` — полный прогон всех 181 автотестов.
2. **Continuous Deployment на тестовый VPS** ([`.github/workflows/deploy-test.yml`](file:///g:/SHKODING%20G/Pizza-Analysis-System/.github/workflows/deploy-test.yml)) — запускается при `push` в `main`: сначала повторно прогоняет `ruff` + `pytest -q`, затем обновляет код на сервере, пересобирает стек `docker compose --env-file .env up --detach --build --remove-orphans` и запускает `sh scripts/smoke-test.sh`.

#### Локальный запуск из корня репозитория

```bash
# Полный прогон всех 181 тестов
pytest -q

# Подробный вывод по каждому тесту
pytest -v

# Запуск отдельного модуля (например, QA-тестов ML-конвейера)
pytest -v backend/tests/test_ml_pipeline.py

# Проверка линтера и форматирования перед коммитом
ruff check backend
ruff format --check backend
```
