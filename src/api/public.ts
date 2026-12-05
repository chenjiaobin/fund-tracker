import type { FundQuote, NavRecord, MarketIndex, SearchResult } from '@/utils/types'

/**
 * 公网直连数据层（H5 静态部署专用，不依赖 vite 代理）
 *
 * 背景：把 H5 部署到任意静态托管后，本地 vite proxy 就不存在了。
 * 因此改用 CORS 开放的数据源，或借助 <script> 标签加载静态 JS（不受 CORS 限制）：
 * - 净值/名称：腾讯 qt.gtimg.cn（Access-Control-Allow-Origin: *，GBK 编码）
 * - 指数/个股：腾讯 qt.gtimg.cn（同上，无需 Referer）
 * - 历史净值：天天基金 pingzhongdata/{code}.js（<script> 加载，全局变量）
 * - 基金搜索：天天基金 fundcode_search.js（<script> 加载，3.5MB 全量表）
 *
 * 小程序端走 fund.ts / market.ts / estimate.ts 里的 App 接口，不使用本模块。
 */

const TENCENT = 'https://qt.gtimg.cn/q='
const PINGZHONG = 'https://fund.eastmoney.com/pingzhongdata/'
const FUNDCODE_JS = 'https://fund.eastmoney.com/js/fundcode_search.js'

/** 浏览器场景：<script> 注入加载静态 JS，读取全局变量后自动清理 */
function loadScript<T>(url: string, globalName: string, timeout = 10000): Promise<T | null> {
  return new Promise(resolve => {
    // @ts-ignore H5 专有
    const win = window as any
    if (win[globalName]) { resolve(win[globalName]); return }
    const old = document.getElementById('fund-script-' + globalName)
    if (old) old.remove()
    const script = document.createElement('script')
    script.id = 'fund-script-' + globalName
    script.src = url
    script.async = true
    let done = false
    const finish = (val: T | null) => {
      if (done) return
      done = true
      clearTimeout(timer)
      script.remove()
      resolve(val)
    }
    const timer = setTimeout(() => finish(null), timeout)
    script.onload = () => finish(win[globalName] || null)
    script.onerror = () => finish(null)
    document.head.appendChild(script)
  })
}

/** GBK 文本解码（腾讯行情返回 GBK） */
function decodeGBK(buf: ArrayBuffer): string {
  try {
    return new TextDecoder('gbk').decode(buf)
  } catch (e) {
    return ''
  }
}

/** 腾讯原始报价文本 -> Map<code, 字段数组> */
async function fetchTencentRaw(symbols: string[]): Promise<Map<string, string[]>> {
  const map = new Map<string, string[]>()
  if (!symbols.length) return map
  try {
    const res = await fetch(TENCENT + symbols.join(','))
    const text = decodeGBK(await res.arrayBuffer())
    for (const line of text.split(';')) {
      const m = line.match(/v_(\w+)="([^"]*)"/)
      if (!m) continue
      const fields = m[2].split('~')
      if (fields.length > 2) map.set(m[1], fields)
    }
  } catch (e) {}
  return map
}

/**
 * 批量拉基金净值（腾讯 jj 接口）。
 * 腾讯字段：0=代码 1=名称 5=单位净值 6=累计净值 7=日涨跌幅% 8=净值日期
 */
export async function fetchQuotesPublic(codes: string[]): Promise<FundQuote[]> {
  const symbols = codes.map(c => `jj${c}`)
  let raw = await fetchTencentRaw(symbols)
  // 部分基金腾讯无数据，逐个重试一次（避免批量里某只无效导致整体失败）
  if (raw.size < symbols.length) {
    const missing = symbols.filter(s => !raw.has(s))
    if (missing.length <= 5) {
      for (const s of missing) {
        const one = await fetchTencentRaw([s])
        one.forEach((v, k) => raw.set(k, v))
      }
    }
  }
  return codes.map(code => {
    const f = raw.get(`jj${code}`)
    if (!f || !Number(f[5])) return null
    const navDate = f[8] || ''
    return {
      code,
      name: f[1] || code,
      unitValue: Number(f[5]),
      estimateValue: Number(f[5]),
      totalValue: Number(f[6]) || Number(f[5]),
      changeRate: Number(f[7]) || 0,
      changeAmount: 0,
      navDate,
      updateTime: navDate
    } as FundQuote
  }).filter(Boolean) as FundQuote[]
}

/** 单只基金净值 */
export async function fetchQuotePublic(code: string): Promise<FundQuote | null> {
  const list = await fetchQuotesPublic([code])
  return list[0] || null
}

