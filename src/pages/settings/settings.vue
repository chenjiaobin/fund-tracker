<script setup lang="ts">
import { ref } from 'vue'
import { useThemeClass, themeMode, setTheme } from '@/stores/theme'
import { loadApiKey, saveApiKey, runtime, exportConfig, importConfig } from '@/utils/storage'
import { testApiConnectivity } from '@/api/fund'

const isH5 = typeof window !== 'undefined'
let fileInput: HTMLInputElement | null = null

/** H5：创建一个隐藏的原生 file input（uni input 组件不支持 type=file） */
function pickFile() {
  if (!fileInput) {
    fileInput = document.createElement('input')
    fileInput.type = 'file'
    fileInput.accept = '.json,application/json'
    fileInput.style.display = 'none'
    fileInput.addEventListener('change', onFilePicked)
    document.body.appendChild(fileInput)
  }
  fileInput.click()
}

const themeClass = useThemeClass()
const apiKey = ref('')
const showKey = ref(false)
const testing = ref(false)
const testResult = ref('')

apiKey.value = loadApiKey()

function onKeyInput(e: any) {
  apiKey.value = e.detail.value
}

function saveKey() {
  saveApiKey(apiKey.value)
  uni.showToast({ title: '已保存到本地', icon: 'success' })
}

const themeOptions = [
  { value: 'light' as const, label: '☀ 浅色', icon: '' },
  { value: 'dark' as const, label: '☾ 暗色', icon: '' }
]

function switchTheme(m: 'light' | 'dark') {
  setTheme(m)
}

async function testConnection() {
  testing.value = true
  testResult.value = ''
  const ok = await testApiConnectivity()
  testing.value = false
  testResult.value = ok
    ? '接口连通正常，可获取真实行情'
    : '接口未连通，页面只提示失败、不显示模拟数字；真机请配置合法域名'
}

function clearCache() {
  runtime.clearQuotes()
  runtime.clearAnalyses()
  uni.showToast({ title: '临时缓存已清除', icon: 'success' })
}

function goGuide() {
  uni.navigateTo({ url: '/pages/guide/guide' })
}

