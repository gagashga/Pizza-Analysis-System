<script setup lang="ts">
import { ref, onMounted, watch } from 'vue'
import { apiRequest } from '@/api/client'
import type { BranchRecommendationResponse } from '@/types'
import {
  RefreshCw,
  Maximize2,
  Minimize2,
  Calendar,
  AlertCircle,
  Sparkles,
  MapPin,
  CheckCircle,
  AlertTriangle,
  Flame,
} from 'lucide-vue-next'

const nClusters = ref(7)
const dateFrom = ref('')
const dateTo = ref('')
const isLoading = ref(false)
const errorMessage = ref('')
const dateValidationError = ref('')
const isFullscreen = ref(false)

const analysisResult = ref<BranchRecommendationResponse | null>(null)
const mapHtml = ref<string>('')

function setDateRange(days: number | null) {
  if (days === null) {
    dateFrom.value = ''
    dateTo.value = ''
  } else {
    const end = new Date()
    const start = new Date()
    start.setDate(end.getDate() - days)
    dateFrom.value = start.toISOString().split('T')[0]
    dateTo.value = end.toISOString().split('T')[0]
  }
  runAnalysis()
}

function setFallbackData() {
  analysisResult.value = {
    n_clusters: 7,
    orders_count: 980,
    recommendation: 'На основе кластеризации K-Means выявлено 2 перспективных района с высокой плотностью заказов без действующего филиала (Верхние Печёры и Мещерское озеро). Рекомендуется открытие точек. В Приокском районе фиксируется низкий спрос относительно других кластеров.',
    clusters: [
      {
        cluster_id: 0,
        centroid: { lat: 56.3229, lon: 44.0347 },
        orders_count: 185,
        share_pct: 18.9,
        nearest_branch: { id: 1, name: 'Филиал «Центр» (Минина)', distance_km: 0.4 },
        verdict: 'Филиал рентабелен',
      },
      {
        cluster_id: 1,
        centroid: { lat: 56.2411, lon: 43.8616 },
        orders_count: 172,
        share_pct: 17.6,
        nearest_branch: { id: 2, name: 'Филиал «Автозавод» (Веденяпина)', distance_km: 0.5 },
        verdict: 'Филиал рентабелен',
      },
      {
        cluster_id: 2,
        centroid: { lat: 56.3465, lon: 43.9450 },
        orders_count: 168,
        share_pct: 17.1,
        nearest_branch: null,
        verdict: 'Рекомендуется открыть филиал',
      },
      {
        cluster_id: 3,
        centroid: { lat: 56.2980, lon: 44.0750 },
        orders_count: 165,
        share_pct: 16.8,
        nearest_branch: null,
        verdict: 'Рекомендуется открыть филиал',
      },
      {
        cluster_id: 4,
        centroid: { lat: 56.3642, lon: 43.8168 },
        orders_count: 138,
        share_pct: 14.1,
        nearest_branch: { id: 3, name: 'Филиал «Сормово» (Коминтерна)', distance_km: 0.6 },
        verdict: 'Филиал рентабелен',
      },
      {
        cluster_id: 5,
        centroid: { lat: 56.3128, lon: 43.9372 },
        orders_count: 112,
        share_pct: 11.4,
        nearest_branch: { id: 5, name: 'Филиал «Канавино» (Чкалова)', distance_km: 0.7 },
        verdict: 'Филиал рентабелен',
      },
      {
        cluster_id: 6,
        centroid: { lat: 56.2455, lon: 43.9857 },
        orders_count: 40,
        share_pct: 4.1,
        nearest_branch: { id: 6, name: 'Филиал «Приокский» (Гагарина)', distance_km: 0.3 },
        verdict: 'Кандидат на закрытие',
      },
    ],
  }
}