/**
 * 历史净值：读 pingzhongdata 静态 JS 的 Data_netWorthTrend。
 * 结构：{x: 毫秒时间戳, y: 单位净值, equityReturn: 日涨跌幅%, unitMoney: 分红}
 */
export async function fetchHistoryPublic(code: string): Promise<NavRecord[]> {
  const data = await loadScript<any[]>(PINGZHONG + code + '.js', 'Data_netWorthTrend')
  if (!Array.isArray(data)) return []
  return data.slice().reverse().map((it: any) => {
    const d = new Date(Number(it.x))
    const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    return {
      date,
      unitValue: Number(it.y) || 0,
      totalValue: Number(it.y) || 0,
      changeRate: Number(it.equityReturn) || 0
    }
  })
}

/** 基金名称：复用腾讯净值接口，一次请求即可 */
export async function fetchFundNamePublic(code: string): Promise<string> {
  const q = await fetchQuotePublic(code)
  return q && q.name !== code ? q.name : ''
}

/**
 * 搜索：加载天天基金全量代码表 fundcode_search.js（全局变量 r）。
 * 结构：[["代码","拼音缩写","名称","类型","全拼"], ...]
 */
let codeTableCache: any[] | null = null
export async function searchFundsPublic(keyword: string): Promise<SearchResult[]> {
  if (!codeTableCache) {
    codeTableCache = await loadScript<any[]>(FUNDCODE_JS, 'r', 20000)
  }
  if (!codeTableCache) return []
  const kw = keyword.trim().toLowerCase()
  if (!kw) return []
  return codeTableCache
    .filter(row => {
      const code = String(row[0] || '')
      const name = String(row[2] || '')
      const py = String(row[1] || '') + String(row[4] || '')
      return code.includes(kw) || name.toLowerCase().includes(kw) || py.toLowerCase().includes(kw)
    })
    .slice(0, 20)
    .map(row => ({
      code: String(row[0]),
      name: String(row[2]),
      type: String(row[3] || '')
    })) as SearchResult[]
}

/**
 * 大盘指数：腾讯行情。字段布局因市场而异：
 * - A 股 s_ 前缀：1=名称 3=点位 4=涨跌额 5=涨跌幅%
 * - 港股 hk / 美股 us：1=名称 3=现价 4=昨收 5=今开，涨跌幅需自算
 */
export async function fetchIndicesPublic(symbols: string[]): Promise<MarketIndex[]> {
  const raw = await fetchTencentRaw(symbols)
  return symbols.map(s => {
    const f = raw.get(s)
    if (!f || !Number(f[3])) return null
    const value = Number(f[3])
    const isSimple = s.startsWith('s_')
    const change = isSimple ? Number(f[4]) || 0 : value - Number(f[4])
    const changeRate = isSimple
      ? Number(f[5]) || 0
      : (Number(f[4]) > 0 ? (change / Number(f[4])) * 100 : 0)
    return {
      code: s,
      name: f[1] || s,
      value,
      change,
      changeRate
    } as MarketIndex
  }).filter(Boolean) as MarketIndex[]
}

/**
 * 个股行情（估算页用）：腾讯 sh/sz/hk 前缀。
 * A股字段：3=现价 4=昨收 31=涨跌 32=涨跌幅%
 * 港股字段：3=现价 4=昨收 5=今开，涨跌幅需自算
 */
export async function fetchStockQuotesPublic(
  stocks: { code: string; market?: string }[]
): Promise<Map<string, { name: string; changeRate: number; value: number; time: string }>> {
  const map = new Map<string, { name: string; changeRate: number; value: number; time: string }>()
  const symbols = stocks.map(s => {
    if (s.market === '116' || s.code.length === 5) return 'hk' + s.code
    return (/^[69]/.test(s.code) ? 'sh' : 'sz') + s.code
  })
  const raw = await fetchTencentRaw(symbols)
  stocks.forEach((s, i) => {
    const f = raw.get(symbols[i])
    if (!f) return
    const price = Number(f[3]) || 0
    const prevClose = Number(f[4]) || 0
    const isHK = symbols[i].startsWith('hk')
    // 港股字段布局不同，统一用现价/昨收自算涨跌幅
    const changeRate = prevClose > 0 && price > 0 ? ((price - prevClose) / prevClose) * 100 : 0
    if (!price) return
    map.set(s.code, {
      name: (f[1] || '').replace(/\s/g, ''),
      changeRate,
      value: price,
      time: isHK ? '港股行情' : '腾讯行情'
    })
  })
  return map
}

/** 连通性测试：腾讯净值接口是否可用 */
export async function testPublicConnectivity(): Promise<boolean> {
  const q = await fetchQuotePublic('000001')
  return !!q
}
