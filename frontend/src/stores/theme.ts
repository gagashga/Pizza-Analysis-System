import { defineStore } from 'pinia'
import { ref, watch } from 'vue'

const STORAGE_KEY = 'pizza_theme'

function getInitialDark(): boolean {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved === 'dark') return true
    if (saved === 'light') return false
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false
  } catch {
    return false
  }
}

function applyThemeClass(dark: boolean): void {
  if (typeof document !== 'undefined') {
    document.documentElement.classList.toggle('dark', dark)
  }
}

export const useThemeStore = defineStore('theme', () => {
  const isDark = ref<boolean>(getInitialDark())
  applyThemeClass(isDark.value)

  watch(
    isDark,
    (dark) => {
      applyThemeClass(dark)
      try {
        localStorage.setItem(STORAGE_KEY, dark ? 'dark' : 'light')
      } catch {
        // ignore storage errors
      }
    },
    { immediate: true }
  )

  function toggleTheme(): void {
    isDark.value = !isDark.value
  }

  return {
    isDark,
    toggleTheme,
  }
})
