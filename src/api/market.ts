import type { MarketIndex } from '@/utils/types'
import { fetchIndicesPublic } from './public'

// H5（静态部署）走腾讯行情；小程序走新浪（servicewechat Referer 实测可用）
const useProxy = typeof window !== 'undefined'
const MARKET_API = 'https://hq.sinajs.cn/list'

// 关注的指数：新浪代码 + 我们自己的中文名（名称写死，不依赖接口返回的 GBK 中文，避免乱码）
// s_ 前缀为 A 股简洁行情：名称,点位,涨跌额,涨跌幅%,成交量,成交额
// int_ 前缀为国际指数：名称,点位,涨跌额,涨跌幅%
// rt_hk 为港股实时：字段较多，涨跌额在 [7]、涨跌幅在 [8]
const INDEX_LIST = [
  { code: 's_sh000001', name: '上证指数', kind: 'cn' },
  { code: 's_sz399001', name: '深证成指', kind: 'cn' },
  { code: 's_sz399006', name: '创业板指', kind: 'cn' },
  { code: 's_sh000688', name: '科创50', kind: 'cn' },
  { code: 'int_hangseng', name: '恒生指数', kind: 'int' },
  { code: 'rt_hkHSTECH', name: '恒生科技', kind: 'hk' },
  { code: 'int_nasdaq', name: '纳斯达克', kind: 'int' },
  { code: 'int_dji', name: '道琼斯', kind: 'int' },
  { code: 'int_sp500', name: '标普500', kind: 'int' }
] as const

// H5 静态部署用腾讯代码（与新浪不同）
const TENCENT_INDEX_LIST = [
  { code: 's_sh000001', name: '上证指数' },
  { code: 's_sz399001', name: '深证成指' },
  { code: 's_sz399006', name: '创业板指' },
  { code: 's_sh000688', name: '科创50' },
  { code: 'hkHSI', name: '恒生指数' },
  { code: 'hkHSTECH', name: '恒生科技' },
  { code: 'usIXIC', name: '纳斯达克' },
  { code: 'usDJI', name: '道琼斯' },
  { code: 'usINX', name: '标普500' }
] as const

type IndexKind = typeof INDEX_LIST[number]['kind']

/** 解析新浪返回的单条行情字符串 */
function parseLine(line: string, kind: IndexKind): MarketIndex | null {
  const m = line.match(/="([^"]*)"/)
  if (!m) return null
  const parts = m[1].split(',')
  if (parts.length < 4) return null

  let value = 0, change = 0, rate = 0
  if (kind === 'hk') {
    // rt_hk 实时港股：点位在 [3]，涨跌额 [7]，涨跌幅 [8]
    value = Number(parts[3])
    change = Number(parts[7])
    rate = Number(parts[8])
  } else {
    // s_ / int_：点位 [1]，涨跌额 [2]，涨跌幅 [3]
    value = Number(parts[1])
    change = Number(parts[2])
    rate = Number(parts[3])
  }
  if (!isFinite(value) || value <= 0) return null
  return { code: '', name: '', value, change, changeRate: rate || 0 }
}

/**
 * 拉取大盘指数行情（一次批量请求）。
 * 仅在页面加载时调用一次，不轮询、不持久化。
 * 名称用本地固定映射，规避新浪 GBK 编码导致的中文乱码。
 */
export async function fetchMarketIndices(): Promise<MarketIndex[]> {
  if (useProxy) {
    const list = await fetchIndicesPublic(TENCENT_INDEX_LIST.map(i => i.code))
    // 用本地固定名称覆盖，避免编码/接口名差异
    return list.map(item => {
      const meta = TENCENT_INDEX_LIST.find(i => i.code === item.code)
      return meta ? { ...item, name: meta.name } : item
    })
  }
  return new Promise(resolve => {
    // 逗号等字符必须直接拼进 URL：uni.request 的 data 对象在 H5 下会把逗号编码成 %2C，
    // 导致新浪接口收不到正确的代码列表
    const listParam = INDEX_LIST.map(i => i.code).join(',')
    uni.request({
      url: `${MARKET_API}?list=${listParam}`,
      method: 'GET',
      timeout: 8000,
      success: res => {
        try {
          const text = String(res.data || '')
          const lines = text.split(';').filter(l => l.includes('hq_str_'))
          const list: MarketIndex[] = []
          INDEX_LIST.forEach((meta, idx) => {
            // 按代码定位对应行（新浪返回顺序与请求一致，用序号兜底匹配）
            const line = lines.find(l => l.includes(`hq_str_${meta.code}=`)) || lines[idx]
            if (!line) return
            const parsed = parseLine(line, meta.kind)
            if (!parsed) return
            list.push({ ...parsed, code: meta.code, name: meta.name })
          })
          resolve(list)
        } catch (e) {
          resolve([])
        }
      },
      fail: () => resolve([])
    })
  })
}
