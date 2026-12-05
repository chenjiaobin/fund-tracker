<script setup lang="ts">
import { ref, computed } from 'vue'
import { onLoad, onReachBottom } from '@dcloudio/uni-app'
import { useThemeClass } from '@/stores/theme'
import { fetchQuote, fetchHistory } from '@/api/fund'
import { loadHoldings, saveHoldings, loadGroups, saveCustomGroups, runtime } from '@/utils/storage'
import type { FundQuote, Holding, NavRecord } from '@/utils/types'

const themeClass = useThemeClass()
const code = ref('')
const name = ref('')
const quote = ref<FundQuote | null>(null)
const amountInput = ref('')
const costInput = ref('')
const selectedGroup = ref('未分组')
const groups = ref<string[]>([])
const showGroupInput = ref(false)
const customGroupInput = ref('')
const loading = ref(true)
const saving = ref(false)

const costNum = computed(() => Number(costInput.value) || 0)
const amountNum = computed(() => Number(amountInput.value) || 0)
const totalProfit = computed(() => amountNum.value - costNum.value)
const totalRate = computed(() => costNum.value > 0 ? (totalProfit.value / costNum.value) * 100 : 0)

// 历史净值
const history = ref<NavRecord[]>([])
const historyPage = ref(1)
const hasMore = ref(false)
const historyLoading = ref(false)

function goBack() { uni.navigateBack() }
function goEstimate() {
  const displayName = name.value || quote.value?.name || code.value
  uni.navigateTo({
    url: `/pages/estimate/estimate?code=${code.value}&name=${encodeURIComponent(displayName)}`
  })
}
function cls(v: number) { return v > 0 ? 'up' : v < 0 ? 'down' : 'flat' }
function sign(v: number) { return v > 0 ? '+' : '' }
function fmt(v: number, d = 4) { return Number(v).toFixed(d) }

// 走势图数据：取已加载记录，按时间正序（最早在左）
const chartList = computed(() => [...history.value].reverse())
const chartStats = computed(() => {
  const vals = chartList.value.map(r => r.unitValue).filter(v => v > 0)
  if (!vals.length) return { min: 0, max: 1, span: 1 }
  const min = Math.min(...vals)
  const max = Math.max(...vals)
  return { min, max, span: max - min || 1 }
})

/** 单位净值柱高（rpx） */
function barHeight(r: NavRecord) {
  const { min, span } = chartStats.value
  return 24 + ((r.unitValue - min) / span) * 156
}

async function loadHistory(reset = false) {
  if (historyLoading.value) return
  if (!reset && !hasMore.value) return
  historyLoading.value = true
  const page = reset ? 1 : historyPage.value
  const { list, hasMore: more } = await fetchHistory(code.value, page, 20)
  if (reset) {
    history.value = list
  } else {
    // 去重合并（按日期）
    const existing = new Set(history.value.map(x => x.date))
    history.value = history.value.concat(list.filter(x => !existing.has(x.date)))
  }
  hasMore.value = more
  historyPage.value = page + 1
  historyLoading.value = false
}

onLoad(async (options: any) => {
  code.value = options?.code || ''
  // 名称优先级：URL 传入（搜索页） > 本地持仓 > 接口返回
  let passedName = ''
  if (options?.name) {
    try { passedName = decodeURIComponent(options.name) } catch (e) { passedName = options.name }
  }
  groups.value = loadGroups()
  const h = loadHoldings().find(x => x.code === code.value)
  if (h) {
    name.value = h.name && h.name !== code.value ? h.name : ''
    amountInput.value = h.amount > 0 ? String(h.amount) : ''
    costInput.value = h.cost > 0 ? String(h.cost) : ''
    selectedGroup.value = h.group || '未分组'
  }
  if (passedName && passedName !== code.value) name.value = passedName

  const q = await fetchQuote(code.value)
  quote.value = q
  if (q) {
    // 接口名称仅在本地仍无有效名称时兜底；返回纯代码视为无效
    if (!name.value && q.name && q.name !== code.value) name.value = q.name
    runtime.setQuote(q)
  }
  loading.value = false
  loadHistory(true)
})

onReachBottom(() => {
  if (hasMore.value) loadHistory(false)
})

