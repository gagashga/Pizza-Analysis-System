<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useThemeStore } from '@/stores/theme'
import {
  LayoutDashboard,
  Navigation,
  MapPin,
  FileSpreadsheet,
  Users,
  Network,
  LogOut,
  Menu,
  X,
  Sun,
  Moon,
} from 'lucide-vue-next'

const router = useRouter()
const route = useRoute()
const authStore = useAuthStore()
const themeStore = useThemeStore()

const isSidebarOpen = ref(false)

const navigationItems = [
  {
    name: 'Аналитика и KPI',
    path: '/dashboard',
    icon: LayoutDashboard,
    roles: ['admin', 'manager', 'executive'],
  },
  {
    name: 'Рекомендации курьеру',
    path: '/map/driver',
    icon: Navigation,
    roles: ['admin', 'manager', 'driver'],
  },
  {
    name: 'Зоны спроса (K-Means)',
    path: '/map/branches',
    icon: MapPin,
    roles: ['admin', 'manager', 'executive'],
  },
  {
    name: 'Отчеты и экспорт',
    path: '/reports',
    icon: FileSpreadsheet,
    roles: ['admin', 'manager', 'executive'],
  },
  {
    name: 'Управление доступом',
    path: '/admin/users',
    icon: Users,
    roles: ['admin'],
  },
  {
    name: 'Граф дорог и пробки',
    path: '/admin/graph',
    icon: Network,
    roles: ['admin'],
  },
]

const filteredNav = computed(() => {
  const currentRole = authStore.role || 'driver'
  return navigationItems.filter(item => item.roles.includes(currentRole))
})

const currentTitle = computed(() => {
  const current = navigationItems.find(i => i.path === route.path)
  return current ? current.name : 'Панель управления'
})

watch(
  () => route.path,
  () => {
    isSidebarOpen.value = false
  }
)

function handleLogout() {
  authStore.logout()
  router.push('/login')
}
</script>

<template>
  <div class="flex h-[100dvh] bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 antialiased font-sans overflow-hidden transition-colors duration-150">
    <!-- Mobile Backdrop -->
    <div
      v-if="isSidebarOpen"
      @click="isSidebarOpen = false"
      class="fixed inset-0 z-40 bg-slate-950/60 backdrop-blur-[1px] md:hidden"
    ></div>

    <!-- Sidebar (off-canvas on mobile, fixed width on desktop) -->
    <aside
      class="fixed inset-y-0 left-0 z-50 w-64 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col justify-between shrink-0 transform transition-transform duration-200 ease-out md:static md:translate-x-0"
      :class="isSidebarOpen ? 'translate-x-0' : '-translate-x-full'"
    >
      <div>
        <!-- Logo / Brand Header -->
        <div class="h-16 px-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <div class="text-[10px] font-bold tracking-widest uppercase text-slate-400 dark:text-slate-500">
              СИСТЕМА АНАЛИЗА
            </div>
            <div class="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              NewFastPizza
            </div>
          </div>
          <div class="flex items-center gap-2">
            <span class="text-[10px] font-mono uppercase bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 px-1.5 py-0.5 border border-slate-200 dark:border-slate-700">
              v0.1
            </span>
            <button
              type="button"
              @click="isSidebarOpen = false"
              aria-label="Закрыть меню"
              class="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 md:hidden"
            >
              <X class="w-4 h-4" />
            </button>
          </div>
        </div>

        <!-- Navigation Links -->
        <nav class="py-4 px-2 space-y-1">
          <RouterLink
            v-for="item in filteredNav"
            :key="item.path"
            :to="item.path"
            class="flex items-center gap-3 px-3 py-2.5 md:py-2 text-xs font-medium transition-colors border-l-2"
            :class="[
              route.path === item.path
                ? 'border-slate-900 dark:border-blue-400 bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white font-semibold'
                : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800/60'
            ]"
          >
            <component
              :is="item.icon"
              class="w-4 h-4 shrink-0"
              :class="route.path === item.path ? 'text-slate-900 dark:text-blue-400' : 'text-slate-500 dark:text-slate-400'"
            />
            <span>{{ item.name }}</span>
          </RouterLink>
        </nav>
      </div>

      <!-- Bottom User info in sidebar -->
      <div class="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/80">
        <div class="flex items-center justify-between">
          <div class="truncate mr-2">
            <div class="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
              {{ authStore.user?.full_name || authStore.user?.username || 'Оператор' }}
            </div>
            <div class="text-[10px] uppercase font-mono tracking-wider text-slate-500 dark:text-slate-400">
              {{ authStore.role || 'Пользователь' }}
            </div>
          </div>
          <button
            type="button"
            @click="handleLogout"
            title="Выйти из системы"
            class="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-white dark:hover:bg-slate-800 border border-transparent hover:border-slate-200 dark:hover:border-slate-700 transition-colors"
          >
            <LogOut class="w-4 h-4" />
          </button>
        </div>
      </div>
    </aside>

    <!-- Main Workspace -->
    <div class="flex-1 flex flex-col min-w-0 overflow-hidden">
      <!-- Topbar Header -->
      <header class="h-14 sm:h-16 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-3 sm:px-6 flex items-center justify-between gap-2 shrink-0">
        <div class="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            @click="isSidebarOpen = true"
            aria-label="Открыть меню"
            class="p-1.5 border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 md:hidden shrink-0"
          >
            <Menu class="w-4 h-4" />
          </button>
          <h1 class="text-xs sm:text-sm font-semibold uppercase tracking-wider text-slate-800 dark:text-slate-100 truncate">
            {{ currentTitle }}
          </h1>
        </div>

        <div class="flex items-center gap-2 sm:gap-3 text-xs shrink-0">
          <!-- Status pill -->
          <div class="hidden sm:flex items-center gap-2 px-2.5 py-1 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
            <span class="w-2 h-2 rounded-full bg-emerald-500"></span>
            <span class="font-mono text-[11px]">API: Online</span>
          </div>

          <!-- Role switcher selector -->
          <div class="flex items-center gap-1 sm:gap-1.5 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-1.5 sm:px-2 py-0.5">
            <span class="hidden sm:inline text-[10px] uppercase font-mono text-slate-400">Роль:</span>
            <select
              :value="authStore.role"
              @change="(e) => authStore.setDemoUser((e.target as HTMLSelectElement).value as any)"
              class="font-mono text-[11px] uppercase tracking-wider text-slate-800 dark:text-slate-100 bg-transparent focus:outline-none cursor-pointer"
            >
              <option value="admin" class="dark:bg-slate-900">admin</option>
              <option value="manager" class="dark:bg-slate-900">manager</option>
              <option value="executive" class="dark:bg-slate-900">executive</option>
              <option value="driver" class="dark:bg-slate-900">driver</option>
            </select>
          </div>

          <!-- Theme Toggle -->
          <button
            type="button"
            @click="themeStore.toggleTheme"
            :title="themeStore.isDark ? 'Переключить на светлую тему' : 'Переключить на тёмную тему'"
            :aria-label="themeStore.isDark ? 'Светлая тема' : 'Тёмная тема'"
            class="p-1.5 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-amber-300 transition-colors"
          >
            <Sun v-if="themeStore.isDark" class="w-4 h-4" />
            <Moon v-else class="w-4 h-4" />
          </button>
        </div>
      </header>

      <!-- Page Content View -->
      <main class="flex-1 overflow-y-auto p-3 sm:p-6 bg-slate-50 dark:bg-slate-950">
        <div class="max-w-7xl mx-auto">
          <RouterView />
        </div>
      </main>
    </div>
  </div>
</template>
