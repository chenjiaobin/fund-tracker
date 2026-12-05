import type { FundQuote, SearchResult, NavRecord } from '@/utils/types'
import {
  fetchQuotePublic, fetchQuotesPublic, fetchHistoryPublic,
  fetchFundNamePublic, searchFundsPublic, testPublicConnectivity
} from './public'

/**
 * 基金数据统一入口，按平台自动分流：
 * - H5（本地开发 + 静态部署）：走 CORS 开放的腾讯/天天基金静态数据（public.ts），不依赖任何代理。
 * - 小程序 / App：走天天基金 App 接口直连（无需 Referer，微信 UA 实测正常）。
 *
 * 重要约定：只返回接口真实数据。失败返回空值（[] / '' / null），由页面显示明确提示。
 * **不使用任何模拟数据**，避免把假数字误认为真实行情。
 */

// H5 走公网直连数据层；非 H5 走 App 接口
const useProxy = typeof window !== 'undefined'
// 净值接口：原网页版 lsjz（api.fund.eastmoney.com）强制校验 Referer，
// 小程序里前端 Referer 会被微信覆盖成 servicewechat.com，导致返回 ErrCode -999。
// 改用天天基金 App 版 FundMNHisNetList：无需 Referer，字段与 lsjz 一致（FSRQ/DWJZ/JZZZL/LJJZ）。
const MOBILE_BASE = useProxy
  ? '/fund-api/mobapi/FundMNewApi'
  : 'https://fundmobapi.eastmoney.com/FundMNewApi'
const LSJZ_API = `${MOBILE_BASE}/FundMNHisNetList`
// App 接口公共参数
const MOBILE_PARAMS = { deviceid: 'Wap', plat: 'Wap', product: 'EFund', version: '2.0.0' }
const SEARCH_API = useProxy
  ? '/fund-api/search/FundSearch/api/FundSearchAPI.ashx'
  : 'https://fundsuggest.eastmoney.com/FundSearch/api/FundSearchAPI.ashx'

/** 用代码或名称搜索基金；接口失败返回空数组 */
export function searchFunds(keyword: string): Promise<SearchResult[]> {
  const kw = keyword.trim()
  if (!kw) return Promise.resolve([])
  if (useProxy) return searchFundsPublic(kw)

  return new Promise(resolve => {
    uni.request({
      url: SEARCH_API,
      method: 'GET',
      data: { m: 1, key: kw },
      timeout: 8000,
      success: res => {
        try {
          const body = res.data as any
          const datas = body?.Datas || body?.data?.Datas
          if (!Array.isArray(datas)) {
            resolve([])
            return
          }
          const list = datas.map((d: any) => ({
            code: String(d.CODE ?? d.code ?? d.fundcode ?? ''),
            name: String(d.NAME ?? d.name ?? d.shortname ?? ''),
            type: String(d.CATEGORYDESC ?? d.fundtype ?? d.type ?? '')
          })).filter((x: SearchResult) => x.code && x.name).slice(0, 20)
          resolve(list)
        } catch (e) {
          resolve([])
        }
      },
      fail: () => resolve([])
    })
  })
}

// 名称内存缓存：净值接口不返回名称，需按代码查搜索接口补全，查到后缓存避免重复请求
const nameCache = new Map<string, string>()

/** 按基金代码查询真实名称；接口失败返回空字符串 */
export function fetchFundName(code: string): Promise<string> {
  if (nameCache.has(code)) return Promise.resolve(nameCache.get(code)!)
  const save = (name: string) => { if (name) nameCache.set(code, name); return name }
  if (useProxy) return fetchFundNamePublic(code).then(save)

  return new Promise(resolve => {
    uni.request({
      url: SEARCH_API,
      method: 'GET',
      data: { m: 1, key: code },
      timeout: 8000,
      success: res => {
        try {
          const datas = (res.data as any)?.Datas || (res.data as any)?.data?.Datas || []
          const hit = Array.isArray(datas)
            ? datas.find((d: any) => String(d.CODE ?? d.code ?? '') === code) || datas[0]
            : null
          const name = hit ? String(hit.NAME ?? hit.SHORTNAME ?? hit.name ?? '') : ''
          if (name) nameCache.set(code, name)
          resolve(name)
        } catch (e) {
          resolve('')
        }
      },
      fail: () => resolve('')
    })
  })
}

