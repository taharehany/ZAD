import { ref, watch } from 'vue'

export type Theme = 'light' | 'dark' | 'system'
const stored = localStorage.getItem('zad-theme')
export const theme = ref<Theme>(stored === 'light' || stored === 'dark' ? stored : 'system')
const preference = matchMedia('(prefers-color-scheme: dark)')
function apply() {
  const dark = theme.value === 'dark' || (theme.value === 'system' && preference.matches)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  localStorage.setItem('zad-theme', theme.value)
}
watch(theme, apply, { immediate: true })
preference.addEventListener('change', apply)
