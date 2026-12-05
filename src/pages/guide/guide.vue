<script setup lang="ts">
import { useThemeClass } from '@/stores/theme'

const themeClass = useThemeClass()
function goBack() { uni.navigateBack() }
</script>

<template>
  <view class="page-root" :class="themeClass">
    <view class="custom-nav">
      <view class="nav-side" @tap="goBack">‹ 返回</view>
      <view class="nav-title">使用说明</view>
    </view>

    <!-- 简介 -->
    <view class="hero card">
      <view class="hero-title">基金管家 · 使用说明</view>
      <view class="hero-desc">一个本地优先的基金自选工具：查净值、记持仓、看盈亏、做分析。数据保存在你自己的设备上，不需要注册账号，也没有服务器。</view>
      <view class="hero-tags">
        <text class="hero-tag">无需服务器</text>
        <text class="hero-tag">数据存在本机</text>
        <text class="hero-tag">红涨绿跌</text>
      </view>
    </view>

    <!-- 快速上手 -->
    <view class="section-title">01 / 快速上手</view>
    <view class="card guide-card">
      <view class="step">
        <view class="step-no">1</view>
        <view class="step-body">
          <view class="step-title">添加自选</view>
          <view class="step-text">首页点「添加自选」，输入基金代码或名称搜索，点结果即可加入自选列表。</view>
        </view>
      </view>
      <view class="step">
        <view class="step-no">2</view>
        <view class="step-body">
          <view class="step-title">记录持仓</view>
          <view class="step-text">进入基金详情页，编辑「当前市值」和「累计投入本金」。累计收益 = 市值 − 投入，不用填份额。</view>
        </view>
      </view>
      <view class="step">
        <view class="step-no">3</view>
        <view class="step-body">
          <view class="step-title">设置分组</view>
          <view class="step-text">在详情页选一个分组（如医药、科技/半导体），首页会按分组折叠展示，每组的小计一目了然。</view>
        </view>
      </view>
      <view class="step">
        <view class="step-no">4</view>
        <view class="step-body">
          <view class="step-title">查看盈亏</view>
          <view class="step-text">首页顶部是总市值、当日盈亏、累计收益的汇总；点开每只基金可看净值、今日盈亏和历史净值走势。</view>
        </view>
      </view>
    </view>

    <!-- 功能地图 -->
    <view class="section-title">02 / 功能地图</view>
    <view class="card guide-card">
      <view class="fn-item">
        <view class="fn-name">自选（首页）</view>
        <view class="fn-desc">汇总盈亏、分组列表、大盘指数横滑条；下拉刷新可强制更新行情。</view>
      </view>
      <view class="fn-item">
        <view class="fn-name">搜索</view>
        <view class="fn-desc">按代码或名称找基金，这是「添加自选」的入口。</view>
      </view>
      <view class="fn-item">
        <view class="fn-name">详情</view>
        <view class="fn-desc">净值、累计净值、今日盈亏、累计收益；编辑持仓与分组；查看历史净值柱状图与明细。</view>
      </view>
      <view class="fn-item">
        <view class="fn-name">实时估算</view>
        <view class="fn-desc">独立于搜索的入口。输入代码，按季报前十大重仓股权重 × 个股实时涨跌，估算盘中涨跌方向。</view>
      </view>
      <view class="fn-item">
        <view class="fn-name">分析</view>
        <view class="fn-desc">持仓风险、行情预测、加仓建议、收盘分析四类 AI 分析，会带上你的成本与分组情况。</view>
      </view>
      <view class="fn-item">
        <view class="fn-name">设置</view>
        <view class="fn-desc">主题切换、DeepSeek Key、接口连通性测试、清除临时缓存、查看本说明。</view>
      </view>
    </view>

    <!-- 两种涨跌 -->
    <view class="section-title">03 / 两种「涨跌」要分清</view>
    <view class="card guide-card">
      <view class="compare-row">
        <view class="compare-col">
          <view class="compare-label">已公布净值</view>
          <view class="compare-text">首页与详情页显示的涨跌幅，是基金公司公布的最新净值日涨跌。官方已下架实时估值接口，所以这个数字是「上一交易日」的，不是此刻盘中的。</view>
        </view>
        <view class="compare-col">
          <view class="compare-label">盘中实时估算</view>
          <view class="compare-text">「实时估算」页给出的数字，用季报重仓股和实时股价现算，反映盘中方向。它不是官方估值，与最终净值会有偏差。</view>
        </view>
      </view>
      <view class="key-line">一句话：想看「昨天赚了多少」看首页，想看「今天大概在涨还是在跌」看实时估算。</view>
    </view>

    <!-- 数据说明 -->
    <view class="section-title">04 / 数据与隐私</view>
    <view class="card guide-card">
      <view class="kv-row">
        <view class="kv-key">保存在本机</view>
        <view class="kv-val">自选列表、持仓金额、累计投入、分组、主题、API Key → 存本地存储，卸载应用或清除浏览器数据会丢失。</view>
      </view>
      <view class="kv-row">
        <view class="kv-key">临时缓存</view>
        <view class="kv-val">行情、AI 分析结果、大盘指数 → 只在内存里，重启应用或切后台回收后自动清除，可在设置里手动清。</view>
      </view>
      <view class="kv-row">
        <view class="kv-key">API Key</view>
        <view class="kv-val">DeepSeek Key 只存在你的设备上，前端直连，不经过任何自有服务器。但真机抓包可见，介意的话请自行权衡。</view>
      </view>
      <view class="kv-row">
        <view class="kv-key">多设备同步</view>
        <view class="kv-val">不需要登录，数据存在各自设备本地。设置页有「导出配置 / 导入配置」：一端导出 JSON，传到另一端导入即可同步持仓。导出文件含 API Key，注意保管。</view>
      </view>
    </view>

    <!-- 常见问题 -->
    <view class="section-title">05 / 常见问题</view>
    <view class="card guide-card faq-card">
      <view class="faq-item">
        <view class="faq-q">Q：为什么查不到实时估值？</view>
        <view class="faq-a">A：天天基金的实时估值接口已失效（返回 404），现在统一用已公布净值。盘中方向请去「实时估算」看加权估算。</view>
      </view>
      <view class="faq-item">
        <view class="faq-q">Q：估算为什么和最后公布的净值对不上？</view>
        <view class="faq-a">A：季报只披露前十大重仓，覆盖通常 60~80%；基金经理还可能调仓，最多滞后约 3 个月。ETF 联接基金更特殊，主要资产是目标 ETF，直接持股覆盖率可能只有 20%，偏差会更大。</view>
      </view>
      <view class="faq-item">
        <view class="faq-q">Q：港股基金能估算吗？</view>
        <view class="faq-a">A：能。持仓里的港股会自动用港股行情计算，并在代码后标注「港股」。恒生科技、QDII 这类基金都支持。</view>
      </view>
      <view class="faq-item">
        <view class="faq-q">Q：真机上接口调不通怎么办？</view>
        <view class="faq-a">A：小程序或 App 需在后台把 fundmobapi.eastmoney.com、fundsuggest.eastmoney.com、hq.sinajs.cn 加入 request 合法域名；开发阶段可勾选「不校验合法域名」。本地 H5 已配好代理，直接能用。接口不通时页面会明确提示失败，不会显示任何模拟数字。</view>
      </view>
      <view class="faq-item">
        <view class="faq-q">Q：收盘分析能自动推送吗？</view>
        <view class="faq-a">A：不能。没有服务器就无法后台定时推送。收盘后进入「分析 → 收盘分析」手动一键生成即可。</view>
      </view>
      <view class="faq-item">
        <view class="faq-q">Q：为什么桌面 Chrome / Edge 里「实时估算」用不了？</view>
        <view class="faq-a">A：持仓接口对这些浏览器做了限制。此时页面会明确提示，不会显示假数据。换手机浏览器或 Firefox / Safari 即可正常使用；净值、指数、搜索、历史等其他功能不受影响。</view>
        <view class="faq-q">Q：为什么红色是涨、绿色是跌？</view>
        <view class="faq-a">A：按 A 股习惯显示，与欧美市场相反。港股同样按此规则展示，方便统一阅读。</view>
      </view>
    </view>

    <!-- 免责 -->
    <view class="card guide-card disclaimer-card">
      <view class="disclaim-title">免责声明</view>
      <view class="disclaim-text">本应用所有数据和 AI 分析结果仅供参考，不构成任何投资建议。基金有风险，投资需谨慎，最终以基金公司公布的净值和官方公告为准。</view>
    </view>

    <view style="height: 60rpx"></view>
  </view>
