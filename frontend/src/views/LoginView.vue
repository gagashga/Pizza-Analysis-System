<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useThemeStore } from '@/stores/theme'
import type { Role } from '@/types'
import { ShieldCheck, ArrowRight, UserPlus, LogIn, Sun, Moon } from 'lucide-vue-next'

const router = useRouter()
const authStore = useAuthStore()
const themeStore = useThemeStore()

const mode = ref<'login' | 'register'>('login')

// Form inputs
const username = ref('')
const password = ref('')
const fullName = ref('')
const email = ref('')

const errorMessage = ref('')
const successMessage = ref('')
const isSubmitting = ref(false)

async function onSubmit() {
  if (!username.value || !password.value) {
    errorMessage.value = 'Заполните обязательные поля: логин и пароль'
    return
  }

  isSubmitting.value = true
  errorMessage.value = ''
  successMessage.value = ''

  try {
    if (mode.value === 'login') {
      await authStore.login(username.value, password.value)
      router.push('/dashboard')
    } else {
      await authStore.register({
        username: username.value,
        password: password.value,
        full_name: fullName.value || null,
        email: email.value || null,
      })
      successMessage.value = 'Регистрация успешна! Теперь вы можете войти в систему.'
      mode.value = 'login'
      password.value = ''
    }
  } catch (err: any) {
    errorMessage.value = err.message || 'Ошибка запроса. Проверьте правильность введённых данных.'
  } finally {
    isSubmitting.value = false
  }
}

function handleDemoLogin(role: Role) {
  authStore.setDemoUser(role)
  if (role === 'driver') {
    router.push('/map/driver')
  } else {
    router.push('/dashboard')
  }
}
</script>

