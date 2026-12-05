<script setup lang="ts">
import { onLaunch } from '@dcloudio/uni-app'
import { initTheme } from '@/stores/theme'

onLaunch(() => {
  initTheme()
})
</script>

<style lang="scss">
/* ============ 主题变量：浅色 ============ */
.theme-light {
  --bg: #F5F7FA;
  --card: #FFFFFF;
  --card-sub: #F0F3F7;
  --text: #1A1D24;
  --text-sub: #6B7482;
  --text-mute: #9AA3AF;
  --border: #E8ECF1;
  --primary: #0E7C4A;
  --primary-soft: #E9F5EF;
  --up: #E5453C;
  --down: #12A05C;
  --shadow: 0 6rpx 28rpx rgba(24, 39, 75, 0.06);
}

/* ============ 主题变量：暗色 ============ */
.theme-dark {
  --bg: #0E1116;
  --card: #171B22;
  --card-sub: #202631;
  --text: #ECEFF3;
  --text-sub: #9AA4B2;
  --text-mute: #6B7482;
  --border: #262D38;
  --primary: #3DDC97;
  --primary-soft: #163226;
  --up: #FF6B61;
  --down: #3DDC97;
  --shadow: 0 6rpx 28rpx rgba(0, 0, 0, 0.3);
}

/* ============ 基础 ============ */
page {
  background: var(--bg);
  color: var(--text);
  font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Helvetica Neue", sans-serif;
}

.page-root {
  min-height: 100vh;
  background: var(--bg);
  color: var(--text);
  box-sizing: border-box;
  transition: background 0.2s ease;
}

/* 自定义顶部导航 */
.custom-nav {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  height: 96rpx;
  padding-top: env(safe-area-inset-top);
  background: var(--card);
  border-bottom: 1rpx solid var(--border);
  font-size: 32rpx;
  font-weight: 600;
  color: var(--text);
  box-sizing: content-box;
}
.custom-nav .nav-title {
  line-height: 96rpx;
}
.custom-nav .nav-side {
  position: absolute;
  left: 24rpx;
  top: 50%;
  transform: translateY(-50%);
  font-size: 28rpx;
  color: var(--text-sub);
  display: flex;
  align-items: center;
  gap: 8rpx;
}

/* 通用卡片 */
.card {
  background: var(--card);
  border-radius: 20rpx;
  box-shadow: var(--shadow);
  padding: 28rpx;
  box-sizing: border-box;
}

/* 通用按钮 */
.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 80rpx;
  padding: 0 32rpx;
  border-radius: 16rpx;
  font-size: 28rpx;
  font-weight: 500;
  background: var(--primary);
  color: #FFFFFF;
  border: none;
}
.btn-ghost {
  background: transparent;
  color: var(--primary);
  border: 1rpx solid var(--primary);
}
.btn-block { width: 100%; }
.btn:disabled { opacity: 0.5; }

/* 涨跌色（中国习惯：涨红跌绿） */
.up { color: var(--up); }
.down { color: var(--down); }
.flat { color: var(--text-sub); }

/* 分区标题 */
.section-title {
  font-size: 30rpx;
  font-weight: 600;
  color: var(--text);
  margin: 36rpx 32rpx 20rpx;
}
</style>