</template>

<style scoped lang="scss">
.hero { margin: 28rpx 32rpx 0; padding: 30rpx; }
.hero-title { font-size: 34rpx; font-weight: 700; color: var(--text); }
.hero-desc { font-size: 24rpx; color: var(--text-sub); line-height: 1.75; margin-top: 16rpx; }
.hero-tags { display: flex; flex-wrap: wrap; gap: 12rpx; margin-top: 20rpx; }
.hero-tag {
  font-size: 20rpx; color: var(--primary); background: var(--primary-soft);
  border-radius: 999rpx; padding: 8rpx 18rpx;
}

.section-title { margin: 40rpx 32rpx 18rpx; font-size: 26rpx; font-weight: 700; color: var(--text); }
.guide-card { margin: 0 32rpx; padding: 12rpx 28rpx; }

.step { display: flex; gap: 20rpx; padding: 22rpx 0; border-bottom: 1rpx solid var(--border); }
.step:last-child { border-bottom: none; }
.step-no {
  flex: none; width: 44rpx; height: 44rpx; border-radius: 50%;
  background: var(--primary-soft); color: var(--primary);
  font-size: 24rpx; font-weight: 700; text-align: center; line-height: 44rpx;
}
.step-body { flex: 1; }
.step-title { font-size: 26rpx; font-weight: 600; color: var(--text); }
.step-text { font-size: 23rpx; color: var(--text-sub); line-height: 1.7; margin-top: 8rpx; }

