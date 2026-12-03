import { createApp } from 'vue'
import { createPinia } from 'pinia'
import '@fontsource/ibm-plex-sans-arabic/400.css'
import '@fontsource/ibm-plex-sans-arabic/500.css'
import '@fontsource/ibm-plex-sans-arabic/600.css'
import '@fontsource/ibm-plex-sans-arabic/700.css'
import '../styles/main.css'
import '../composables/theme'
import { router } from '../router'
import App from './App.vue'

createApp(App).use(createPinia()).use(router).mount('#app')