/** 滚动到历史净值区 */
function scrollToHistory() {
  // #ifdef H5
  const el = document.querySelector('.chart-card') as HTMLElement | null
  if (el) {
    const top = el.getBoundingClientRect().top + window.pageYOffset - 90
    window.scrollTo({ top, behavior: 'smooth' })
    return
  }
  // #endif
  // #ifndef H5
  uni.createSelectorQuery().select('.history-anchor').boundingClientRect((rect: any) => {
    if (rect) uni.pageScrollTo({ scrollTop: rect.top - 90, duration: 300 })
  }).exec()
  // #endif
}

function chooseGroup(g: string) {
  if (g === '__custom__') {
    showGroupInput.value = true
    return
  }
  selectedGroup.value = g
  showGroupInput.value = false
}

function confirmCustomGroup() {
  const g = customGroupInput.value.trim()
  if (!g) {
    uni.showToast({ title: '请输入分组名', icon: 'none' })
    return
  }
  selectedGroup.value = g
  if (!groups.value.includes(g)) {
    groups.value = [...groups.value, g]
    saveCustomGroups(groups.value)
  }
  showGroupInput.value = false
  customGroupInput.value = ''
}

function saveAmount() {
  const val = Number(amountInput.value)
  const cost = Number(costInput.value)
  if (amountInput.value && (isNaN(val) || val < 0)) {
    uni.showToast({ title: '持仓金额填写不正确', icon: 'none' })
    return
  }
  if (costInput.value && (isNaN(cost) || cost < 0)) {
    uni.showToast({ title: '累计投入填写不正确', icon: 'none' })
    return
  }
  saving.value = true
  const holdings = loadHoldings()
  const idx = holdings.findIndex(h => h.code === code.value)
  if (idx >= 0) {
    holdings[idx].amount = val || 0
    holdings[idx].cost = cost || 0
    holdings[idx].group = selectedGroup.value
    holdings[idx].name = name.value || holdings[idx].name
  } else {
    const h: Holding = {
      code: code.value, name: name.value || code.value,
      amount: val || 0, cost: cost || 0, group: selectedGroup.value,
      addedAt: Date.now()
    }
    holdings.push(h)
  }
  saveHoldings(holdings)
  setTimeout(() => {
    saving.value = false
    uni.showToast({ title: '已保存', icon: 'success' })
  }, 200)
}
</script>

