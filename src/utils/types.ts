/** 自选持仓项：持久化到本地文件/Storage */
export interface Holding {
  code: string        // 基金代码
  name: string        // 基金名称
  amount: number      // 当前持仓金额（元，即当前市值）
  cost: number        // 累计投入本金（元）；累计收益 = amount - cost
  group: string       // 自定义分组名
  addedAt: number     // 添加时间戳
}

/** 预设分组（用户也可在设置里自定义） */
export const PRESET_GROUPS: string[] = [
  '未分组', '医药', '科技/半导体', '消费/白酒', '指数', 'QDII/海外', '债券', '其他'
]

/** 基金行情快照：临时缓存，不持久化 */
export interface FundQuote {
  code: string
  name: string
  unitValue: number     // 单位净值
  estimateValue: number // 估算净值（新接口下 = 单位净值）
  totalValue: number    // 累计净值
  changeRate: number    // 涨跌幅（%）
  changeAmount: number  // 估算涨跌额
  navDate: string       // 净值日期
  updateTime: string    // 数据更新时间（净值日期）
}

/** 历史净值记录 */
export interface NavRecord {
  date: string        // 净值日期 FSRQ
  unitValue: number   // 单位净值 DWJZ
  totalValue: number  // 累计净值 LJJZ
  changeRate: number  // 日涨跌幅 JZZZL（%）
}

/** 基金持仓股票（来自季报前十大重仓） */
export interface HoldingStock {
  code: string        // 股票代码
  market?: string     // 东方财富市场号：116=港股，1/0=A股
  name: string        // 股票名称
  weight: number      // 占基金净值比例 %
  changeRate: number  // 实时涨跌幅 %（接口失败为 0）
  contribute: number  // 对基金涨跌的贡献 = weight/100 * changeRate
  value: number       // 当前价
}

/** 基金实时估算结果：仅内存，不持久化 */
export interface FundEstimate {
  fundCode: string
  fundName: string
  estimateRate: number   // 加权估算涨跌幅 %
  stocks: HoldingStock[]
  coveredWeight: number  // 前十大合计权重 %
  reportDate: string     // 持仓数据截止日（季报）
  quoteTime: string      // 行情时间
  hasLiveQuote: boolean  // 是否拿到实时行情（开盘时段）
  blocked?: boolean      // H5 桌面 Chrome/Edge 被数据源风控，需提示换浏览器
}

/** 大盘指数实时快照：仅内存缓存，不持久化 */
export interface MarketIndex {
  code: string        // 行情代码，如 1.000001
  name: string        // 指数名称
  value: number       // 当前点位
  change: number      // 涨跌点数
  changeRate: number  // 涨跌幅 %
}

/** 搜索结果项 */
export interface SearchResult {
  code: string
  name: string
  type: string
}

/** AI 分析结果：仅临时缓存 */
export interface AnalysisResult {
  id: string
  type: 'risk' | 'forecast' | 'advice' | 'close'
  title: string
  content: string
  createdAt: number
}

/** 单日盈亏汇总 */
export interface DayProfit {
  code: string
  name: string
  group: string       // 分组名
  amount: number      // 当前市值
  cost: number        // 累计投入
  changeRate: number  // 涨跌幅
  hasQuote: boolean   // 是否取到真实行情；false 时页面显示「—」，不显示 0
  profit: number      // 今日盈亏金额
  totalProfit: number    // 累计收益 = amount - cost
  totalRate: number      // 累计收益率 %
}

/** 分组汇总 */
export interface GroupSummary {
  name: string
  items: DayProfit[]
  amount: number
  cost: number
  dayProfit: number
  allHasQuote: boolean  // 组内是否全部取到行情；false 时日盈亏显示「—」
  totalProfit: number
  totalRate: number
}