/** 根据基金代码取单只行情（最新已公布净值/日涨跌）；接口失败返回 null */
export async function fetchQuote(code: string): Promise<FundQuote | null> {
  if (useProxy) return fetchQuotePublic(code)
  const realName = await fetchFundName(code)
  return new Promise(resolve => {
    uni.request({
      url: LSJZ_API,
      method: 'GET',
      data: { FCODE: code, pageIndex: 1, pageSize: 2, ...MOBILE_PARAMS },
      timeout: 8000,
      success: res => {
        try {
          const list = (res.data as any)?.Datas
          if (!Array.isArray(list) || !list.length) {
            resolve(null)
            return
          }
          const latest = list[0]
          const unit = Number(latest.DWJZ) || 0
          if (!(unit > 0)) {
            resolve(null)
            return
          }
          // 已公布净值无盘中估值，估算值即为单位净值
          resolve({
            code,
            name: realName || code,
            unitValue: unit,
            estimateValue: unit,
            totalValue: Number(latest.LJJZ) || unit,
            changeRate: Number(latest.JZZZL) || 0,
            changeAmount: 0,
            navDate: latest.FSRQ || '',
            updateTime: latest.FSRQ || ''
          })
        } catch (e) {
          resolve(null)
        }
      },
      fail: () => resolve(null)
    })
  })
}

/** 批量取行情；只返回成功获取的，失败的代码被过滤，由页面提示 */
export async function fetchQuotes(codes: string[]): Promise<FundQuote[]> {
  if (useProxy) return fetchQuotesPublic(codes)
  const results = await Promise.all(codes.map(code => fetchQuote(code)))
  return results.filter((q): q is FundQuote => q !== null)
}

/**
 * 取历史净值列表（分页）；接口失败返回空列表
 * @param code 基金代码
 * @param page 页码，从 1 开始
 * @param pageSize 每页条数
 */
export async function fetchHistory(code: string, page = 1, pageSize = 20): Promise<{ list: NavRecord[]; hasMore: boolean }> {
  if (useProxy) {
    const all = await fetchHistoryPublic(code)
    const start = (page - 1) * pageSize
    return { list: all.slice(start, start + pageSize), hasMore: start + pageSize < all.length }
  }
  return new Promise(resolve => {
    uni.request({
      url: LSJZ_API,
      method: 'GET',
      data: { FCODE: code, pageIndex: page, pageSize, ...MOBILE_PARAMS },
      timeout: 8000,
      success: res => {
        try {
          const body = res.data as any
          const raw = body?.Datas
          if (!Array.isArray(raw)) {
            resolve({ list: [], hasMore: false })
            return
          }
          const list: NavRecord[] = raw.map((d: any) => ({
            date: d.FSRQ || '',
            unitValue: Number(d.DWJZ) || 0,
            totalValue: Number(d.LJJZ) || 0,
            changeRate: Number(d.JZZZL) || 0
          })).filter(x => x.unitValue > 0)
          const total = Number(body?.TotalCount) || 0
          resolve({ list, hasMore: page * pageSize < total })
        } catch (e) {
          resolve({ list: [], hasMore: false })
        }
      },
      fail: () => resolve({ list: [], hasMore: false })
    })
  })
}

/** 暴露给设置页做连通性测试 */
export function testApiConnectivity(): Promise<boolean> {
  if (useProxy) return testPublicConnectivity()
  return new Promise(resolve => {
    uni.request({
      url: LSJZ_API,
      method: 'GET',
      data: { FCODE: '000001', pageIndex: 1, pageSize: 1, ...MOBILE_PARAMS },
      timeout: 6000,
      success: res => {
        try {
          const list = (res.data as any)?.Datas
          resolve(Array.isArray(list) && list.length > 0)
        } catch (e) {
          resolve(false)
        }
      },
      fail: () => resolve(false)
    })
  })
}