<template>
  <view class="page-root" :class="themeClass">
    <view class="custom-nav">
      <view class="nav-side" @tap="goBack">‹ 返回</view>
      <view class="nav-title">基金详情</view>
    </view>

    <view v-if="loading" class="status-tip">加载中…</view>

    <template v-else>
      <!-- 行情卡：接口失败时明确提示，不显示假数据 -->
      <view v-if="quote" class="detail-hero card">
        <view class="hero-name">{{ name || quote.name }}</view>
        <view class="hero-code">{{ code }}</view>
        <view class="hero-rate" :class="cls(quote.changeRate)">
          {{ sign(quote.changeRate) }}{{ fmt(quote.changeRate, 2) }}%
        </view>
        <view class="hero-hint">最新净值日涨跌</view>
        <view class="hero-grid">
          <view class="hero-cell">
            <view class="cell-label">单位净值</view>
            <view class="cell-value">{{ fmt(quote.unitValue) }}</view>
          </view>
          <view class="hero-cell">
            <view class="cell-label">累计净值</view>
            <view class="cell-value">{{ fmt(quote.totalValue) }}</view>
          </view>
          <view class="hero-cell">
            <view class="cell-label">净值日期</view>
            <view class="cell-value cell-sm">{{ quote.navDate || '--' }}</view>
          </view>
        </view>
      </view>
      <view v-else class="api-error-card card">
        <view class="api-error-title">净值获取失败</view>
        <view class="api-error-desc">未从接口拿到数据，这里不会显示任何估算数字。</view>
        <view class="api-error-hint">H5：请确认本地代理已启动；小程序：请配置 request 合法域名，或勾选「不校验合法域名」。</view>
      </view>

      <!-- 实时估算入口 -->
      <view class="estimate-entry" @tap="goEstimate">
        <view class="entry-left">
          <text class="entry-icon">⌁</text>
          <view>
            <view class="entry-title">盘中实时估算</view>
            <view class="entry-sub">按最新季报重仓股，算一算今天大概涨跌</view>
          </view>
        </view>
        <text class="entry-arrow">›</text>
      </view>

      <!-- 持仓金额 -->
      <view class="section-title">我的持仓</view>
      <view class="card amount-card">
        <view class="amount-row">
          <text class="amount-label">当前市值（元）</text>
        </view>
        <view class="amount-input-wrap">
          <text class="yuan">¥</text>
          <input
            class="amount-input"
            type="digit"
            v-model="amountInput"
            placeholder="输入当前持仓金额"
            placeholder-class="ph"
          />
        </view>
        <view class="profit-preview" v-if="quote && quote.changeRate !== 0 && amountNum > 0">
          按最新净值涨跌，今日预计盈亏
          <text :class="cls((amountNum * quote.changeRate) / (100 + quote.changeRate))">
            {{ sign((amountNum * quote.changeRate) / (100 + quote.changeRate)) }}¥{{ fmt((amountNum * quote.changeRate) / (100 + quote.changeRate), 2) }}
          </text>
        </view>

        <view class="field-divider"></view>

        <view class="amount-row">
          <text class="amount-label">累计投入本金（元）</text>
          <text class="amount-hint">各次买入总和</text>
        </view>
        <view class="amount-input-wrap">
          <text class="yuan">¥</text>
          <input
            class="amount-input"
            type="digit"
            v-model="costInput"
            placeholder="填入本金可算累计收益"
            placeholder-class="ph"
          />
        </view>
        <view class="total-profit-preview" v-if="costNum > 0 && amountNum > 0">
          <text class="tp-label">累计收益</text>
          <text class="tp-value" :class="cls(totalProfit)">
            {{ sign(totalProfit) }}¥{{ fmt(totalProfit, 2) }}
          </text>
          <text class="tp-rate" :class="cls(totalRate)">
            {{ sign(totalRate) }}{{ fmt(totalRate, 2) }}%
          </text>
        </view>

        <view class="field-divider"></view>

        <view class="amount-row">
          <text class="amount-label">分组</text>
          <text class="amount-hint">用于首页归类展示</text>
        </view>
        <view class="group-chips">
          <view
            class="group-chip"
            v-for="g in groups"
            :key="g"
            :class="{ active: selectedGroup === g }"
            @tap="chooseGroup(g)"
          >{{ g }}</view>
          <view class="group-chip add-chip" @tap="chooseGroup('__custom__')">＋ 自定义</view>
        </view>
        <view class="custom-group-row" v-if="showGroupInput">
          <input
            class="custom-group-input"
            v-model="customGroupInput"
            placeholder="输入新分组名"
            placeholder-class="ph"
            @confirm="confirmCustomGroup"
          />
          <view class="custom-group-btn" @tap="confirmCustomGroup">确定</view>
        </view>

        <view class="btn btn-block save-btn" @tap="saveAmount">保存持仓信息</view>
      </view>

      <!-- 引导入口 -->
      <view class="history-entry" @tap="scrollToHistory">
        <view class="entry-left">
          <text class="entry-icon">▤</text>
          <view>
            <view class="entry-title">历史净值</view>
            <view class="entry-sub">近 20 个交易日走势与明细</view>
          </view>
        </view>
        <text class="entry-arrow">↓</text>
      </view>

      <!-- 历史净值走势 -->
      <view class="section-title history-anchor">历史净值走势</view>
      <view class="card chart-card">
        <view v-if="!history.length && historyLoading" class="chart-placeholder">加载中…</view>
        <view v-else-if="!history.length" class="chart-placeholder">暂无历史数据</view>
        <template v-else>
          <view class="chart-meta">
            <text class="chart-range">近 {{ history.length }} 个交易日</text>
            <text class="chart-legend"><text class="dot up-dot"></text>涨 <text class="dot down-dot"></text>跌</text>
          </view>
          <view class="chart-area">
            <view class="chart-grid-line"></view>
            <view class="chart-bars">
              <view
                class="chart-bar-col"
                v-for="(r, idx) in chartList"
                :key="r.date + '_' + idx"
              >
                <view
                  class="chart-bar"
                  :class="r.changeRate > 0 ? 'bar-up' : r.changeRate < 0 ? 'bar-down' : 'bar-flat'"
                  :style="{ height: barHeight(r) + 'rpx' }"
                ></view>
              </view>
            </view>
          </view>
          <view class="chart-axis">
            <text class="axis-date">{{ chartList[0]?.date?.slice(5) }}</text>
            <text class="axis-date axis-right">{{ chartList[chartList.length-1]?.date?.slice(5) }}</text>
          </view>
        </template>
      </view>

      <!-- 历史净值列表 -->
      <view class="section-title">历史净值明细</view>
      <view class="card history-card">
        <view class="hist-head">
          <text class="h-col date-col">日期</text>
          <text class="h-col val-col">单位净值</text>
          <text class="h-col val-col">累计净值</text>
          <text class="h-col rate-col">日涨跌</text>
        </view>
        <view class="hist-row" v-for="(r, idx) in history" :key="r.date + '_' + idx">
          <text class="h-col date-col">{{ r.date }}</text>
          <text class="h-col val-col">{{ fmt(r.unitValue) }}</text>
          <text class="h-col val-col">{{ fmt(r.totalValue) }}</text>
          <text class="h-col rate-col" :class="cls(r.changeRate)">
            {{ r.changeRate > 0 ? '+' : '' }}{{ fmt(r.changeRate, 2) }}%
          </text>
        </view>
        <view class="hist-more" v-if="hasMore" @tap="loadHistory(false)">
          {{ historyLoading ? '加载中…' : '加载更多 ↓' }}
        </view>
        <view class="hist-end" v-else-if="history.length">— 没有更多了 —</view>
      </view>

      <view class="disclaimer">数据来自公开接口的历史净值，仅供参考，请以基金公司公告为准。</view>
    </template>
  </view>