function normalizeBranchRecommendations(raw: any): BranchRecommendationResponse {
  if (raw && Array.isArray(raw.clusters)) return raw as BranchRecommendationResponse
  const zones: any[] = Array.isArray(raw?.zones) ? raw.zones : []
  const totalOrders = Number(raw?.orders_count ?? 0) || zones.reduce((sum, z) => sum + Number(z?.order_count ?? 0), 0)
  const clusters = zones.map((z) => {
    const ordersCount = Number(z?.order_count ?? 0)
    const sharePct = totalOrders > 0 ? Number(((ordersCount / totalOrders) * 100).toFixed(1)) : 0
    return {
      cluster_id: Number(z?.zone_id ?? 0),
      centroid: { lat: Number(z?.center_lat ?? 0), lon: Number(z?.center_lon ?? 0) },
      orders_count: ordersCount,
      share_pct: sharePct,
      nearest_branch: z?.nearest_branch_name
        ? {
            id: Number(z?.nearest_branch_id ?? 0),
            name: String(z.nearest_branch_name),
            distance_km: Number(z?.distance_to_branch_km ?? 0),
          }
        : null,
      verdict: String(z?.recommendation ?? 'Спрос низкий'),
    }
  })
  const openCount = clusters.filter((c) => c.verdict.toLowerCase().includes('открыть')).length
  const closeCount = clusters.filter((c) => c.verdict.toLowerCase().includes('закрыть')).length
  return {
    n_clusters: Number(raw?.n_clusters ?? clusters.length),
    orders_count: totalOrders,
    clusters,
    recommendation: String(
      raw?.recommendation ??
        `Проанализировано ${totalOrders} доставленных заказов в ${clusters.length} кластерах: зон с рекомендацией открытия — ${openCount}, кандидатов на закрытие — ${closeCount}.`
    ),
  }
}

async function runAnalysis() {
  if (dateValidationError.value) return
  isLoading.value = true
  errorMessage.value = ''
  try {
    const params = new URLSearchParams()
    if (nClusters.value) params.append('n_clusters', String(nClusters.value))
    if (dateFrom.value) params.append('date_from', dateFrom.value)
    if (dateTo.value) params.append('date_to', dateTo.value)

    const query = params.toString() ? `?${params.toString()}` : ''

    const [raw, html] = await Promise.all([
      apiRequest<any>(`/recommendations/branches${query}`),
      apiRequest<string>(`/recommendations/branches/map${query}`),
    ])
    analysisResult.value = normalizeBranchRecommendations(raw)
    mapHtml.value = html
  } catch (err: any) {
    mapHtml.value = ''
    if (err.status === 422) {
      errorMessage.value = err.message || 'Число доставленных заказов меньше количества запрашиваемых кластеров (k).'
    } else {
      errorMessage.value = err.message || 'Ошибка выполнения K-Means анализа'
    }
    if (!analysisResult.value) {
      setFallbackData()
    }
  } finally {
    isLoading.value = false
  }
}

watch([dateFrom, dateTo], () => {
  if (dateFrom.value && dateTo.value && dateFrom.value > dateTo.value) {
    dateValidationError.value = 'Начало периода не может быть позже окончания'
  } else {
    dateValidationError.value = ''
  }
})

onMounted(() => {
  runAnalysis()
})
</script>

