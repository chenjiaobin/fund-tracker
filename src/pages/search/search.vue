<script setup lang="ts">
import { ref } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import { useThemeClass } from '@/stores/theme'
import { searchFunds } from '@/api/fund'
import { loadHoldings, saveHoldings } from '@/utils/storage'
import type { SearchResult, Holding } from '@/utils/types'

const themeClass = useThemeClass()
function goBack() { uni.navigateBack() }
const keyword = ref('')
const results = ref<SearchResult[]>([])
const searching = ref(false)
const searched = ref(false)
const addedCodes = ref<Set<string>>(new Set())

function syncAdded() {
  addedCodes.value = new Set(loadHoldings().map(h => h.code))
}

onShow(() => syncAdded())

let timer: any = null

function onInput(e: any) {
  keyword.value = e.detail.value
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => {
    if (keyword.value.trim()) doSearch()
    else {
      results.value = []
      searched.value = false
    }
  }, 300)
}

async function doSearch() {
  if (!keyword.value.trim()) return
  searching.value = true
  searched.value = true
  results.value = await searchFunds(keyword.value)
  searching.value = false
}

function isAdded(code: string) {
  return addedCodes.value.has(code)
}

function toggleAdd(item: SearchResult) {
  const holdings = loadHoldings()
  const idx = holdings.findIndex(h => h.code === item.code)
  if (idx >= 0) {
    uni.showToast({ title: '已在自选中', icon: 'none' })
    return
  }
  const h: Holding = {
    code: item.code,
    name: item.name,
    amount: 0,
    cost: 0,
    group: '未分组',
    addedAt: Date.now()
  }
  holdings.push(h)
  saveHoldings(holdings)
  syncAdded()
  uni.showToast({ title: '已加入自选', icon: 'success' })
}

function goDetail(code: string, fundName?: string) {
  const nameParam = fundName ? `&name=${encodeURIComponent(fundName)}` : ''
  uni.navigateTo({ url: `/pages/detail/detail?code=${code}${nameParam}` })
}
</script>

<template>
  <view class="page-root" :class="themeClass">
    <view class="custom-nav">
      <view class="nav-side" @tap="goBack">‹ 返回</view>
      <view class="nav-title">搜索基金</view>
    </view>

    <view class="search-wrap">
      <view class="search-box">
        <text class="search-icon">⌕</text>
        <input
          class="search-input"
          :value="keyword"
          @input="onInput"
          placeholder="输入基金代码或名称"
          placeholder-class="ph"
          confirm-type="search"
          @confirm="doSearch"
        />
        <text v-if="keyword" class="clear-btn" @tap="keyword=''; results=[]; searched=false">×</text>
      </view>
    </view>

    <view v-if="searching" class="status-tip">搜索中…</view>

    <view v-else-if="searched && results.length" class="result-list">
      <view class="result-head">找到 {{ results.length }} 只基金</view>
      <view class="result-item card" v-for="item in results" :key="item.code">
        <view class="r-main" @tap="goDetail(item.code, item.name)">
          <view class="r-name">{{ item.name }}</view>
          <view class="r-sub">
            <text class="r-code">{{ item.code }}</text>
            <text class="r-type">{{ item.type || '基金' }}</text>
          </view>
        </view>
        <view
          class="r-add"
          :class="{ added: isAdded(item.code) }"
          @tap="toggleAdd(item)"
        >{{ isAdded(item.code) ? '已添加' : '＋ 添加' }}</view>
      </view>
    </view>

    <view v-else-if="searched" class="status-tip">没找到相关基金，或搜索接口暂不可用（不显示内置示例数据）</view>

    <view v-else class="search-hint">
      <view class="hint-icon">⌕</view>
      <view class="hint-text">搜基金代码，加自选、记持仓</view>
      <view class="hint-sub">例如：003095、161725、诺安成长</view>
    </view>
  </view>
</template>

<style scoped lang="scss">
.search-wrap { padding: 24rpx 32rpx 8rpx; }
.search-box {
  display: flex; align-items: center; height: 88rpx;
  background: var(--card); border: 1rpx solid var(--border);
  border-radius: 18rpx; padding: 0 24rpx; gap: 14rpx;
}
.search-icon { font-size: 36rpx; color: var(--text-mute); }
.search-input { flex: 1; font-size: 28rpx; color: var(--text); }
.ph { color: var(--text-mute); }
.clear-btn { font-size: 36rpx; color: var(--text-mute); padding: 0 8rpx; }

.status-tip { text-align: center; color: var(--text-sub); font-size: 26rpx; padding: 80rpx 32rpx; }

.result-list { padding: 20rpx 32rpx; }
.result-head { font-size: 24rpx; color: var(--text-sub); margin-bottom: 16rpx; }
.result-item { display: flex; align-items: center; margin-bottom: 16rpx; padding: 24rpx 28rpx; }
.r-main { flex: 1; min-width: 0; }
.r-name { font-size: 28rpx; font-weight: 600; color: var(--text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.r-sub { display: flex; align-items: center; gap: 16rpx; margin-top: 10rpx; }
.r-code { font-size: 24rpx; color: var(--text-mute); }
.r-type { font-size: 20rpx; color: var(--primary); background: var(--primary-soft); padding: 4rpx 14rpx; border-radius: 20rpx; }
.r-add {
  font-size: 24rpx; color: #FFFFFF; background: var(--primary);
  padding: 14rpx 22rpx; border-radius: 14rpx; white-space: nowrap;
}
.r-add.added { background: var(--card-sub); color: var(--text-mute); }

.search-hint { text-align: center; padding: 160rpx 32rpx; }
.hint-icon { font-size: 120rpx; color: var(--text-mute); opacity: 0.4; }
.hint-text { font-size: 30rpx; font-weight: 600; margin-top: 24rpx; color: var(--text); }
.hint-sub { font-size: 24rpx; color: var(--text-sub); margin-top: 14rpx; }
</style>