</template>

<style scoped lang="scss">
.status-tip { text-align: center; color: var(--text-sub); font-size: 26rpx; padding: 120rpx 32rpx; }
.detail-hero { margin: 24rpx 32rpx 0; text-align: center; padding: 40rpx 28rpx; }
.hero-name { font-size: 34rpx; font-weight: 700; color: var(--text); }
.hero-code { font-size: 24rpx; color: var(--text-mute); margin-top: 8rpx; }
.hero-rate { font-size: 72rpx; font-weight: 700; margin-top: 24rpx; }
.hero-hint { font-size: 22rpx; color: var(--text-mute); margin-top: 4rpx; }
.hero-grid { display: flex; margin-top: 36rpx; padding-top: 28rpx; border-top: 1rpx solid var(--border); }
.hero-cell { flex: 1; }
.cell-label { font-size: 22rpx; color: var(--text-mute); }
.cell-value { font-size: 30rpx; font-weight: 600; margin-top: 8rpx; color: var(--text); }
.cell-sm { font-size: 24rpx; }
.api-error-card { margin: 28rpx 32rpx 0; padding: 28rpx; border: 1rpx solid var(--border); }
.api-error-title { font-size: 28rpx; font-weight: 700; color: var(--up); }
.api-error-desc { font-size: 24rpx; color: var(--text-sub); margin-top: 12rpx; line-height: 1.6; }
.api-error-hint { font-size: 22rpx; color: var(--text-mute); margin-top: 12rpx; line-height: 1.6; }

.amount-card { margin: 0 32rpx; }
.amount-row { margin-bottom: 20rpx; }
.amount-label { font-size: 26rpx; color: var(--text-sub); }
.amount-input-wrap {
  display: flex; align-items: center; height: 96rpx;
  background: var(--card-sub); border-radius: 16rpx; padding: 0 24rpx; gap: 12rpx;
}
.yuan { font-size: 36rpx; font-weight: 600; color: var(--text); }
.amount-input { flex: 1; font-size: 40rpx; font-weight: 600; color: var(--text); }
.ph { color: var(--text-mute); font-size: 26rpx; font-weight: 400; }
.profit-preview { font-size: 24rpx; color: var(--text-sub); margin-top: 20rpx; }
.amount-hint { font-size: 20rpx; color: var(--text-mute); margin-left: auto; }
.field-divider { height: 1rpx; background: var(--border); margin: 30rpx 0; }
.total-profit-preview {
  display: flex; align-items: baseline; gap: 16rpx; margin-top: 20rpx;
  padding: 18rpx 22rpx; background: var(--card-sub); border-radius: 12rpx;
}
.tp-label { font-size: 22rpx; color: var(--text-sub); }
.tp-value { font-size: 32rpx; font-weight: 600; }
.tp-rate { font-size: 24rpx; margin-left: auto; }
.save-btn { margin-top: 32rpx; }

