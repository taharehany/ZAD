<script setup lang="ts">
import { computed } from 'vue'
import { BarChart3, BookOpen, CalendarDays, ChevronDown, House, Monitor, Moon, Settings, ShieldCheck, Sun, UsersRound } from 'lucide-vue-next'
import { RouterLink, useRoute } from 'vue-router'
import { useWorkspace } from '../../stores/workspace'
import { theme } from '../../composables/theme'
import { arDate } from '../../utils/dates'
import BrandMark from '../ui/BrandMark.vue'
import { adapter } from '../../services/api'

const store = useWorkspace()
const route = useRoute()
const navigation = [
  { name: 'home', label: 'الرئيسية', short: 'الرئيسية', icon: House },
  { name: 'day', label: 'ورد اليوم', short: 'الورد', icon: BookOpen },
  { name: 'journey', label: 'رحلة الالتزام', short: 'الرحلة', icon: CalendarDays },
  { name: 'statistics', label: 'إحصائياتي', short: 'الإحصائيات', icon: BarChart3 },
  { name: 'companions', label: 'رفقاء الرحلة', short: 'الرفقاء', icon: UsersRound },
  { name: 'settings', label: 'الإعدادات', short: 'الإعدادات', icon: Settings },
]
const pageTitle = computed(() => route.name === 'admin' ? 'إدارة الرحلة' : navigation.find(link => link.name === route.name)?.label)
const skipToContent = () => document.getElementById('main-content')?.focus()
const initials = computed(() => store.user?.displayName.split(/\s+/).slice(0, 2).map(part => part[0]).join('') ?? 'ز')
</script>

<template>
  <div class="app-shell">
    <a class="skip-link" href="#main-content" @click.prevent="skipToContent">انتقل إلى المحتوى</a>
    <aside class="sidebar">
      <RouterLink :to="{ name: 'home' }" class="brand" aria-label="زَاد، الرئيسية">
        <BrandMark />
        <div><strong>زَاد<span>.</span></strong><small>رفيقك في المداومة</small></div>
      </RouterLink>
      <div class="side-rule"></div>
      <div class="nav-label">مساحتي</div>
      <nav aria-label="التنقل الرئيسي" class="side-nav">
        <RouterLink v-for="item in navigation" :key="item.name" :to="{ name: item.name }" :class="{ active: route.name === item.name }" :aria-current="route.name === item.name ? 'page' : undefined">
          <component :is="item.icon" :size="20" :stroke-width="1.75" /><span>{{ item.label }}</span>
        </RouterLink>
        <RouterLink v-if="store.user?.role === 'admin'" :to="{ name: 'admin' }" :class="{ active: route.name === 'admin' }">
          <ShieldCheck :size="20" :stroke-width="1.75" /> إدارة الرحلة
        </RouterLink>
      </nav>
      <div class="sidebar-bottom">
        <div class="sidebar-note"><div class="sidebar-note-star">✧</div><div><strong>خطوة كل يوم</strong><small>القليل المستمر يصنع الأثر.</small></div></div>
        <RouterLink class="profile-link" :to="{ name: 'settings' }">
          <span class="avatar">{{ initials }}</span><span><strong>{{ store.user?.displayName }}</strong><small>{{ adapter.demo ? 'وضع تجريبي' : 'حسابي' }}</small></span><ChevronDown :size="15" />
        </RouterLink>
      </div>
    </aside>
    <div class="app-body">
      <header class="topbar">
        <div class="topbar-inner">
          <div class="mobile-brand"><BrandMark /><strong>زَاد</strong></div>
          <div class="breadcrumb"><span>مساحتي</span><span class="breadcrumb-slash">/</span><strong>{{ pageTitle }}</strong></div>
          <div class="topbar-actions">
            <span v-if="adapter.demo" class="demo-badge">بيانات تجريبية</span>
            <div v-if="store.today" class="top-date"><CalendarDays :size="16" /><span>{{ arDate(store.today, { weekday: 'long', day: 'numeric', month: 'long' }) }}</span></div>
            <button class="icon-button theme-button" type="button" aria-label="تبديل المظهر" title="تبديل المظهر" @click="theme = theme === 'light' ? 'dark' : theme === 'dark' ? 'system' : 'light'">
              <Moon v-if="theme === 'light'" :size="18" /><Sun v-else-if="theme === 'dark'" :size="18" /><Monitor v-else :size="18" />
            </button>
            <RouterLink :to="{ name: 'settings' }" class="avatar top-avatar" aria-label="الحساب والإعدادات">{{ initials }}</RouterLink>
          </div>
        </div>
      </header>
      <main id="main-content" class="main-content" tabindex="-1"><slot /></main>
      <footer class="footer">زَاد <span>✧</span> مساحة خاصة للمداومة</footer>
    </div>
    <nav aria-label="التنقل على الجوال" class="bottom-nav">
      <RouterLink v-for="item in navigation.slice(0, 5)" :key="item.name" :to="{ name: item.name }" :class="{ active: route.name === item.name }" :aria-current="route.name === item.name ? 'page' : undefined">
        <component :is="item.icon" :size="19" :stroke-width="1.75" /><span>{{ item.short }}</span>
      </RouterLink>
    </nav>
  </div>
</template>
