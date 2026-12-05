import type { FundEstimate, HoldingStock } from '@/utils/types'
import { fetchStockQuotesPublic } from './public'

const useProxy = typeof window !== 'undefined'

// 天天基金 App 持仓接口：返回结构化 JSON，无需 Referer。
// 静态部署没有 vite 代理，H5 也直连；桌面 Chrome/Edge 会被风控返回 61136403，
// 此时 parseAppHoldings 会标记 blocked，页面提示换浏览器（不显示假数据）。
const HOLDINGS_API = 'https://fundmobapi.eastmoney.com/FundMNewApi/FundMNInverstPosition'
const MOBILE_PARAMS = { deviceid: 'Wap', plat: 'Wap', product: 'EFund', version: '2.0.0' }
// 新浪个股实时行情（批量，参数拼 URL）
const STOCK_API = useProxy
  ? '/fund-api/sina/list'
  : 'https://hq.sinajs.cn/list'

/** 季报重仓股原始数据：market 为东方财富市场号（1=沪 0=深 116=港股） */
interface RawHolding {
  market: string
  code: string
  name: string
  weight: number
}

interface HoldingsResult {
  stocks: RawHolding[]
  reportDate: string
  etfCode: string // ETF 联接基金的目标 ETF 代码
  blocked: boolean // H5 桌面 Chrome/Edge 被接口风控（61136403），用于明确提示用户
}

/**
 * 新浪行情前缀：
 * - 港股：东方财富市场号 116 / 5 位代码 → rt_hk
 * - A 股：市场号 1 沪市 sh，其余深市 sz
 */
function sinaSymbol(h: RawHolding): string {
  if (h.market === '116' || h.code.length === 5) return `rt_hk${h.code}`
  if (h.market === '1' || /^[69]/.test(h.code)) return `sh${h.code}`
  return `sz${h.code}`
}

/** 解析 App 持仓接口的 JSON 响应 */
function parseAppHoldings(body: any): HoldingsResult {
  const code = Number(body?.ErrCode) || 0
  const blocked = code === 61136403 || /网络繁忙/.test(String(body?.ErrMsg || ''))
  const stocks: RawHolding[] = ((body?.Datas?.fundStocks) || [])
    .map((d: any) => ({
      market: String(d.NEWTEXCH ?? ''),
      code: String(d.GPDM ?? ''),
      name: String(d.GPJC ?? ''),
      weight: Number(d.JZBL) || 0
    }))
    .filter((s: RawHolding) => s.code && s.weight > 0)
  return {
    stocks,
    reportDate: String(body?.Expansion || ''),
    etfCode: String(body?.Datas?.ETFCODE || ''),
    blocked
  }
}

/** 请求单只基金的季报前十大重仓股 */
function fetchHoldingsOnce(fundCode: string): Promise<HoldingsResult> {
  return new Promise(resolve => {
    uni.request({
      url: HOLDINGS_API,
      method: 'GET',
      data: { FCODE: fundCode, ...MOBILE_PARAMS },
      timeout: 8000,
      success: res => {
        try { resolve(parseAppHoldings(res.data)) }
        catch (e) { resolve({ stocks: [], reportDate: '', etfCode: '', blocked: false }) }
      },
      fail: () => resolve({ stocks: [], reportDate: '', etfCode: '', blocked: false })
    })
  })
}

/** 取基金持仓；ETF 联接基金直持股为空时，递归取目标 ETF 的持仓 */
async function fetchFundHoldings(fundCode: string, depth = 0): Promise<HoldingsResult> {
  const r = await fetchHoldingsOnce(fundCode)
  if (!r.stocks.length && r.etfCode && depth < 1) {
    return fetchFundHoldings(r.etfCode, depth + 1)
  }
  return r
}

/** 个股实时行情快照 */
interface QuoteInfo {
  name: string
  changeRate: number
  value: number
  time: string
}