/** 导出配置：H5 下载 JSON 文件，小程序复制到剪贴板 */
function doExport() {
  const json = exportConfig()
  if (isH5) {
    const blob = new Blob([json], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `基金管家配置_${new Date().toISOString().slice(0, 10)}.json`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
    uni.showToast({ title: '配置已下载', icon: 'success' })
  } else {
    uni.setClipboardData({
      data: json,
      success: () => uni.showToast({ title: '配置已复制，请粘贴保存', icon: 'success' })
    })
  }
}

/** H5 选择文件后导入 */
function onFilePicked(e: any) {
  const file = e.target.files?.[0]
  if (!file) return
  const reader = new FileReader()
  reader.onload = () => applyImport(String(reader.result || ''))
  reader.readAsText(file)
  e.target.value = ''
}

/** 小程序：从剪贴板粘贴导入 */
function importFromClipboard() {
  uni.getClipboardData({
    success: res => applyImport(res.data || ''),
    fail: () => uni.showToast({ title: '读取剪贴板失败', icon: 'none' })
  })
}

function applyImport(json: string) {
  try {
    const count = importConfig(json)
    uni.showModal({
      title: '导入成功',
      content: `已恢复 ${count} 只基金。请关闭并重新打开应用以刷新数据。`,
      showCancel: false
    })
  } catch (err: any) {
    uni.showToast({ title: err.message || '导入失败', icon: 'none' })
  }
}
</script>

<template>
  <view class="page-root" :class="themeClass">
    <view class="custom-nav">
      <view class="nav-title">设置</view>
    </view>

    <!-- 外观 -->
    <view class="section-title">外观</view>
    <view class="card setting-card">
      <view class="setting-label">主题模式</view>
      <view class="theme-switch">
        <view
          class="theme-opt"
          :class="{ active: themeMode === m.value }"
          v-for="m in themeOptions"
          :key="m.value"
          @tap="switchTheme(m.value)"
        >{{ m.label }}</view>
      </view>
    </view>

    <!-- AI 配置 -->
    <view class="section-title">AI 分析</view>
    <view class="card setting-card">
      <view class="setting-label">DeepSeek API Key</view>
      <view class="key-input-wrap">
        <input
          class="key-input"
          type="text"
          :password="!showKey"
          :value="apiKey"
          @input="onKeyInput"
          placeholder="sk-xxxxxxxxxxxx"
          placeholder-class="ph"
        />
        <text class="eye" @tap="showKey = !showKey">{{ showKey ? '隐藏' : '显示' }}</text>
      </view>
      <view class="field-tip">Key 仅保存在本机，前端直连 DeepSeek，不会上传到任何服务器</view>
      <view class="btn btn-block save-key" @tap="saveKey">保存 Key</view>
    </view>

    <!-- 数据 -->
    <view class="section-title">数据</view>
    <view class="card setting-card">
      <view class="setting-row" @tap="testConnection">
        <view>
          <view class="row-title">基金接口连通性</view>
          <view class="row-sub">测试能否获取真实行情</view>
        </view>
        <view class="row-action">{{ testing ? '测试中…' : '测试 ›' }}</view>
      </view>
      <view v-if="testResult" class="test-result">{{ testResult }}</view>
      <view class="setting-row" @tap="clearCache">
        <view>
          <view class="row-title">清除临时缓存</view>
          <view class="row-sub">清除行情与 AI 分析结果（不影响自选）</view>
        </view>
        <view class="row-action">清除 ›</view>
      </view>
    </view>

    <!-- 数据迁移 -->
    <view class="section-title">多设备同步</view>
    <view class="card setting-card">
      <view class="sync-tip">数据存在各自设备本地。在一端导出配置文件，传到另一端导入即可同步持仓；导出的文件含 API Key，请妥善保管。</view>
      <view class="setting-row" @tap="doExport">
        <view>
          <view class="row-title">导出配置</view>
          <view class="row-sub">{{ isH5 ? '下载 JSON 文件' : '复制到剪贴板' }}，含持仓 / 分组 / Key / 主题</view>
        </view>
        <view class="row-action">导出 ›</view>
      </view>
      <view class="setting-row" @tap="isH5 ? pickFile() : importFromClipboard()">
        <view>
          <view class="row-title">导入配置</view>
          <view class="row-sub">{{ isH5 ? '选择 JSON 文件' : '从剪贴板粘贴' }}，会覆盖当前设备的数据</view>
        </view>
        <view class="row-action">导入 ›</view>
      </view>
    </view>

    <!-- 帮助 -->
    <view class="section-title">帮助</view>
    <view class="card setting-card">
      <view class="setting-row" @tap="goGuide">
        <view>
          <view class="row-title">使用说明</view>
          <view class="row-sub">快速上手、功能地图、常见问题</view>
        </view>
        <view class="row-action">查看 ›</view>
      </view>
      <view class="about-line about-warn">· 数据仅供参考，不构成投资建议</view>
    </view>

    <view style="height: 60rpx"></view>
  </view>
</template>

<style scoped lang="scss">
.setting-card { margin: 0 32rpx 8rpx; }
.setting-label { font-size: 26rpx; font-weight: 600; color: var(--text); margin-bottom: 20rpx; }
.theme-switch { display: flex; gap: 16rpx; }
.theme-opt {
  flex: 1; height: 76rpx; display: flex; align-items: center; justify-content: center;
  font-size: 26rpx; color: var(--text-sub); background: var(--card-sub);
  border: 1rpx solid transparent; border-radius: 14rpx;
}
.theme-opt.active {
  color: var(--primary); background: var(--primary-soft); border-color: var(--primary);
  font-weight: 600;
}
.key-input-wrap {
  display: flex; align-items: center; height: 84rpx; background: var(--card-sub);
  border-radius: 14rpx; padding: 0 20rpx; gap: 12rpx;
}
.key-input { flex: 1; font-size: 26rpx; color: var(--text); }
.ph { color: var(--text-mute); }
.eye { font-size: 22rpx; color: var(--primary); }
.field-tip { font-size: 20rpx; color: var(--text-mute); line-height: 1.5; margin: 14rpx 0 4rpx; }
.sync-tip { font-size: 22rpx; color: var(--text-sub); line-height: 1.6; padding: 4rpx 0 18rpx; }
.save-key { margin-top: 20rpx; }

.setting-row { display: flex; align-items: center; justify-content: space-between; padding: 16rpx 0; }
.row-title { font-size: 26rpx; color: var(--text); }
.row-sub { font-size: 20rpx; color: var(--text-mute); margin-top: 6rpx; }
.row-action { font-size: 24rpx; color: var(--primary); }
.test-result { font-size: 22rpx; color: var(--text-sub); background: var(--card-sub); padding: 16rpx 20rpx; border-radius: 12rpx; margin: 8rpx 0; line-height: 1.5; }

.about-line { font-size: 22rpx; color: var(--text-sub); line-height: 1.9; }
.about-warn { color: var(--up); margin-top: 8rpx; }
</style>
