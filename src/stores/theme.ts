import { ref, computed } from 'vue'

export type ThemeMode = 'light' | 'dark'

const STORAGE_KEY = 'fund_tracker_theme'

const mode = ref<ThemeMode>('light')
let initialized = false

/** 从本地存储初始化主题，App 启动时调用一次 */
export function initTheme() {
  if (initialized) return
  initialized = true
  try {
    const saved = uni.getStorageSync(STORAGE_KEY)
    if (saved === 'dark' || saved === 'light') {
      mode.value = saved
    } else {
      // 跟随系统
      const sys = uni.getSystemInfoSync()
      mode.value = (sys as any).theme === 'dark' ? 'dark' : 'light'
    }
  } catch (e) {
    mode.value = 'light'
  }
  applyNavBar()
}

/** 切换明暗模式 */
export function toggleTheme() {
  mode.value = mode.value === 'light' ? 'dark' : 'light'
  try {
    uni.setStorageSync(STORAGE_KEY, mode.value)
  } catch (e) {}
  applyNavBar()
}

/** 设置为指定主题 */
export function setTheme(m: ThemeMode) {
  mode.value = m
  try {
    uni.setStorageSync(STORAGE_KEY, m)
  } catch (e) {}
  applyNavBar()
}

/** 动态更新系统导航栏 / tabBar 配色 */
export function applyNavBar() {
  const isDark = mode.value === 'dark'
  try {
    uni.setNavigationBarColor({
      frontColor: isDark ? '#ffffff' : '#000000',
      backgroundColor: isDark ? '#171B22' : '#FFFFFF'
    })
    uni.setTabBarStyle({
      color: isDark ? '#8B95A5' : '#94A0B0',
      selectedColor: isDark ? '#3DDC97' : '#0E7C4A',
      backgroundColor: isDark ? '#171B22' : '#FFFFFF',
      borderStyle: isDark ? 'white' : 'black'
    })
    uni.setBackgroundColor({
      backgroundColor: isDark ? '#0E1116' : '#F5F7FA',
      backgroundColorTop: isDark ? '#0E1116' : '#F5F7FA',
      backgroundColorBottom: isDark ? '#0E1116' : '#F5F7FA'
    })
  } catch (e) {}
}

export const isDark = computed(() => mode.value === 'dark')
export const themeMode = computed(() => mode.value)

/** 页面根 class，各页面绑定到根 view 上 */
export function useThemeClass() {
  return computed(() => (mode.value === 'dark' ? 'theme-dark' : 'theme-light'))
}
