import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vite'
import Uni from '@uni-helper/plugin-uni'

export default defineConfig({
  // GitHub Pages 项目站是子路径（/fund-tracker/），构建时用相对路径避免资源 404；
  // 本地 dev 与 WorkBuddy 根路径部署仍用 '/'
  base: process.env.GITHUB_PAGES === 'true' ? './' : '/',
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url))
    }
  },
  plugins: [
    // https://uni-helper.js.org/plugin-uni
    Uni(),
  ],
  // H5 本地开发代理：基金公开接口跨域转发
  server: {
    port: 5173,
    proxy: {
      // 天天基金 App 版接口（净值/历史/持仓）：无需 Referer，小程序与 H5 共用同一套解析
      '/fund-api/mobapi': {
        target: 'https://fundmobapi.eastmoney.com',
        changeOrigin: true,
        rewrite: (p: string) => p.replace(/^\/fund-api\/mobapi/, ''),
        configure: (proxy: any) => {
          proxy.on('proxyReq', (proxyReq: any) => {
            // 上游对桌面 Chrome UA 做风控（ErrCode 61136403），覆盖为 App UA；
            // 小程序自带微信 UA，不在代理内，实测正常。
            proxyReq.setHeader('User-Agent', 'EMProjJijin/6.5.0 (iPhone; iOS 16.6; Scale/3.00)')
          })
        }
      },
      '/fund-api/search': {
        target: 'https://fundsuggest.eastmoney.com',
        changeOrigin: true,
        rewrite: (p: string) => p.replace(/^\/fund-api\/search/, '')
      },
      // 大盘指数实时行情（新浪 hq.sinajs.cn，强制校验 Referer，代理层注入）
      '/fund-api/sina': {
        target: 'https://hq.sinajs.cn',
        changeOrigin: true,
        rewrite: (p: string) => p.replace(/^\/fund-api\/sina/, ''),
        configure: (proxy: any) => {
          proxy.on('proxyReq', (proxyReq: any) => {
            proxyReq.setHeader('Referer', 'https://finance.sina.com.cn')
          })
        }
      },
      // 基金持仓明细（天天基金 jjcc，强制校验 Referer，代理层注入）
      '/fund-api/jjcc': {
        target: 'https://fundf10.eastmoney.com',
        changeOrigin: true,
        rewrite: (p: string) => p.replace(/^\/fund-api\/jjcc/, ''),
        configure: (proxy: any) => {
          proxy.on('proxyReq', (proxyReq: any) => {
            proxyReq.setHeader('Referer', 'https://fundf10.eastmoney.com/')
            proxyReq.setHeader('User-Agent', 'Mozilla/5.0')
          })
        }
      }
    }
  }
})