.fn-item { padding: 20rpx 0; border-bottom: 1rpx solid var(--border); }
.fn-item:last-child { border-bottom: none; }
.fn-name { font-size: 25rpx; font-weight: 600; color: var(--primary); }
.fn-desc { font-size: 23rpx; color: var(--text-sub); line-height: 1.7; margin-top: 8rpx; }

.compare-row { display: flex; gap: 24rpx; padding: 8rpx 0 4rpx; }
.compare-col { flex: 1; }
.compare-label { font-size: 24rpx; font-weight: 600; color: var(--text); margin-bottom: 10rpx; }
.compare-text { font-size: 22rpx; color: var(--text-sub); line-height: 1.7; }
.key-line {
  font-size: 22rpx; color: var(--text); line-height: 1.7; margin-top: 20rpx;
  padding: 18rpx; background: var(--card-sub); border-radius: 12rpx;
}

.kv-row { padding: 18rpx 0; border-bottom: 1rpx solid var(--border); }
.kv-row:last-child { border-bottom: none; }
.kv-key { font-size: 24rpx; font-weight: 600; color: var(--text); }
.kv-val { font-size: 22rpx; color: var(--text-sub); line-height: 1.7; margin-top: 8rpx; }

.faq-item { padding: 20rpx 0; border-bottom: 1rpx solid var(--border); }
.faq-item:last-child { border-bottom: none; }
.faq-q { font-size: 24rpx; font-weight: 600; color: var(--text); }
.faq-a { font-size: 22rpx; color: var(--text-sub); line-height: 1.75; margin-top: 10rpx; }

.disclaimer-card { margin-top: 40rpx; padding: 28rpx; }
.disclaim-title { font-size: 24rpx; font-weight: 600; color: var(--up); }
.disclaim-text { font-size: 22rpx; color: var(--text-sub); line-height: 1.75; margin-top: 12rpx; }
</style>
