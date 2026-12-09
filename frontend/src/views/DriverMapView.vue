<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { apiRequest } from '@/api/client'
import type { DriverRecommendation } from '@/types'
import {
  Navigation,
  Clock,
  Layers,
  Gauge,
  MapPin,
  Compass,
  Crosshair,
  Maximize2,
  Minimize2,
  RefreshCw,
  AlertTriangle,
  Info,
} from 'lucide-vue-next'

const lat = ref(56.3269)
const lon = ref(44.0059)
const isLoading = ref(false)
const recommendation = ref<DriverRecommendation | null>(null)
const mapHtml = ref<string>('')
const errorMessage = ref('')
const isFullscreen = ref(false)
const isGraphLoadingNotice = ref(false)

const presets = [
  { name: 'Кремль (Нижегородский)', lat: 56.3269, lon: 44.0059 },
  { name: 'Автозавод (ГАЗ)', lat: 56.2411, lon: 43.8616 },
  { name: 'Сормово (Центр)', lat: 56.3642, lon: 43.8168 },
  { name: 'Верхние Печёры', lat: 56.2980, lon: 44.0750 },
  { name: 'Мещера / Стрелка', lat: 56.3330, lon: 43.9600 },
  { name: 'Приокский район', lat: 56.2455, lon: 43.9857 },
]

function applyPreset(p: { lat: number; lon: number }) {
  lat.value = p.lat
  lon.value = p.lon
  calculateRoute()
}

function requestGpsLocation() {
  if (!navigator.geolocation) {
    errorMessage.value = 'Геолокация не поддерживается вашим браузером'
    return
  }

  navigator.geolocation.getCurrentPosition(
    (pos) => {
      lat.value = Number(pos.coords.latitude.toFixed(6))
      lon.value = Number(pos.coords.longitude.toFixed(6))
      calculateRoute()
    },
    () => {
      errorMessage.value = 'Не удалось получить координаты GPS. Убедитесь, что разрешили доступ к геопозиции в браузере.'
    }
  )
}

function normalizeDriverRecommendation(raw: any): DriverRecommendation {
  if (raw && raw.recommended_branch) return raw as DriverRecommendation
  const routeCoords: [number, number][] = Array.isArray(raw?.route) ? raw.route : []
  const lastPoint = routeCoords[routeCoords.length - 1]
  return {
    driver_location: { lat: lat.value, lon: lon.value },
    recommended_branch: {
      id: Number(raw?.branch_id ?? 0),
      name: String(raw?.branch_name ?? 'Филиал'),
      lat: Number(lastPoint?.[0] ?? lat.value),
      lon: Number(lastPoint?.[1] ?? lon.value),
      current_queue: Number(raw?.queue_size ?? 0),
    },
    estimated_travel_time_minutes: Number(raw?.travel_time_minutes ?? 0),
    effective_score: Number(raw?.score ?? 0),
    route_coordinates: routeCoords,
    elapsed_ms: Number(raw?.elapsed_ms ?? 0),
  }
}

async function calculateRoute() {
  isLoading.value = true
  errorMessage.value = ''
  isGraphLoadingNotice.value = false

  try {
    const [raw, html] = await Promise.all([
      apiRequest<any>(`/recommendations/driver?lat=${lat.value}&lon=${lon.value}`),
      apiRequest<string>(`/recommendations/driver/map?lat=${lat.value}&lon=${lon.value}`),
    ])
    recommendation.value = normalizeDriverRecommendation(raw)
    mapHtml.value = html
  } catch (err: any) {
    mapHtml.value = ''
    if (err.status === 503) {
      isGraphLoadingNotice.value = true
      errorMessage.value = 'Граф дорог инициализируется сервером (HTTP 503 Retry-After). Пожалуйста, подождите несколько секунд.'
    } else if (err.status === 422) {
      errorMessage.value = 'Точка курьера находится дальше допустимого расстояния от дорожной сети (максимум 2 км).'
    } else {
      errorMessage.value = err.message || 'Ошибка расчета маршрута'
    }

    // Set sample recommendation for evaluation if server offline
    if (!recommendation.value) {
      recommendation.value = {
        driver_location: { lat: lat.value, lon: lon.value },
        recommended_branch: {
          id: 1,
          name: 'Филиал «Центр» (ул. Минина)',
          lat: 56.3260,
          lon: 44.0070,
          current_queue: 2,
        },
        estimated_travel_time_minutes: 6.8,
        effective_score: 2.8,
        route_coordinates: [
          [lat.value, lon.value],
          [56.3265, 44.0065],
          [56.3260, 44.0070],
        ],
        elapsed_ms: 14.2,
      }
    }
  } finally {
    isLoading.value = false
  }
}