<template>
  <div class="min-h-[100dvh] flex items-center justify-center bg-slate-100 dark:bg-slate-950 p-3 sm:p-4 antialiased transition-colors duration-150">
    <div class="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 p-5 sm:p-8">
      <!-- Brand & Security Header -->
      <div class="mb-6 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div class="flex items-center justify-between gap-2 mb-2">
          <span class="text-[11px] font-mono font-semibold uppercase tracking-widest text-slate-500 dark:text-slate-400">
            NEWFASTPIZZA LOGISTICS
          </span>
          <div class="flex items-center gap-1.5">
            <span class="text-[10px] font-mono px-1.5 py-0.5 border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
              RBAC GATEWAY
            </span>
            <button
              type="button"
              @click="themeStore.toggleTheme"
              :title="themeStore.isDark ? 'Светлая тема' : 'Тёмная тема'"
              class="p-1 border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-amber-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
            >
              <Sun v-if="themeStore.isDark" class="w-3.5 h-3.5" />
              <Moon v-else class="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
        <h2 class="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
          {{ mode === 'login' ? 'Авторизация в системе' : 'Регистрация учетной записи' }}
        </h2>
        <p class="text-xs text-slate-500 dark:text-slate-400 mt-1">
          {{ mode === 'login' ? 'Доступ к дашборду аналитики, маршрутам и управлению' : 'Саморегистрация профиля водителя (роль driver)' }}
        </p>
      </div>

      <!-- Mode Switcher Tabs -->
      <div class="grid grid-cols-2 gap-2 mb-6 border-b border-slate-200 dark:border-slate-800 pb-4">
        <button
          type="button"
          @click="mode = 'login'; errorMessage = ''; successMessage = ''"
          class="py-2 text-xs font-semibold uppercase tracking-wider border transition-colors flex items-center justify-center gap-1.5"
          :class="mode === 'login'
            ? 'border-slate-900 dark:border-blue-600 bg-slate-900 dark:bg-blue-600 text-white'
            : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'"
        >
          <LogIn class="w-3.5 h-3.5" />
          <span>Вход</span>
        </button>

        <button
          type="button"
          @click="mode = 'register'; errorMessage = ''; successMessage = ''"
          class="py-2 text-xs font-semibold uppercase tracking-wider border transition-colors flex items-center justify-center gap-1.5"
          :class="mode === 'register'
            ? 'border-slate-900 dark:border-blue-600 bg-slate-900 dark:bg-blue-600 text-white'
            : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'"
        >
          <UserPlus class="w-3.5 h-3.5" />
          <span>Регистрация</span>
        </button>
      </div>

      <!-- Alerts -->
      <div
        v-if="errorMessage"
        class="mb-5 p-3 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs flex items-center gap-2"
      >
        <span class="font-bold">Ошибка:</span> {{ errorMessage }}
      </div>

      <div
        v-if="successMessage"
        class="mb-5 p-3 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs flex items-center gap-2"
      >
        <span class="font-bold">Успешно:</span> {{ successMessage }}
      </div>

      <!-- Auth Form -->
      <form @submit.prevent="onSubmit" class="space-y-4">
        <div>
          <label class="block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1">
            Логин (username) *
          </label>
          <input
            v-model="username"
            type="text"
            required
            placeholder="admin / driver"
            class="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:border-slate-800 dark:focus:border-blue-500 transition-colors"
          />
        </div>

        <div v-if="mode === 'register'">
          <label class="block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1">
            ФИО сотрудника
          </label>
          <input
            v-model="fullName"
            type="text"
            placeholder="Иванов Иван Иванович"
            class="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:border-slate-800 dark:focus:border-blue-500 transition-colors"
          />
        </div>

        <div v-if="mode === 'register'">
          <label class="block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1">
            Электронная почта (Email)
          </label>
          <input
            v-model="email"
            type="email"
            placeholder="driver@example.com"
            class="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:border-slate-800 dark:focus:border-blue-500 transition-colors"
          />
        </div>

        <div>
          <label class="block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1">
            Пароль (min 8 символов) *
          </label>
          <input
            v-model="password"
            type="password"
            required
            minlength="8"
            placeholder="••••••••"
            class="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:border-slate-800 dark:focus:border-blue-500 transition-colors"
          />
        </div>

        <button
          type="submit"
          :disabled="isSubmitting"
          class="w-full mt-2 py-2.5 px-4 bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-500 text-white text-xs font-semibold uppercase tracking-wider flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
        >
          <span>{{ isSubmitting ? 'Обработка...' : (mode === 'login' ? 'Войти в панель' : 'Зарегистрироваться') }}</span>
          <ArrowRight v-if="!isSubmitting" class="w-4 h-4" />
        </button>
      </form>

      <!-- Quick Role Fill / Demo Testing -->
      <div class="mt-8 pt-5 border-t border-slate-200 dark:border-slate-800">
        <div class="text-[10px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2 flex items-center justify-between">
          <span>Тестовый вход по ролям:</span>
          <span>DEV MODE</span>
        </div>
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
          <button
            type="button"
            @click="handleDemoLogin('admin')"
            class="py-1.5 sm:py-1 text-[11px] font-mono border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 uppercase transition-colors"
          >
            admin
          </button>
          <button
            type="button"
            @click="handleDemoLogin('manager')"
            class="py-1.5 sm:py-1 text-[11px] font-mono border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 uppercase transition-colors"
          >
            manager
          </button>
          <button
            type="button"
            @click="handleDemoLogin('executive')"
            class="py-1.5 sm:py-1 text-[11px] font-mono border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 uppercase transition-colors"
          >
            exec
          </button>
          <button
            type="button"
            @click="handleDemoLogin('driver')"
            class="py-1.5 sm:py-1 text-[11px] font-mono border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 uppercase transition-colors"
          >
            driver
          </button>
        </div>
      </div>

      <!-- Corporate Footer Note -->
      <div class="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-400 dark:text-slate-500">
        <span class="flex items-center gap-1.5">
          <ShieldCheck class="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
          OAuth2 JWT Bearer
        </span>
        <span class="font-mono">NNGU 2026</span>
      </div>
    </div>
  </div>
</template>
