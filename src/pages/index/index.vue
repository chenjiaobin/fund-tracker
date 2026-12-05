<script setup lang="ts">
import { ref, computed } from 'vue'
import { onShow, onPullDownRefresh } from '@dcloudio/uni-app'
import { useThemeClass } from '@/stores/theme'
import { loadHoldings, saveHoldings, runtime } from '@/utils/storage'
import { fetchQuotes } from '@/api/fund'
import { fetchMarketIndices } from '@/api/market'
import type { Holding, FundQuote, DayProfit, GroupSummary, MarketIndex } from '@/utils/types'

const themeClass = useThemeClass()
const holdings = ref<Holding[]>([])
const quotes = ref<FundQuote[]>([])
const loading = ref(false)
const quoteFetchError = ref(false) // 部分或全部基金行情未取到，只提示、不造假数据
const collapsed = ref<Record<string, boolean>>({})

// 大盘指数：仅内存缓存，打开页面查一次，不轮询、不持久化
const indices = ref<MarketIndex[]>([])
const indexError = ref(false)
let lastIndexLoad = 0
async function loadIndices(force = false) {
  const now = Date.now()
  // 60 秒内重复进入页面不重复请求；下拉刷新可强制刷新
  if (!force && now - lastIndexLoad < 60 * 1000) return
  lastIndexLoad = now
  const data = await fetchMarketIndices()
  indices.value = data
  indexError.value = data.length === 0
}