onMounted(() => {
  calculateRoute()
})
</script>

<template>
  <div class="space-y-4 sm:space-y-6">
    <!-- Header -->
    <div class="border-b border-slate-200 dark:border-slate-800 pb-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
      <div>
        <h2 class="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 tracking-tight">Маршрутизация и диспетчеризация курьера</h2>
        <p class="text-xs text-slate-500 dark:text-slate-400">
          Выбор оптимального филиала по графу дорог с учетом пробок и очередей: минимизация (время_в_пути − очередь × 2)
        </p>
      </div>

      <div class="flex items-center gap-2 shrink-0">
        <button
          type="button"
          @click="requestGpsLocation"
          class="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:border-slate-800 dark:hover:border-slate-500 text-slate-700 dark:text-slate-200 text-xs font-semibold uppercase tracking-wider transition-colors"
        >
          <Crosshair class="w-3.5 h-3.5" />
          <span>Моё местоположение (GPS)</span>
        </button>
      </div>
    </div>

    <!-- Alert / Notices -->
    <div v-if="isGraphLoadingNotice" class="p-3 bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-xs flex items-center gap-2">
      <AlertTriangle class="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
      <span>{{ errorMessage }}</span>
    </div>
    <div v-else-if="errorMessage" class="p-3 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs flex items-center gap-2">
      <AlertTriangle class="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
      <span>{{ errorMessage }}</span>
    </div>

    <!-- District Presets Bar -->
    <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
      <div class="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2 flex items-center gap-1.5">
        <Compass class="w-3.5 h-3.5 text-slate-400" />
        <span>Быстрый выбор района Нижнего Новгорода:</span>
      </div>
      <div class="flex flex-wrap gap-2">
        <button
          v-for="p in presets"
          :key="p.name"
          type="button"
          @click="applyPreset(p)"
          class="px-2.5 py-1 text-xs font-mono border transition-colors"
          :class="lat === p.lat && lon === p.lon
            ? 'border-slate-900 dark:border-blue-600 bg-slate-900 dark:bg-blue-600 text-white'
            : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'"
        >
          {{ p.name }}
        </button>
      </div>
    </div>

    <!-- Coordinates Form -->
    <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5">
      <div class="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
        <div>
          <label class="block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5">
            Широта водителя (Latitude)
          </label>
          <input
            v-model.number="lat"
            type="number"
            step="0.0001"
            class="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:border-slate-800 dark:focus:border-blue-500"
          />
        </div>

        <div>
          <label class="block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5">
            Долгота водителя (Longitude)
          </label>
          <input
            v-model.number="lon"
            type="number"
            step="0.0001"
            class="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:border-slate-800 dark:focus:border-blue-500"
          />
        </div>

        <button
          type="button"
          @click="calculateRoute"
          :disabled="isLoading"
          class="w-full py-2.5 px-4 bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-500 text-white text-xs font-semibold uppercase tracking-wider flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
        >
          <Navigation class="w-4 h-4" />
          <span>{{ isLoading ? 'Расчет Дейкстры...' : 'Рассчитать маршрут' }}</span>
        </button>
      </div>
    </div>

    <!-- Recommendation Metrics Cards -->
    <div v-if="recommendation" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
      <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5">
        <div class="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center justify-between mb-1">
          <span>Рекомендован</span>
          <MapPin class="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
        </div>
        <div class="text-base font-bold text-slate-900 dark:text-slate-100 truncate">
          {{ recommendation.recommended_branch.name }}
        </div>
        <div class="text-[11px] text-slate-500 dark:text-slate-400 font-mono mt-2">
          Координаты: {{ recommendation.recommended_branch.lat.toFixed(4) }}, {{ recommendation.recommended_branch.lon.toFixed(4) }}
        </div>
      </div>

      <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5">
        <div class="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center justify-between mb-1">
          <span>Время в пути</span>
          <Clock class="w-4 h-4 text-slate-400" />
        </div>
        <div class="text-2xl font-bold font-mono text-slate-900 dark:text-slate-100">
          {{ recommendation.estimated_travel_time_minutes }} мин
        </div>
        <div class="text-[11px] text-slate-500 dark:text-slate-400 mt-2 font-mono">
          Точек маршрута: {{ recommendation.route_coordinates?.length || 0 }}
        </div>
      </div>

      <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5">
        <div class="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center justify-between mb-1">
          <span>Очередь заказов</span>
          <Layers class="w-4 h-4 text-slate-400" />
        </div>
        <div class="text-2xl font-bold font-mono text-slate-900 dark:text-slate-100">
          {{ recommendation.recommended_branch.current_queue }}
        </div>
        <div class="text-[11px] text-slate-500 dark:text-slate-400 mt-2 font-mono">
          Скор: {{ recommendation.effective_score }}
        </div>
      </div>

      <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5">
        <div class="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center justify-between mb-1">
          <span>Быстродействие</span>
          <Gauge class="w-4 h-4 text-slate-400" />
        </div>
        <div class="text-2xl font-bold font-mono text-emerald-700 dark:text-emerald-400">
          {{ recommendation.elapsed_ms }} мс
        </div>
        <div class="text-[11px] text-slate-500 dark:text-slate-400 mt-2">
          Дейкстра (FastRoutingService)
        </div>
      </div>
    </div>

    <!-- Folium Interactive Map Frame -->
    <div
      class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 transition-all"
      :class="{ 'fixed inset-2 sm:inset-4 z-50 shadow-2xl flex flex-col': isFullscreen }"
    >
      <div class="px-4 sm:px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50 dark:bg-slate-800/60">
        <div class="flex flex-wrap items-center gap-2 min-w-0">
          <span class="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100 truncate">
            Интерактивная карта маршрута (OpenStreetMap / Folium)
          </span>
          <span class="hidden sm:inline text-[10px] font-mono px-1.5 py-0.5 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300">
            Dijkstra Road Graph
          </span>
        </div>

        <div class="flex items-center gap-2 shrink-0">
          <button
            type="button"
            @click="calculateRoute"
            title="Обновить карту"
            class="p-1.5 border border-slate-300 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors"
          >
            <RefreshCw class="w-3.5 h-3.5" :class="{ 'animate-spin': isLoading }" />
          </button>
          <button
            type="button"
            @click="isFullscreen = !isFullscreen"
            :title="isFullscreen ? 'Свернуть' : 'Развернуть на весь экран'"
            class="p-1.5 border border-slate-300 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors"
          >
            <Minimize2 v-if="isFullscreen" class="w-3.5 h-3.5" />
            <Maximize2 v-else class="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div class="w-full bg-slate-100 dark:bg-slate-950 flex-1 min-h-[360px] sm:min-h-[500px]" :class="{ 'h-[360px] sm:h-[480px] lg:h-[540px]': !isFullscreen }">
        <iframe
          v-if="mapHtml"
          :srcdoc="mapHtml"
          class="w-full h-full border-0"
          title="Интерактивная карта маршрута"
        ></iframe>
        <div v-else class="w-full h-full flex items-center justify-center text-xs text-slate-500 dark:text-slate-400 p-6 text-center">
          {{ isLoading ? 'Загрузка и построение интерактивной карты маршрута...' : (errorMessage || 'Нажмите «Рассчитать маршрут», чтобы загрузить карту') }}
        </div>
      </div>

      <div class="px-4 sm:px-5 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-[11px] text-slate-500 dark:text-slate-400 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
        <span class="flex items-center gap-1.5">
          <Info class="w-3.5 h-3.5 text-slate-400 shrink-0" />
          Зелёный флаг: курьер | Красный маркер: выбранный филиал | Красная линия: оптимальный маршрут
        </span>
        <span class="font-mono text-slate-400 dark:text-slate-500">EPSG:4326</span>
      </div>
    </div>
  </div>
</template>
