<script setup lang="ts">
import { computed, watch } from 'vue'
import { BarChart3, BookOpen, CalendarDays, ChevronLeft, House, Moon, Settings, ShieldCheck, Sun, UsersRound } from 'lucide-vue-next'
import { RouterLink, useRoute } from 'vue-router'
import { useWorkspace } from '../../stores/workspace'
import { dark, theme } from '../../composables/theme'
import BrandMark from '../ui/BrandMark.vue'
import { adapter } from '../../services/api'
import { initials } from '../../utils/people'

const store = useWorkspace()
const route = useRoute()
const navigation = [
  { name: 'home', label: 'الرئيسية', short: 'الرئيسية', icon: House },
  { name: 'day', label: 'ورد اليوم', short: 'الورد', icon: BookOpen },
  { name: 'journey', label: 'رحلة الالتزام', short: 'الرحلة', icon: CalendarDays },
  { name: 'statistics', label: 'إحصائياتي', short: 'الإحصائيات', icon: BarChart3 },
  { name: 'companions', label: 'رفقاء الرحلة', short: 'الرفقاء', icon: UsersRound },
]
const links = computed(() => [
  ...navigation, { name: 'settings', label: 'الإعدادات', icon: Settings },
  ...store.user?.role === 'admin' ? [{ name: 'admin', label: 'إدارة الرحلة', icon: ShieldCheck }] : [],
])
watch(() => route.fullPath, () => {
  const title = route.name === 'day' && route.params.date ? 'سجل الورد' : links.value.find(link => link.name === route.name)?.label
  document.title = (title || 'مساحتي') + ' | زَاد'
}, { immediate: true })
const skipToContent = () => document.getElementById('main-content')?.focus()
</script>

<template>
  <div class="app-shell">
    <a class="skip-link" href="#main-content" @click.prevent="skipToContent">انتقل إلى المحتوى</a>
    <aside class="sidebar">
      <RouterLink :to="{ name: 'home' }" class="brand" aria-label="زَاد، الرئيسية"><BrandMark /><strong>زَاد</strong></RouterLink>
      <nav aria-label="التنقل الرئيسي" class="side-nav">
        <RouterLink v-for="item in links" :key="item.name" :to="{ name: item.name }" :class="{ active: route.name === item.name }"
          :aria-current="route.name === item.name ? 'page' : undefined">
          <component :is="item.icon" :size="21" :stroke-width="1.8" aria-hidden="true" />{{ item.label }}
        </RouterLink>
      </nav>
      <RouterLink class="profile-link" :to="{ name: 'settings' }">
        <span class="avatar">{{ initials(store.user?.displayName) }}</span>
        <span><strong dir="auto">{{ store.user?.displayName }}</strong><small>الحساب والخصوصية</small></span><ChevronLeft :size="17" />
      </RouterLink>
    </aside>
    <div class="app-body">
      <header class="topbar">
        <RouterLink class="mobile-brand brand" :to="{ name: 'home' }"><BrandMark /><strong>زَاد</strong></RouterLink>
        <div class="topbar-actions">
          <span v-if="adapter.demo" class="demo-label">بيانات تجريبية</span>
          <button class="icon-button theme-button" type="button" :aria-label="dark ? 'تفعيل المظهر الفاتح' : 'تفعيل المظهر الداكن'"
            title="تبديل المظهر" @click="theme = dark ? 'light' : 'dark'">
            <Sun v-if="dark" :size="20" /><Moon v-else :size="20" />
          </button>
          <RouterLink :to="{ name: 'settings' }" class="avatar top-avatar" aria-label="الحساب والإعدادات">{{ initials(store.user?.displayName) }}</RouterLink>
        </div>
      </header>
      <main id="main-content" class="main-content" tabindex="-1"><slot /></main>
    </div>
    <nav aria-label="التنقل على الجوال" class="bottom-nav">
      <RouterLink v-for="item in navigation" :key="item.name" :to="{ name: item.name }" :class="{ active: route.name === item.name }"
        :aria-current="route.name === item.name ? 'page' : undefined">
        <component :is="item.icon" :size="21" :stroke-width="1.8" aria-hidden="true" /><span>{{ item.short }}</span>
      </RouterLink>
    </nav>
  </div>
</template>