function fmtIndexValue(v: number) {
  return v.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

// 只有全部持仓都取到真实行情时，汇总盈亏才可信；否则显示「—」而非 0
const dayProfitComplete = computed(() =>
  holdings.value.length > 0 && quotes.value.length === holdings.value.length
)
const totalAmount = computed(() => holdings.value.reduce((s, h) => s + h.amount, 0))
const totalCost = computed(() => holdings.value.reduce((s, h) => s + h.cost, 0))
const totalProfit = computed(() =>
  dayProfits.value.reduce((s, p) => s + p.profit, 0)
)
const totalProfitRate = computed(() =>
  totalAmount.value > 0 ? (totalProfit.value / totalAmount.value) * 100 : 0
)
const totalCumProfit = computed(() => totalAmount.value - totalCost.value)
const totalCumRate = computed(() =>
  totalCost.value > 0 ? (totalCumProfit.value / totalCost.value) * 100 : 0
)
const hasCost = computed(() => totalCost.value > 0)

const dayProfits = computed<DayProfit[]>(() => {
  const qMap = new Map(quotes.value.map(q => [q.code, q]))
  return holdings.value.map(h => {
    const q = qMap.get(h.code)
    const rate = q ? q.changeRate : 0
    // 当前市值按今日涨跌倒推当日盈亏：profit ≈ amount * rate/(100+rate)
    const profit = rate !== -100 ? (h.amount * rate) / (100 + rate) : 0
    return {
      code: h.code, name: h.name, group: h.group || '未分组',
      amount: h.amount, cost: h.cost, changeRate: rate, hasQuote: !!q, profit,
      totalProfit: h.amount - h.cost,
      totalRate: h.cost > 0 ? ((h.amount - h.cost) / h.cost) * 100 : 0
    }
  })
})

const groups = computed<GroupSummary[]>(() => {
  const map = new Map<string, DayProfit[]>()
  dayProfits.value.forEach(p => {
    const g = p.group || '未分组'
    if (!map.has(g)) map.set(g, [])
    map.get(g)!.push(p)
  })
  return Array.from(map.entries()).map(([name, items]) => {
    const amount = items.reduce((s, p) => s + p.amount, 0)
    const cost = items.reduce((s, p) => s + p.cost, 0)
    const dayProfit = items.reduce((s, p) => s + p.profit, 0)
    const totalProfit = amount - cost
    return {
      name, items, amount, cost, dayProfit,
      allHasQuote: items.every(p => p.hasQuote), totalProfit,
      totalRate: cost > 0 ? (totalProfit / cost) * 100 : 0
    }
  }).sort((a, b) => {
    if (a.name === '未分组') return 1
    if (b.name === '未分组') return -1
    return b.amount - a.amount
  })
})

function toggleGroup(name: string) {
  collapsed.value[name] = !collapsed.value[name]
}

function fmtMoney(v: number) {
  return v.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}
function sign(v: number) {
  return v > 0 ? '+' : ''
}
function cls(v: number) {
  return v > 0 ? 'up' : v < 0 ? 'down' : 'flat'
}

async function refreshQuotes(showLoading = true) {
  if (!holdings.value.length) {
    quotes.value = []
    quoteFetchError.value = false
    return
  }
  if (showLoading) loading.value = true
  const list = await fetchQuotes(holdings.value.map(h => h.code))
  quoteFetchError.value = list.length < holdings.value.length
  list.forEach(q => runtime.setQuote(q))
  quotes.value = list
  loading.value = false
}

onShow(() => {
  holdings.value = loadHoldings()
  refreshQuotes(false)
  loadIndices(false)
})

onPullDownRefresh(async () => {
  holdings.value = loadHoldings()
  await Promise.all([refreshQuotes(false), loadIndices(true)])
  uni.stopPullDownRefresh()
})

function goSearch() {
  uni.navigateTo({ url: '/pages/search/search' })
}
function goEstimate() {
  uni.navigateTo({ url: '/pages/estimate/estimate' })
}
function goDetail(code: string, fundName?: string) {
  const nameParam = fundName ? `&name=${encodeURIComponent(fundName)}` : ''
  uni.navigateTo({ url: `/pages/detail/detail?code=${code}${nameParam}` })
}
function goAnalyze() {
  uni.switchTab({ url: '/pages/analyze/analyze' })
}

function removeHolding(code: string) {
  uni.showModal({
    title: '移除自选',
    content: '确定要移除这只基金吗？持仓金额也会一并清除。',
    success: res => {
      if (res.confirm) {
        const next = holdings.value.filter(h => h.code !== code)
        saveHoldings(next)
        holdings.value = next
        runtime.clearQuotes()
        refreshQuotes(false)
      }
    }
  })
}
</script>

<template>
  <view class="page-root" :class="themeClass">
    <view class="custom-nav">
      <view class="nav-title">我的自选</view>
    </view>

    <!-- 大盘指数实时值：打开页面查一次，横滑查看 -->
    <view v-if="indices.length" class="index-bar">
      <scroll-view class="index-scroll" scroll-x :show-scrollbar="false">
        <view class="index-track">
          <view class="index-item" v-for="idx in indices" :key="idx.code">
            <view class="idx-name">{{ idx.name }}</view>
            <view class="idx-value">{{ fmtIndexValue(idx.value) }}</view>
            <view class="idx-change" :class="cls(idx.changeRate)">
              {{ sign(idx.changeRate) }}{{ idx.changeRate.toFixed(2) }}%
            </view>
          </view>
        </view>
      </scroll-view>
    </view>
    <view v-else-if="indexError" class="index-error">大盘指数获取失败，请检查网络或域名配置</view>

    <!-- 汇总卡片 -->
    <view class="summary-wrap">
      <view class="summary-card">
        <view class="sum-label">持仓总金额（元）</view>
        <view class="sum-amount">¥{{ fmtMoney(totalAmount) }}</view>
        <view class="sum-divider"></view>
        <view class="sum-row">
          <view class="sum-item">
            <view class="sum-sub-label">今日盈亏（按净值）</view>
            <view class="sum-value" :class="dayProfitComplete ? cls(totalProfit) : ''">
              {{ dayProfitComplete ? `${sign(totalProfit)}¥${fmtMoney(totalProfit)}` : '—' }}
            </view>
          </view>
          <view class="sum-item right">
            <view class="sum-sub-label">今日收益率</view>
            <view class="sum-value" :class="dayProfitComplete ? cls(totalProfitRate) : ''">
              {{ dayProfitComplete ? `${sign(totalProfitRate)}${totalProfitRate.toFixed(2)}%` : '—' }}
            </view>
          </view>
        </view>
        <view class="sum-row cum-row" v-if="hasCost">
          <view class="sum-item">
            <view class="sum-sub-label">累计收益</view>
            <view class="sum-value" :class="cls(totalCumProfit)">
              {{ sign(totalCumProfit) }}¥{{ fmtMoney(totalCumProfit) }}
            </view>
          </view>
          <view class="sum-item right">
            <view class="sum-sub-label">累计收益率</view>
            <view class="sum-value" :class="cls(totalCumRate)">
              {{ sign(totalCumRate) }}{{ totalCumRate.toFixed(2) }}%
            </view>
          </view>
        </view>
        <view class="cum-tip" v-else>在基金详情填入「累计投入本金」即可显示累计收益</view>
      </view>
    </view>

    <!-- 快捷操作 -->
    <view class="quick-row">
      <view class="quick-btn" @tap="goSearch">
        <text class="quick-icon">＋</text>
        <text>添加自选</text>
      </view>
      <view class="quick-btn" @tap="goEstimate">
        <text class="quick-icon">⌁</text>
        <text>实时估算</text>
      </view>
      <view class="quick-btn" @tap="goAnalyze">
        <text class="quick-icon">✦</text>
        <text>智能分析</text>
      </view>
    </view>

    <!-- 列表 -->
    <view class="section-title">持仓基金 · 最新净值</view>
    <view v-if="quoteFetchError" class="api-error-banner">
      部分基金行情未从接口取到，未显示净值数字（不使用模拟数据）。请检查本地代理或小程序合法域名配置。
    </view>
    <view v-if="!holdings.length" class="empty">
      <view class="empty-icon">☆</view>
      <view class="empty-text">还没有自选基金</view>
      <view class="empty-sub">点「添加自选」搜索基金代码加入吧</view>
      <view class="btn empty-btn" @tap="goSearch">去添加</view>
    </view>

    <view v-else class="list">
      <view class="group-block" v-for="g in groups" :key="g.name">
        <view class="group-header" @tap="toggleGroup(g.name)">
          <view class="group-left">
            <text class="group-arrow" :class="{ collapsed: collapsed[g.name] }">▾</text>
            <text class="group-name">{{ g.name }}</text>
            <text class="group-count">{{ g.items.length }} 只</text>
          </view>
          <view class="group-right">
            <text class="group-day" :class="g.allHasQuote ? cls(g.dayProfit) : ''">
              {{ g.allHasQuote ? `${sign(g.dayProfit)}${fmtMoney(g.dayProfit)}` : '—' }}
            </text>
            <text class="group-amount">¥{{ fmtMoney(g.amount) }}</text>
          </view>
        </view>
        <view class="group-cum" v-if="g.cost > 0 && !collapsed[g.name]">
          累计收益 <text :class="cls(g.totalProfit)">{{ sign(g.totalProfit) }}¥{{ fmtMoney(g.totalProfit) }}（{{ sign(g.totalRate) }}{{ g.totalRate.toFixed(2) }}%）</text>
        </view>
        <view v-if="!collapsed[g.name]" class="group-items">
          <view
            class="fund-card card"
            v-for="p in g.items"
            :key="p.code"
            @tap="goDetail(p.code, p.name)"
          >
            <view class="fund-top">
              <view class="fund-info">
                <view class="fund-name">{{ p.name }}</view>
                <view class="fund-code">{{ p.code }}</view>
              </view>
              <view class="fund-change" :class="p.hasQuote ? cls(p.changeRate) : ''">
                {{ p.hasQuote ? `${sign(p.changeRate)}${p.changeRate.toFixed(2)}%` : '—' }}
              </view>
            </view>
            <view class="fund-bottom">
              <view class="fund-meta">
                <view class="meta-label">市值</view>
                <view class="meta-value">¥{{ fmtMoney(p.amount) }}</view>
              </view>
              <view class="fund-meta">
                <view class="meta-label">今日盈亏</view>
                <view class="meta-value" :class="p.hasQuote ? cls(p.profit) : ''">
                  {{ p.hasQuote ? `${sign(p.profit)}¥${fmtMoney(p.profit)}` : '—' }}
                </view>
              </view>
              <view class="fund-meta">
                <view class="meta-label">累计收益</view>
                <view class="meta-value" :class="cls(p.totalProfit)">
                  <template v-if="p.cost > 0">{{ sign(p.totalProfit) }}{{ fmtMoney(p.totalProfit) }}</template>
                  <template v-else>—</template>
                </view>
              </view>
              <view class="fund-meta right">
                <view class="meta-label">操作</view>
                <view class="meta-link" @tap.stop="removeHolding(p.code)">移除</view>
              </view>
            </view>
          </view>
        </view>
      </view>
      <view class="list-tip">涨跌为最新已公布净值涨跌幅，数据来自公开接口</view>
    </view>

    <view v-if="loading" class="loading-tip">刷新中…</view>
    <view style="height: 60rpx"></view>
  </view>
</template>

<style scoped lang="scss">
/* 大盘指数横滑条 */
.index-bar { padding: 20rpx 0 4rpx; }
.index-error { padding: 20rpx 32rpx; font-size: 22rpx; color: var(--up); }
.index-scroll { width: 100%; white-space: nowrap; }
.index-track { display: inline-flex; gap: 16rpx; padding: 0 32rpx; }
.index-item {
  display: inline-flex; flex-direction: column; min-width: 180rpx;
  padding: 18rpx 20rpx; background: var(--card); border: 1rpx solid var(--border);
  border-radius: 16rpx; box-shadow: var(--shadow);
}
.idx-name { font-size: 22rpx; color: var(--text-sub); }
.idx-value { font-size: 30rpx; font-weight: 700; color: var(--text); margin-top: 8rpx; }
.idx-change { font-size: 24rpx; font-weight: 600; margin-top: 6rpx; }

.summary-wrap { padding: 24rpx 32rpx 0; }
.summary-card {
  background: linear-gradient(135deg, var(--primary), var(--primary) 60%, var(--primary-soft));
  border-radius: 24rpx;
  padding: 36rpx 32rpx;
  color: #FFFFFF;
  box-shadow: var(--shadow);
}
.theme-dark .summary-card { color: #06231A; }
.sum-label { font-size: 24rpx; opacity: 0.85; }
.sum-amount { font-size: 60rpx; font-weight: 700; margin-top: 10rpx; letter-spacing: 1rpx; }
.sum-divider { height: 1rpx; background: rgba(255,255,255,0.25); margin: 28rpx 0 22rpx; }
.theme-dark .sum-divider { background: rgba(0,0,0,0.15); }
.sum-row { display: flex; }
.sum-item { flex: 1; }
.sum-item.right { text-align: right; }
.sum-sub-label { font-size: 22rpx; opacity: 0.8; }
.sum-value { font-size: 32rpx; font-weight: 600; margin-top: 8rpx; }
/* 汇总卡内盈亏统一用白/浅色，避免红绿在深色底上看不清 */
.theme-light .sum-value { color: #FFFFFF; }
.theme-dark .sum-value { color: #06231A; }
.cum-row { margin-top: 20rpx; padding-top: 20rpx; border-top: 1rpx solid rgba(255,255,255,0.25); }
.theme-dark .cum-row { border-top-color: rgba(0,0,0,0.15); }
.cum-tip { font-size: 20rpx; margin-top: 18rpx; opacity: 0.8; }

.quick-row { display: flex; gap: 16rpx; padding: 24rpx 32rpx 0; }
.quick-btn {
  flex: 1;
  height: 88rpx;
  padding: 0 8rpx;
  background: var(--card);
  border: 1rpx solid var(--border);
  border-radius: 18rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8rpx;
  font-size: 26rpx;
  color: var(--text);
  box-shadow: var(--shadow);
  white-space: nowrap;
}
.quick-icon { color: var(--primary); font-size: 32rpx; font-weight: 600; }

.list { padding: 0 32rpx; }
.group-block { margin-bottom: 28rpx; }
.group-header {
  display: flex; align-items: center; justify-content: space-between;
  padding: 18rpx 20rpx; background: var(--card-sub); border-radius: 14rpx;
}
.group-left { display: flex; align-items: center; gap: 12rpx; }
.group-arrow { font-size: 22rpx; color: var(--text-sub); transition: transform 0.2s; }
.group-arrow.collapsed { transform: rotate(-90deg); }
.group-name { font-size: 28rpx; font-weight: 600; color: var(--text); }
.group-count { font-size: 20rpx; color: var(--text-mute); }
.group-right { display: flex; align-items: baseline; gap: 16rpx; }
.group-day { font-size: 26rpx; font-weight: 500; }
.group-amount { font-size: 22rpx; color: var(--text-mute); }
.group-cum {
  font-size: 20rpx; color: var(--text-sub); padding: 12rpx 20rpx 0;
}
.group-items { margin-top: 16rpx; }
.fund-card { margin-bottom: 20rpx; }
.fund-top { display: flex; align-items: flex-start; justify-content: space-between; }
.fund-name { font-size: 30rpx; font-weight: 600; color: var(--text); }
.fund-code { font-size: 22rpx; color: var(--text-mute); margin-top: 6rpx; }
.fund-change { font-size: 36rpx; font-weight: 700; }
.fund-bottom {
  display: flex; margin-top: 26rpx; padding-top: 22rpx;
  border-top: 1rpx solid var(--border);
}
.fund-meta { flex: 1; }
.fund-meta.right { text-align: right; }
.meta-label { font-size: 22rpx; color: var(--text-mute); }
.meta-value { font-size: 26rpx; font-weight: 500; margin-top: 6rpx; color: var(--text); }
.meta-link { font-size: 26rpx; color: var(--primary); margin-top: 6rpx; }
.list-tip { font-size: 22rpx; color: var(--text-mute); text-align: center; margin-top: 8rpx; }

.api-error-banner { margin: 0 32rpx 20rpx; padding: 20rpx 24rpx; background: var(--card); border-left: 6rpx solid var(--up); border-radius: 12rpx; font-size: 22rpx; color: var(--text-sub); line-height: 1.6; }
.empty { padding: 100rpx 32rpx; text-align: center; }
.empty-icon { font-size: 100rpx; color: var(--text-mute); opacity: 0.5; }
.empty-text { font-size: 32rpx; font-weight: 600; margin-top: 20rpx; }
.empty-sub { font-size: 24rpx; color: var(--text-sub); margin-top: 12rpx; }
.empty-btn { margin-top: 40rpx; }
.loading-tip { text-align: center; font-size: 24rpx; color: var(--text-mute); padding: 20rpx; }
</style>