/** H5 静态部署用腾讯行情；小程序用新浪（字段布局不同，分两条路径） */
async function fetchStockQuotes(stocks: RawHolding[]): Promise<Map<string, QuoteInfo>> {
  if (useProxy) return fetchStockQuotesPublic(stocks)
  return new Promise(resolve => {
    const map = new Map<string, QuoteInfo>()
    if (!stocks.length) { resolve(map); return }
    // 逗号必须拼进 URL（uni.request 的 data 会把逗号编码成 %2C）
    const list = stocks.map(sinaSymbol).join(',')
    uni.request({
      url: `${STOCK_API}?list=${list}`,
      method: 'GET',
      timeout: 8000,
      success: res => {
        try {
          const text = String(res.data || '')
          for (const s of stocks) {
            const symbol = sinaSymbol(s)
            const m = text.match(new RegExp(`hq_str_${symbol}="([^"]*)"`))
            if (!m) continue
            const p = m[1].split(',')
            let name: string, changeRate: number, value: number, time: string
            if (symbol.startsWith('rt_hk')) {
              // 港股字段：p1 中文名、p3 昨收、p6 现价、p8 涨跌幅(%已是百分数)、p17 日期、p18 时间
              const prevClose = Number(p[3])
              const price = Number(p[6])
              const rawRate = Number(p[8])
              name = (p[1] || '').replace(/\s/g, '')
              changeRate = !isNaN(rawRate) && p[8] !== ''
                ? rawRate
                : (prevClose > 0 && price > 0 ? ((price - prevClose) / prevClose) * 100 : 0)
              value = price > 0 ? price : prevClose
              time = `${p[17] || ''} ${p[18] || ''}`.trim()
            } else {
              // A 股字段：p0 名称、p2 昨收、p3 现价、p30 日期、p31 时间
              const prevClose = Number(p[2])
              const price = Number(p[3])
              name = (p[0] || '').replace(/\s/g, '')
              changeRate = prevClose > 0 && price > 0 ? ((price - prevClose) / prevClose) * 100 : 0
              value = price > 0 ? price : prevClose
              time = `${p[30] || ''} ${p[31] || ''}`.trim()
            }
            map.set(s.code, { name, changeRate, value, time })
          }
        } catch (e) {}
        resolve(map)
      },
      fail: () => resolve(map)
    })
  })
}

/**
 * 估算基金实时涨跌：前十大重仓股权重 × 个股实时涨跌 加权。
 * 兼容 A 股与港股（港股通 / QDII / 恒生科技类基金）持仓。
 * ETF 联接基金直持股为空时，自动递归取目标 ETF 的持仓。
 * 说明：季报仅披露前十大，未覆盖部分按 0 计，因此是估算值，最终以净值公布为准。
 */
export async function estimateFund(fundCode: string, fundName: string): Promise<FundEstimate> {
  const { stocks: raw, reportDate, blocked } = await fetchFundHoldings(fundCode)
  if (!raw.length) {
    return {
      fundCode, fundName, estimateRate: 0, stocks: [], coveredWeight: 0,
      reportDate, quoteTime: '', hasLiveQuote: false, blocked
    }
  }
  const quoteMap = await fetchStockQuotes(raw)
  const stocks: HoldingStock[] = raw.map(s => {
    const q = quoteMap.get(s.code)
    const changeRate = q ? q.changeRate : 0
    return {
      code: s.code,
      market: s.market,
      name: s.name || q?.name || s.code,
      weight: s.weight,
      changeRate,
      contribute: (s.weight / 100) * changeRate,
      value: q?.value || 0
    }
  })
  const coveredWeight = stocks.reduce((sum, s) => sum + s.weight, 0)
  const estimateRate = stocks.reduce((sum, s) => sum + s.contribute, 0)
  const hasLiveQuote = stocks.some(s => s.changeRate !== 0)
  const quoteTime = quoteMap.values().next().value?.time || ''
  return { fundCode, fundName, estimateRate, stocks, coveredWeight, reportDate, quoteTime, hasLiveQuote, blocked }
}
