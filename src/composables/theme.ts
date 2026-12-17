import { computed, ref, watch } from 'vue'

export type Theme = 'light' | 'dark' | 'system'
const preference = matchMedia('(prefers-color-scheme: dark)')
const systemDark = ref(preference.matches)
const normalize = (value: string | null): Theme => value === 'light' || value === 'dark' ? value : 'system'
function readTheme() {
  try { return normalize(localStorage.getItem('zad-theme')) }
  catch { return 'system' as const }
}
export const theme = ref<Theme>(readTheme())
export const dark = computed(() => theme.value === 'dark' || (theme.value === 'system' && systemDark.value))
watch(dark, value => {
  document.documentElement.dataset.theme = value ? 'dark' : 'light'
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', value ? '#0c191a' : '#f7f8f5')
}, { immediate: true })
watch(theme, value => {
  try { localStorage.setItem('zad-theme', value) } catch { /* Private mode can disable storage. */ }
})
const updateSystem = () => { systemDark.value = preference.matches }
function syncTheme(event: StorageEvent) {
  if (event.key === 'zad-theme') theme.value = normalize(event.newValue)
}
preference.addEventListener('change', updateSystem)
window.addEventListener('storage', syncTheme)
if (import.meta.hot) import.meta.hot.dispose(() => {
  preference.removeEventListener('change', updateSystem)
  window.removeEventListener('storage', syncTheme)
})
