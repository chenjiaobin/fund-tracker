<script setup lang="ts">
import { ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import { useThemeClass } from '@/stores/theme'
import { estimateFund } from '@/api/estimate'
import { searchFunds } from '@/api/fund'
import { loadHoldings } from '@/utils/storage'
import type { FundEstimate, SearchResult } from '@/utils/types'

const themeClass = useThemeClass()
function goBack() { uni.navigateBack() }

const keyword = ref('')
const loading = ref(false)
const result = ref<FundEstimate | null>(null)
const errorMsg = ref('')
const holdings = ref(loadHoldings())

function cls(v: number) { return v > 0 ? 'up' : v < 0 ? 'down' : 'flat' }
function sign(v: number) { return v > 0 ? '+' : '' }
function fmt(v: number, d = 2) { return v.toFixed(d) }

async function doEstimate(code?: string, presetName = '') {
  const target = (code ?? keyword.value).trim()
  if (!/^\d{6}$/.test(target)) {
    errorMsg.value = '请输入 6 位基金代码'
    return
  }
  loading.value = true
  errorMsg.value = ''
  result.value = null
  if (code) keyword.value = code

  // 名称优先用跳转页带过来的，否则再查搜索接口
  let fundName = presetName || target
  if (!presetName) {
    try {
      const list = await searchFunds(target)
      const hit = list.find((x: SearchResult) => x.code === target)
      if (hit) fundName = hit.name
    } catch (e) {}
  }

  const est = await estimateFund(target, fundName)
  loading.value = false
  if (!est.stocks.length) {
    errorMsg.value = est.blocked
      ? '当前浏览器（Chrome / Edge）被天天基金接口限制，无法获取持仓数据。请在手机浏览器或 Firefox / Safari 中打开本应用使用估算功能。'
      : '未获取到该基金的持仓数据，可能是新基金或接口暂不可用'
    return
  }
  result.value = est
}

function pickHolding(code: string) {
  doEstimate(code)
}

// 从详情页跳转过来时，自动填入代码并开始估算
onLoad((options: any) => {
  const passedCode = options?.code || ''
  let passedName = ''
  if (options?.name) {
    try { passedName = decodeURIComponent(options.name) } catch (e) { passedName = options.name }
  }
  if (/^\d{6}$/.test(passedCode)) {
    keyword.value = passedCode
    doEstimate(passedCode, passedName !== passedCode ? passedName : '')
  }
})
</script>

<template>
  <view class="page-root" :class="themeClass">
    <view class="custom-nav">
      <view class="nav-side" @tap="goBack">‹ 返回</view>
      <view class="nav-title">盘中实时估算</view>
    </view>

    <view class="intro">
      <view class="intro-title">按持仓算一算</view>
      <view class="intro-sub">根据基金最新披露的前十大重仓股权重 × 个股实时涨跌，估算基金盘中涨跌。与"添加自选"里的已公布净值不同，这里看的是盘中方向。</view>
    </view>

    <!-- 输入区 -->
    <view class="search-card card">
      <view class="search-row">
        <input
          class="code-input"
          v-model="keyword"
          type="number"
          :maxlength="6"
          placeholder="输入 6 位基金代码"
          placeholder-class="ph"
          @confirm="doEstimate()"
        />
        <view class="btn estimate-btn" @tap="doEstimate()" :class="{ disabled: loading }">
          {{ loading ? '估算中' : '估算' }}
        </view>
      </view>
      <view v-if="holdings.length" class="quick-pick">
        <view class="pick-label">我的自选快速估算：</view>
        <scroll-view class="pick-scroll" scroll-x :show-scrollbar="false">
          <view class="pick-track">
            <view
              class="pick-chip"
              v-for="h in holdings"
              :key="h.code"
              @tap="pickHolding(h.code)"
            >{{ h.name }} <text class="pick-code">{{ h.code }}</text></view>
          </view>
        </scroll-view>
      </view>
    </view>

    <view v-if="errorMsg" class="error-tip">{{ errorMsg }}</view>

    <!-- 估算结果 -->
    <view v-if="result" class="result">
      <view class="result-hero card">
        <view class="hero-name">{{ result.fundName }} <text class="hero-code">{{ result.fundCode }}</text></view>
        <view class="hero-rate" :class="cls(result.estimateRate)">
          {{ sign(result.estimateRate) }}{{ fmt(result.estimateRate) }}<text class="hero-unit">%</text>
        </view>
        <view class="hero-label">估算涨跌幅（加权）</view>
        <view class="hero-meta">
          <text>持仓覆盖 {{ fmt(result.coveredWeight, 1) }}%</text>
          <text class="dot">·</text>
          <text>{{ result.reportDate || '—' }} 季报</text>
        </view>
        <view v-if="result.coveredWeight < 30" class="low-cover-tip">前十大持股仅覆盖 {{ fmt(result.coveredWeight, 1) }}%，多为 ETF 联接 / QDII 基金，主要资产（目标 ETF）未直接披露，估算偏差可能较大</view>
        <view v-if="!result.hasLiveQuote" class="not-open-tip">当前非交易时段或未获取到实时行情，个股涨跌暂为 0（用昨收价估算）</view>
        <view v-else class="quote-time">行情时间 {{ result.quoteTime || '实时' }}</view>
      </view>

      <view class="section-title">持仓明细 · 前十大重仓</view>
      <view class="detail-card card">
        <view class="table-head">
          <text class="th-stock">股票</text>
          <text class="th-weight">权重</text>
          <text class="th-rate">实时涨跌</text>
          <text class="th-contrib">贡献</text>
        </view>
        <view class="detail-row" v-for="s in result.stocks" :key="s.code">
          <view class="td-stock">
            <view class="stock-name">{{ s.name }}</view>
            <view class="stock-code">{{ s.code }}<text v-if="s.market === '116'" class="hk-tag">港股</text></view>
          </view>
          <text class="td-weight">{{ fmt(s.weight, 2) }}%</text>
          <text class="td-rate" :class="cls(s.changeRate)">{{ sign(s.changeRate) }}{{ fmt(s.changeRate) }}%</text>
          <text class="td-contrib" :class="cls(s.contribute)">{{ sign(s.contribute) }}{{ fmt(s.contribute) }}%</text>
        </view>
      </view>

      <view class="disclaimer">
        <view class="disclaim-title">为什么是"估算"</view>
        <view class="disclaim-line">· 季报只披露前十大重仓股，覆盖约 {{ fmt(result.coveredWeight, 0) }}%，其余持仓未计入</view>
        <view class="disclaim-line">· 基金经理可能已调仓，实际持仓与季报有滞后（最多约 3 个月）</view>
        <view class="disclaim-line">· ACTIVE 基金偏差较大，指数基金偏差较小；最终以基金公司公布净值为准</view>
        <view class="disclaim-line">· 本结果仅供盘中参考，不构成投资建议</view>
      </view>
    </view>

    <view v-else-if="!loading" class="empty-state">
      <view class="empty-icon">⌁</view>
      <view class="empty-text">输入基金代码，看看盘中大概涨跌</view>
      <view class="empty-sub">支持任意场外基金 · 基于季报持仓加权估算</view>
    </view>

    <view style="height: 60rpx"></view>
  </view>
</template>

<style scoped lang="scss">
.intro { padding: 28rpx 32rpx 0; }
.intro-title { font-size: 34rpx; font-weight: 700; color: var(--text); }
.intro-sub { font-size: 24rpx; color: var(--text-sub); line-height: 1.6; margin-top: 12rpx; }

.search-card { margin: 28rpx 32rpx 0; }
.search-row { display: flex; gap: 16rpx; align-items: center; }
.code-input {
  flex: 1; height: 84rpx; background: var(--card-sub); border-radius: 14rpx;
  padding: 0 24rpx; font-size: 30rpx; color: var(--text);
}
.ph { color: var(--text-mute); }
.estimate-btn { height: 84rpx; min-width: 150rpx; }
.estimate-btn.disabled { opacity: 0.6; }
.quick-pick { margin-top: 24rpx; }
.pick-label { font-size: 22rpx; color: var(--text-sub); }
.pick-scroll { width: 100%; margin-top: 14rpx; white-space: nowrap; }
.pick-track { display: inline-flex; gap: 14rpx; }
.pick-chip {
  display: inline-block; padding: 12rpx 18rpx; background: var(--card-sub);
  border-radius: 999rpx; font-size: 22rpx; color: var(--text);
}
.pick-code { color: var(--text-mute); margin-left: 6rpx; }
.error-tip {
  margin: 24rpx 32rpx 0; padding: 20rpx; background: var(--card);
  border-radius: 14rpx; font-size: 24rpx; color: var(--up); text-align: center;
}

.result { margin-top: 8rpx; }
.result-hero { margin: 28rpx 32rpx 0; text-align: center; }
.hero-name { font-size: 28rpx; color: var(--text-sub); }
.hero-code { font-size: 22rpx; color: var(--text-mute); margin-left: 8rpx; }
.hero-rate { font-size: 80rpx; font-weight: 700; margin-top: 20rpx; line-height: 1; }
.hero-unit { font-size: 40rpx; margin-left: 4rpx; }
.hero-label { font-size: 22rpx; color: var(--text-sub); margin-top: 14rpx; }
.hero-meta { font-size: 22rpx; color: var(--text-mute); margin-top: 16rpx; }
.dot { margin: 0 10rpx; }
.low-cover-tip {
  font-size: 20rpx; color: var(--up); margin-top: 18rpx;
  padding: 14rpx 18rpx; background: var(--card-sub); border-radius: 12rpx; line-height: 1.5;
}
.not-open-tip {
  font-size: 20rpx; color: var(--text-sub); margin-top: 20rpx;
  padding: 14rpx; background: var(--card-sub); border-radius: 12rpx; line-height: 1.5;
}
.quote-time { font-size: 20rpx; color: var(--text-mute); margin-top: 16rpx; }

.detail-card { margin: 0 32rpx; padding: 12rpx 24rpx; }
.table-head, .detail-row { display: flex; align-items: center; }
.table-head {
  padding: 16rpx 0; border-bottom: 1rpx solid var(--border);
  font-size: 20rpx; color: var(--text-mute);
}
.th-stock, .td-stock { flex: 1.6; }
.th-weight, .td-weight { flex: 0.8; text-align: right; }
.th-rate, .td-rate { flex: 1; text-align: right; }
.th-contrib, .td-contrib { flex: 0.9; text-align: right; }
.detail-row { padding: 20rpx 0; border-bottom: 1rpx solid var(--border); }
.detail-row:last-child { border-bottom: none; }
.stock-name { font-size: 26rpx; color: var(--text); font-weight: 500; }
.stock-code { font-size: 20rpx; color: var(--text-mute); margin-top: 4rpx; }
.hk-tag {
  font-size: 18rpx; color: var(--primary); border: 1rpx solid var(--primary);
  border-radius: 6rpx; padding: 0 6rpx; margin-left: 8rpx;
}
.td-weight { font-size: 24rpx; color: var(--text-sub); }
.td-rate, .td-contrib { font-size: 24rpx; font-weight: 500; }

.disclaimer {
  margin: 28rpx 32rpx 0; padding: 24rpx; background: var(--card-sub);
  border-radius: 16rpx;
}
.disclaim-title { font-size: 24rpx; font-weight: 600; color: var(--text); margin-bottom: 14rpx; }
.disclaim-line { font-size: 21rpx; color: var(--text-sub); line-height: 1.8; }

.empty-state { padding: 140rpx 32rpx; text-align: center; }
.empty-icon { font-size: 100rpx; color: var(--text-mute); opacity: 0.5; }
.empty-text { font-size: 30rpx; color: var(--text-sub); margin-top: 20rpx; }
.empty-sub { font-size: 22rpx; color: var(--text-mute); margin-top: 12rpx; }
</style>
