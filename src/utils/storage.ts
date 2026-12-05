import type { Holding, FundQuote, AnalysisResult } from './types'
import { PRESET_GROUPS } from './types'

/**
 * 持久化存储：自选基金 + 持仓金额
 * 用户要求以「文件形式」存起来。小程序/App 端 uni.setStorageSync 底层即写入本地文件；
 * H5 端落到 localStorage。二者都是本地持久化、无需数据库/服务器。
 */
const HOLDINGS_KEY = 'fund_tracker_holdings_v1'
const APIKEY_KEY = 'fund_tracker_deepseek_key_v1'
const GROUPS_KEY = 'fund_tracker_groups_v1'

/** 读取旧数据时补齐新增字段：cost 默认等于当时市值（不凭空造收益），group 默认未分组 */
function normalizeHolding(h: any): Holding {
  const amount = Number(h?.amount) || 0
  const costRaw = h?.cost
  const cost = costRaw === undefined || costRaw === null || isNaN(Number(costRaw))
    ? amount
    : Number(costRaw)
  return {
    code: String(h?.code || ''),
    name: String(h?.name || ''),
    amount,
    cost: cost < 0 ? 0 : cost,
    group: typeof h?.group === 'string' && h.group.trim() ? h.group : '未分组',
    addedAt: Number(h?.addedAt) || Date.now()
  }
}

export function loadHoldings(): Holding[] {
  try {
    const raw = uni.getStorageSync(HOLDINGS_KEY)
    if (!raw) return []
    const arr = typeof raw === 'string' ? JSON.parse(raw) : raw
    if (!Array.isArray(arr)) return []
    const list = arr.map(normalizeHolding).filter(h => h.code)
    // 若发生字段升级，回写规范化后的数据
    const changed = Array.isArray(arr) && arr.some((h: any) => h.cost === undefined || h.group === undefined)
    if (changed) saveHoldings(list)
    return list
  } catch (e) {
    return []
  }
}

export function saveHoldings(list: Holding[]) {
  try {
    uni.setStorageSync(HOLDINGS_KEY, JSON.stringify(list))
  } catch (e) {}
}

/** 自定义分组列表（预设分组始终包含在内） */
export function loadGroups(): string[] {
  try {
    const raw = uni.getStorageSync(GROUPS_KEY)
    const arr = typeof raw === 'string' ? JSON.parse(raw) : raw
    const custom = Array.isArray(arr) ? arr.filter((g: any) => typeof g === 'string' && g.trim()) : []
    return Array.from(new Set([...PRESET_GROUPS, ...custom]))
  } catch (e) {
    return [...PRESET_GROUPS]
  }
}

export function saveCustomGroups(groups: string[]) {
  try {
    const custom = groups.filter(g => g.trim() && !PRESET_GROUPS.includes(g))
    uni.setStorageSync(GROUPS_KEY, JSON.stringify(custom))
  } catch (e) {}
}

export function loadApiKey(): string {
  try {
    return uni.getStorageSync(APIKEY_KEY) || ''
  } catch (e) {
    return ''
  }
}

export function saveApiKey(key: string) {
  try {
    uni.setStorageSync(APIKEY_KEY, key.trim())
  } catch (e) {}
}

/** 导出配置：把本地持久化数据打包成 JSON，供多设备间手动迁移 */
export function exportConfig(): string {
  const payload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    holdings: loadHoldings(),
    customGroups: (() => {
      try {
        const raw = uni.getStorageSync(GROUPS_KEY)
        const arr = typeof raw === 'string' ? JSON.parse(raw) : raw
        return Array.isArray(arr) ? arr : []
      } catch (e) { return [] }
    })(),
    apiKey: loadApiKey(),
    theme: (() => { try { return uni.getStorageSync('fund_tracker_theme') || '' } catch (e) { return '' } })()
  }
  return JSON.stringify(payload, null, 2)
}

/** 导入配置：校验结构后覆盖本地数据。返回导入的持仓数量，失败抛错 */
export function importConfig(json: string): number {
  let data: any
  try { data = JSON.parse(json) } catch (e) { throw new Error('文件格式错误，不是有效的 JSON') }
  if (!data || data.version !== 1 || !Array.isArray(data.holdings)) {
    throw new Error('不是本应用导出的配置文件（版本不匹配）')
  }
  const holdings = data.holdings.filter((h: any) => h && /^\d{6}$/.test(String(h.code || '')))
  if (!holdings.length) throw new Error('配置里没有有效的基金持仓')
  saveHoldings(holdings.map((h: any) => normalizeHolding(h)))
  if (Array.isArray(data.customGroups)) saveCustomGroups(data.customGroups)
  if (typeof data.apiKey === 'string') saveApiKey(data.apiKey)
  if (data.theme === 'light' || data.theme === 'dark') {
    try { uni.setStorageSync('fund_tracker_theme', data.theme) } catch (e) {}
  }
  return holdings.length
}

/**
 * 临时缓存：行情快照 + AI 分析结果
 * 仅存内存，不落盘。App 从后台恢复 / 重启后自然失效。
 */
const memCache = {
  quotes: new Map<string, FundQuote>(),
  analyses: [] as AnalysisResult[]
}

export const runtime = {
  setQuote(quote: FundQuote) {
    memCache.quotes.set(quote.code, quote)
  },
  getQuote(code: string): FundQuote | undefined {
    return memCache.quotes.get(code)
  },
  getAllQuotes(): FundQuote[] {
    return Array.from(memCache.quotes.values())
  },
  clearQuotes() {
    memCache.quotes.clear()
  },
  addAnalysis(result: AnalysisResult) {
    // 同类型只保留最近一条，避免缓存膨胀
    const idx = memCache.analyses.findIndex(a => a.type === result.type)
    if (idx >= 0) memCache.analyses.splice(idx, 1)
    memCache.analyses.unshift(result)
  },
  getAnalyses(): AnalysisResult[] {
    return memCache.analyses
  },
  clearAnalyses() {
    memCache.analyses = []
  }
}
