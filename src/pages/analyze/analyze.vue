<script setup lang="ts">
import { ref, computed } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import { useThemeClass } from '@/stores/theme'
import { loadHoldings, runtime } from '@/utils/storage'
import { runAnalysis, type AnalysisType } from '@/api/deepseek'
import type { Holding, AnalysisResult } from '@/utils/types'

const themeClass = useThemeClass()
const holdings = ref<Holding[]>([])
const analyzing = ref<AnalysisType | null>(null)
const current = ref<AnalysisResult | null>(null)
const history = ref<AnalysisResult[]>([])
const showHistory = ref(false)

const actions: { type: AnalysisType; icon: string; title: string; desc: string }[] = [
  { type: 'risk', icon: '⚠', title: '持仓风险', desc: '集中度与波动隐患' },
  { type: 'forecast', icon: '◷', title: '行情预测', desc: '多情形走势推演' },
  { type: 'advice', icon: '⇅', title: '加仓建议', desc: '该加、该减还是持有' },
  { type: 'close', icon: '◐', title: '收盘分析', desc: '当日复盘与明日关注' }
]

const hasHoldings = computed(() => holdings.value.length > 0)

onShow(() => {
  holdings.value = loadHoldings()
  history.value = runtime.getAnalyses()
})

async function analyze(type: AnalysisType) {
  if (!hasHoldings.value) {
    uni.showToast({ title: '请先添加自选基金', icon: 'none' })
    return
  }
  analyzing.value = type
  current.value = null
  try {
    const quotes = runtime.getAllQuotes()
    const result = await runAnalysis(type, holdings.value, quotes)
    current.value = result
    runtime.addAnalysis(result)
    history.value = runtime.getAnalyses()
  } catch (e: any) {
    uni.showToast({
      title: e?.message || '分析失败，请检查网络或 Key',
      icon: 'none',
      duration: 3000
    })
  } finally {
    analyzing.value = null
  }
}

function viewHistory(item: AnalysisResult) {
  current.value = item
  showHistory.value = false
  uni.pageScrollTo({ scrollTop: 0, duration: 200 })
}

function fmtTime(ts: number) {
  const d = new Date(ts)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

function clearCurrent() {
  current.value = null
}
</script>

<template>
  <view class="page-root" :class="themeClass">
    <view class="custom-nav">
      <view class="nav-title">智能分析</view>
    </view>

    <view class="intro">
      <view class="intro-title">让 AI 帮你看懂持仓</view>
      <view class="intro-sub">基于你的持仓金额和当日涨跌，生成风险、预测、加仓与收盘分析</view>
    </view>

    <!-- 分析入口 -->
    <view class="action-grid">
      <view
        class="action-item card"
        v-for="a in actions"
        :key="a.type"
        @tap="analyze(a.type)"
      >
        <view class="a-icon">{{ a.icon }}</view>
        <view class="a-title">{{ a.title }}</view>
        <view class="a-desc">{{ a.desc }}</view>
        <view v-if="analyzing === a.type" class="a-loading">分析中…</view>
      </view>
    </view>

    <view class="history-bar" v-if="history.length">
      <text class="history-text">最近分析 {{ history.length }} 条（临时缓存）</text>
      <text class="history-link" @tap="showHistory = !showHistory">{{ showHistory ? '收起' : '查看' }}</text>
    </view>
    <view class="history-list" v-if="showHistory">
      <view
        class="history-item"
        v-for="h in history"
        :key="h.id"
        @tap="viewHistory(h)"
      >
        <text class="h-title">{{ h.title }}</text>
        <text class="h-time">{{ fmtTime(h.createdAt) }}</text>
      </view>
    </view>

    <!-- 分析结果 -->
    <view v-if="current" class="result-wrap">
      <view class="result-head">
        <text class="result-title">{{ current.title }}</text>
        <text class="result-close" @tap="clearCurrent">×</text>
      </view>
      <view class="result-card card">
        <view class="result-meta">{{ fmtTime(current.createdAt) }} · 仅供参考</view>
        <view class="result-content">{{ current.content }}</view>
      </view>
      <view class="result-footer">分析由 DeepSeek 生成，不构成投资建议</view>
    </view>

    <view v-else class="result-empty">
      <view class="re-icon">✦</view>
      <view class="re-text">点上方任一入口开始分析</view>
      <view class="re-sub">分析结果仅临时缓存，重启 App 后自动清除</view>
    </view>

    <view style="height: 60rpx"></view>
  </view>
</template>

<style scoped lang="scss">
.intro { padding: 32rpx 32rpx 8rpx; }
.intro-title { font-size: 34rpx; font-weight: 700; color: var(--text); }
.intro-sub { font-size: 24rpx; color: var(--text-sub); margin-top: 10rpx; line-height: 1.5; }

.action-grid {
  display: grid; grid-template-columns: 1fr 1fr; gap: 20rpx;
  padding: 24rpx 32rpx 0;
}
.action-item { position: relative; min-height: 180rpx; }
.a-icon { font-size: 44rpx; color: var(--primary); line-height: 1; }
.a-title { font-size: 28rpx; font-weight: 600; margin-top: 20rpx; color: var(--text); }
.a-desc { font-size: 22rpx; color: var(--text-mute); margin-top: 8rpx; }
.a-loading {
  position: absolute; right: 20rpx; top: 20rpx; font-size: 20rpx;
  color: var(--primary); background: var(--primary-soft);
  padding: 6rpx 14rpx; border-radius: 12rpx;
}

.history-bar { display: flex; align-items: center; justify-content: space-between; padding: 32rpx 32rpx 0; }
.history-text { font-size: 22rpx; color: var(--text-mute); }
.history-link { font-size: 24rpx; color: var(--primary); }
.history-list { padding: 12rpx 32rpx 0; }
.history-item {
  display: flex; justify-content: space-between; align-items: center;
  padding: 20rpx 24rpx; background: var(--card); border-radius: 14rpx; margin-bottom: 12rpx;
}
.h-title { font-size: 26rpx; color: var(--text); }
.h-time { font-size: 22rpx; color: var(--text-mute); }

.result-wrap { padding: 32rpx 32rpx 0; }
.result-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 16rpx; }
.result-title { font-size: 30rpx; font-weight: 600; color: var(--text); }
.result-close { font-size: 40rpx; color: var(--text-mute); line-height: 1; }
.result-card { padding: 28rpx; }
.result-meta { font-size: 20rpx; color: var(--text-mute); padding-bottom: 18rpx; border-bottom: 1rpx solid var(--border); }
.result-content { font-size: 27rpx; line-height: 1.85; color: var(--text); margin-top: 20rpx; white-space: pre-wrap; word-break: break-word; }
.result-footer { font-size: 20rpx; color: var(--text-mute); text-align: center; margin-top: 20rpx; }

.result-empty { text-align: center; padding: 100rpx 32rpx; }
.re-icon { font-size: 90rpx; color: var(--primary); opacity: 0.5; }
.re-text { font-size: 28rpx; font-weight: 600; margin-top: 20rpx; color: var(--text); }
.re-sub { font-size: 22rpx; color: var(--text-mute); margin-top: 12rpx; }
</style>