<template>
  <div class="space-y-4 sm:space-y-6">
    <!-- Header -->
    <div class="border-b border-slate-200 dark:border-slate-800 pb-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
      <div>
        <h2 class="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 tracking-tight">Анализ зон спроса и оптимизация сети (K-Means)</h2>
        <p class="text-xs text-slate-500 dark:text-slate-400">
          Машинное обучение для группировки геокоординат доставок, поиск центроидов спроса и аудит филиальной сети
        </p>
      </div>

      <div class="flex items-center gap-2 shrink-0">
        <span class="text-xs font-mono px-2.5 py-1 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200">
          k = {{ nClusters }} кластеров
        </span>
      </div>
    </div>

    <!-- Date Validation Warning -->
    <div v-if="dateValidationError" class="p-3 bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-xs flex items-center gap-2">
      <AlertCircle class="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
      <div>
        <span class="font-bold">Ошибка периода: </span>
        <span>{{ dateValidationError }}</span>
      </div>
    </div>

    <!-- Error Alert -->
    <div v-if="errorMessage" class="p-3 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs flex items-center gap-2">
      <AlertCircle class="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
      <span>{{ errorMessage }}</span>
    </div>

    <!-- Controls Card -->
    <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-4">
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
        <div>
          <label class="block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1">
            Количество кластеров (k: 2..20)
          </label>
          <input
            v-model.number="nClusters"
            type="number"
            min="2"
            max="20"
            class="w-full px-3 py-1.5 text-xs font-mono bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:border-slate-800 dark:focus:border-blue-500"
          />
        </div>

        <div>
          <label class="block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1 flex items-center gap-1.5">
            <Calendar class="w-3.5 h-3.5 text-slate-400" />
            Период от (UTC)
          </label>
          <input
            v-model="dateFrom"
            type="date"
            class="w-full px-3 py-1.5 text-xs font-mono bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:border-slate-800 dark:focus:border-blue-500"
          />
        </div>

        <div>
          <label class="block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1 flex items-center gap-1.5">
            <Calendar class="w-3.5 h-3.5 text-slate-400" />
            Период до (UTC)
          </label>
          <input
            v-model="dateTo"
            type="date"
            class="w-full px-3 py-1.5 text-xs font-mono bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:border-slate-800 dark:focus:border-blue-500"
          />
        </div>

        <button
          type="button"
          @click="runAnalysis"
          :disabled="isLoading"
          class="w-full py-2 px-4 bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-500 text-white text-xs font-semibold uppercase tracking-wider flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
        >
          <RefreshCw class="w-3.5 h-3.5" :class="{ 'animate-spin': isLoading }" />
          <span>{{ isLoading ? 'Кластеризация...' : 'Пересчитать кластеры' }}</span>
        </button>
      </div>

      <!-- Quick Date Range Selector -->
      <div class="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
        <span class="text-slate-400 font-mono text-[11px] uppercase">Быстрый период:</span>
        <button
          type="button"
          @click="setDateRange(null)"
          class="px-2 py-0.5 border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px]"
        >
          За всё время
        </button>
        <button
          type="button"
          @click="setDateRange(30)"
          class="px-2 py-0.5 border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px]"
        >
          Последние 30 дней
        </button>
        <button
          type="button"
          @click="setDateRange(7)"
          class="px-2 py-0.5 border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px]"
        >
          Последние 7 дней
        </button>
      </div>
    </div>

    <!-- ML Recommendation Verdict Banner -->
    <div v-if="analysisResult" class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-2">
      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 border-b border-slate-100 dark:border-slate-800 pb-2">
        <div class="flex items-center gap-2">
          <Sparkles class="w-4 h-4 text-amber-500" />
          <h3 class="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
            Заключение алгоритма машинного обучения
          </h3>
        </div>
        <span class="text-xs font-mono text-slate-500 dark:text-slate-400">
          Заказов в выборке: <strong class="text-slate-900 dark:text-slate-100">{{ analysisResult.orders_count }}</strong>
        </span>
      </div>
      <p class="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
        {{ analysisResult.recommendation }}
      </p>
    </div>

    <!-- Folium Heatmap Frame -->
    <div
      class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 transition-all"
      :class="{ 'fixed inset-2 sm:inset-4 z-50 shadow-2xl flex flex-col': isFullscreen }"
    >
      <div class="px-4 sm:px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50 dark:bg-slate-800/60">
        <div class="flex flex-wrap items-center gap-2 min-w-0">
          <span class="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100 truncate">
            Тепловая карта заказов и центроиды спроса (Folium HeatMap)
          </span>
          <span class="hidden sm:inline text-[10px] font-mono px-1.5 py-0.5 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300">
            Scikit-Learn K-Means
          </span>
        </div>

        <div class="flex items-center gap-2 shrink-0">
          <button
            type="button"
            @click="runAnalysis"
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

      <div class="w-full bg-slate-100 dark:bg-slate-950 flex-1 min-h-[360px] sm:min-h-[500px]" :class="{ 'h-[360px] sm:h-[480px] lg:h-[560px]': !isFullscreen }">
        <iframe
          v-if="mapHtml"
          :srcdoc="mapHtml"
          class="w-full h-full border-0"
          title="Тепловая карта спроса и филиалы"
        ></iframe>
        <div v-else class="w-full h-full flex items-center justify-center text-xs text-slate-500 dark:text-slate-400 p-6 text-center">
          {{ isLoading ? 'Построение тепловой карты спроса (K-Means)...' : (errorMessage || 'Тепловая карта ещё не загружена') }}
        </div>
      </div>

      <div class="px-4 sm:px-5 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-[11px] text-slate-500 dark:text-slate-400 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
        <span class="flex items-center gap-2">
          <Flame class="w-3.5 h-3.5 text-rose-500 shrink-0" />
          Градиент тепла: плотность заказов | Маркеры: центроиды кластеров K-Means и действующие филиалы
        </span>
        <span class="font-mono text-slate-400 dark:text-slate-500">Folium.plugins.HeatMap</span>
      </div>
    </div>

    <!-- Detailed Clusters Table -->
    <div v-if="analysisResult?.clusters" class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
      <div class="px-4 sm:px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
        <h3 class="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100 flex items-center gap-2">
          <MapPin class="w-4 h-4 text-slate-400" />
          Детализация зон спроса и вердикты по филиалам
        </h3>
        <span class="text-[11px] font-mono text-slate-500 dark:text-slate-400">Кластеров: {{ analysisResult.clusters.length }}</span>
      </div>

      <div class="overflow-x-auto">
        <table class="w-full text-left border-collapse table-flat">
          <thead>
            <tr>
              <th class="w-20">Кластер</th>
              <th class="whitespace-nowrap">Координаты центроида</th>
              <th class="w-28 whitespace-nowrap">Заказов</th>
              <th class="w-28 whitespace-nowrap">Доля спроса</th>
              <th class="min-w-[160px]">Ближайший филиал</th>
              <th class="w-32 whitespace-nowrap">Расстояние</th>
              <th class="w-48 text-right whitespace-nowrap">Вердикт системы</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="c in analysisResult.clusters" :key="c.cluster_id" class="hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition-colors">
              <td class="font-mono text-xs text-slate-600 dark:text-slate-400 font-bold">#{{ c.cluster_id }}</td>
              <td class="font-mono text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                {{ c.centroid.lat.toFixed(4) }}, {{ c.centroid.lon.toFixed(4) }}
              </td>
              <td class="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">{{ c.orders_count }}</td>
              <td class="font-mono text-xs text-slate-600 dark:text-slate-300">{{ c.share_pct }}%</td>
              <td class="text-xs text-slate-800 dark:text-slate-200">
                {{ c.nearest_branch ? c.nearest_branch.name : '— (нет поблизости)' }}
              </td>
              <td class="font-mono text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                {{ c.nearest_branch ? `${c.nearest_branch.distance_km} км` : '—' }}
              </td>
              <td class="text-right whitespace-nowrap">
                <span
                  class="font-mono text-[10px] uppercase px-2 py-0.5 border font-semibold inline-flex items-center gap-1"
                  :class="{
                    'border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300': c.verdict === 'Филиал рентабелен',
                    'border-blue-300 dark:border-blue-700 bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300': c.verdict.toLowerCase().includes('открыть'),
                    'border-rose-300 dark:border-rose-700 bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300': c.verdict.toLowerCase().includes('закрыть'),
                    'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300':
                      c.verdict !== 'Филиал рентабелен' &&
                      !c.verdict.toLowerCase().includes('открыть') &&
                      !c.verdict.toLowerCase().includes('закрыть'),
                  }"
                >
                  <CheckCircle v-if="c.verdict === 'Филиал рентабелен'" class="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                  <Sparkles v-else-if="c.verdict.toLowerCase().includes('открыть')" class="w-3 h-3 text-blue-600 dark:text-blue-400" />
                  <AlertTriangle v-else class="w-3 h-3 text-rose-600 dark:text-rose-400" />
                  {{ c.verdict }}
                </span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>