/* 分组选择 */
.group-chips { display: flex; flex-wrap: wrap; gap: 14rpx; margin-top: 4rpx; }
.group-chip {
  padding: 12rpx 22rpx; border-radius: 999rpx; font-size: 24rpx;
  background: var(--card-sub); border: 1rpx solid var(--border); color: var(--text-sub);
}
.group-chip.active { background: var(--primary); border-color: var(--primary); color: #FFFFFF; }
.theme-dark .group-chip.active { color: #06231A; }
.add-chip { color: var(--primary); border-style: dashed; }
.custom-group-row { display: flex; align-items: center; gap: 16rpx; margin-top: 20rpx; }
.custom-group-input {
  flex: 1; height: 76rpx; padding: 0 20rpx; font-size: 26rpx;
  background: var(--card-sub); border-radius: 12rpx; color: var(--text);
}
.custom-group-btn {
  padding: 18rpx 30rpx; background: var(--primary); color: #FFFFFF;
  border-radius: 12rpx; font-size: 26rpx;
}
.theme-dark .custom-group-btn { color: #06231A; }

/* 实时估算入口 */
.estimate-entry {
  display: flex; align-items: center; justify-content: space-between;
  margin: 24rpx 32rpx 0; padding: 24rpx 28rpx;
  background: var(--primary-soft); border-radius: 16rpx;
}
.estimate-entry .entry-icon { font-size: 44rpx; }

/* 历史净值引导入口 */
.history-entry {
  display: flex; align-items: center; justify-content: space-between;
  margin: 24rpx 32rpx 0; padding: 24rpx 28rpx;
  background: var(--primary-soft); border-radius: 16rpx;
}
.entry-left { display: flex; align-items: center; gap: 18rpx; }
.entry-icon { font-size: 40rpx; color: var(--primary); }
.entry-title { font-size: 26rpx; font-weight: 600; color: var(--text); }
.entry-sub { font-size: 20rpx; color: var(--text-sub); margin-top: 6rpx; }
.entry-arrow { font-size: 34rpx; color: var(--primary); }

/* 历史走势 */
.chart-card { margin: 0 32rpx; }
.chart-placeholder { text-align: center; font-size: 24rpx; color: var(--text-mute); padding: 60rpx 0; }
.chart-meta { display: flex; justify-content: space-between; align-items: center; margin-bottom: 24rpx; }
.chart-range { font-size: 22rpx; color: var(--text-sub); }
.chart-legend { font-size: 20rpx; color: var(--text-mute); display: flex; align-items: center; gap: 8rpx; }
.dot { width: 14rpx; height: 14rpx; border-radius: 50%; display: inline-block; }
.up-dot { background: var(--up); }
.down-dot { background: var(--down); }
.chart-area { position: relative; height: 200rpx; }
.chart-grid-line { position: absolute; left: 0; right: 0; bottom: 0; height: 1rpx; background: var(--border); }
.chart-bars { display: flex; align-items: flex-end; height: 200rpx; gap: 3rpx; }
.chart-bar-col { flex: 1; display: flex; align-items: flex-end; height: 100%; }
.chart-bar { width: 100%; border-radius: 4rpx 4rpx 0 0; min-height: 8rpx; }
.bar-up { background: var(--up); }
.bar-down { background: var(--down); }
.bar-flat { background: var(--text-mute); }
.chart-axis { display: flex; justify-content: space-between; margin-top: 12rpx; }
.axis-date { font-size: 20rpx; color: var(--text-mute); }
.axis-right { text-align: right; }

/* 历史明细 */
.history-card { margin: 0 32rpx; padding: 16rpx 24rpx; }
.hist-head, .hist-row { display: flex; align-items: center; padding: 16rpx 0; }
.hist-head { border-bottom: 1rpx solid var(--border); }
.h-col { font-size: 22rpx; }
.date-col { flex: 1.4; color: var(--text-sub); }
.val-col { flex: 1.1; text-align: right; color: var(--text); }
.rate-col { flex: 1; text-align: right; font-weight: 500; }
.hist-head .h-col { color: var(--text-mute); font-size: 20rpx; }
.hist-row { border-bottom: 1rpx solid var(--border); }
.hist-row:last-of-type { border-bottom: none; }
.hist-more { text-align: center; font-size: 24rpx; color: var(--primary); padding: 24rpx 0 8rpx; }
.hist-end { text-align: center; font-size: 20rpx; color: var(--text-mute); padding: 24rpx 0 8rpx; }

.disclaimer { font-size: 20rpx; color: var(--text-mute); line-height: 1.6; margin: 32rpx; text-align: center; }
</style>
