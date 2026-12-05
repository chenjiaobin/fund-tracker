import type { Holding, FundQuote, AnalysisResult } from '@/utils/types'
import { loadApiKey } from '@/utils/storage'

const API_URL = 'https://api.deepseek.com/chat/completions'

export type AnalysisType = 'risk' | 'forecast' | 'advice' | 'close'

const TYPE_TITLE: Record<AnalysisType, string> = {
  risk: '持仓风险分析',
  forecast: '后续行情预测',
  advice: '加仓 / 减仓建议',
  close: '今日收盘分析'
}

/** 把持仓 + 行情快照拼成给模型的上下文 */
function buildContext(holdings: Holding[], quotes: FundQuote[]): string {
  const quoteMap = new Map(quotes.map(q => [q.code, q]))
  const total = holdings.reduce((s, h) => s + h.amount, 0)
  const totalCost = holdings.reduce((s, h) => s + h.cost, 0)
  const hasCost = totalCost > 0
  const lines = holdings.map(h => {
    const q = quoteMap.get(h.code)
    const rate = q ? q.changeRate.toFixed(2) : 'N/A'
    const pct = total > 0 ? ((h.amount / total) * 100).toFixed(1) : '0'
    const group = h.group ? `[${h.group}]` : ''
    let cum = ''
    if (hasCost && h.cost > 0) {
      const cumProfit = h.amount - h.cost
      const cumRate = ((cumProfit / h.cost) * 100).toFixed(2)
      cum = `，投入 ¥${h.cost.toFixed(2)}，累计收益 ¥${cumProfit.toFixed(2)}（${cumRate}%）`
    }
    return `- ${group}${h.name}（${h.code}）：市值 ¥${h.amount.toFixed(2)}，占比 ${pct}%，今日涨跌 ${rate}%${cum}`
  })
  // 分组维度汇总
  const groupLines: string[] = []
  if (hasCost) {
    const gMap = new Map<string, { amt: number; cost: number }>()
    holdings.forEach(h => {
      const g = h.group || '未分组'
      const cur = gMap.get(g) || { amt: 0, cost: 0 }
      cur.amt += h.amount; cur.cost += h.cost
      gMap.set(g, cur)
    })
    Array.from(gMap.entries()).forEach(([g, v]) => {
      groupLines.push(`  - ${g}：市值 ¥${v.amt.toFixed(2)}，占比 ${total > 0 ? ((v.amt / total) * 100).toFixed(1) : '0'}%`)
    })
  }
  return [
    `持仓总市值：¥${total.toFixed(2)}`,
    ...(hasCost ? [`累计投入：¥${totalCost.toFixed(2)}，整体累计收益 ¥${(total - totalCost).toFixed(2)}`] : []),
    `持仓基金数：${holdings.length} 只`,
    ...(groupLines.length ? ['分组分布：', ...groupLines] : []),
    ...lines
  ].join('\n')
}

const SYSTEM_PROMPT = `你是一位专业、务实的基金投资分析师。请用中文回答，风格通俗接地气、多用大白话和比喻，避免堆砌专业黑话。
重要：你不是持牌投资顾问，回答末尾必须加一句风险提示。所有判断只是分析参考，不构成具体买卖指令。
内容用小标题 + 要点组织，控制在 600 字以内，重点突出、可读性强。`

function buildUserPrompt(type: AnalysisType, context: string): string {
  const tasks: Record<AnalysisType, string> = {
    risk: '请分析我这份持仓的风险：集中度、行业/赛道暴露（可参考分组）、波动风险、当前涨跌带来的隐患，并指出最需要关注的一到两个风险点。',
    forecast: '请基于当前持仓和今日涨跌，预测接下来一段时间（数日到数周）可能的行情走向，分乐观/中性/悲观三种情形说明，并说明依据。',
    advice: '请分析我是否应该加仓、减仓还是持有不动。若数据里有累计投入和累计收益，请结合我是浮盈还是亏损、亏损幅度来给建议（浮盈和深套的策略不同）。给出明确倾向和理由，并说明什么条件下才值得加仓、什么情况下要减仓。',
    close: '现在是收盘后，请根据我今天的持仓和涨跌情况，做一份当日收盘复盘：今天整体表现、涨跌主因、持仓里谁在拖后腿谁在贡献、明天需要关注什么。'
  }
  return `${context}\n\n任务：${tasks[type]}`
}

/**
 * 调用 DeepSeek 生成分析。
 * - 有 API Key：真实前端直连。
 * - 无 Key：返回演示分析，保证功能可体验。
 */
export async function runAnalysis(
  type: AnalysisType,
  holdings: Holding[],
  quotes: FundQuote[]
): Promise<AnalysisResult> {
  const context = buildContext(holdings, quotes)
  const key = loadApiKey()
  let content: string

  if (key) {
    content = await callDeepSeek(key, buildUserPrompt(type, context))
  } else {
    content = demoAnalysis(type, holdings, quotes)
  }

  return {
    id: `${type}_${Date.now()}`,
    type,
    title: TYPE_TITLE[type],
    content,
    createdAt: Date.now()
  }
}

async function callDeepSeek(key: string, userPrompt: string): Promise<string> {
  const res = await uni.request({
    url: API_URL,
    method: 'POST',
    header: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${key}`
    },
    data: {
      model: 'deepseek-chat',
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: userPrompt }
      ],
      temperature: 0.7,
      max_tokens: 1200,
      stream: false
    },
    timeout: 60000
  })

  const body = res.data as any
  const answer = body?.choices?.[0]?.message?.content
  if (answer) return String(answer).trim()
  if (body?.error?.message) throw new Error(body.error.message)
  throw new Error('模型返回为空，请稍后重试')
}

/** 无 Key 时的演示文案 */
function demoAnalysis(type: AnalysisType, holdings: Holding[], quotes: FundQuote[]): string {
  const total = holdings.reduce((s, h) => s + h.amount, 0)
  const totalCost = holdings.reduce((s, h) => s + h.cost, 0)
  const sorted = [...quotes].sort((a, b) => b.changeRate - a.changeRate)
  const best = sorted[0]
  const worst = sorted[sorted.length - 1]
  const cumLine = totalCost > 0
    ? `累计投入 ¥${totalCost.toFixed(2)}，累计收益 ¥${(total - totalCost).toFixed(2)}（${(((total - totalCost) / totalCost) * 100).toFixed(2)}%）。`
    : '尚未填写累计投入，无法计算累计收益。'
  const head = `【演示模式 · 未配置 API Key】\n当前持仓 ${holdings.length} 只，市值 ¥${total.toFixed(2)}。${cumLine}\n在设置页填入 DeepSeek Key 后即可生成真实分析。\n\n`

  const bodies: Record<AnalysisType, string> = {
    risk: `风险要点：\n1. 集中度：占比最高的基金若超过 40%，一旦它回调，整体会明显波动。\n2. 赛道相关：若多只基金同属科技/医药等同一赛道，等于把鸡蛋放一个篮子，风险叠加。\n3. 单一市场：全部为 A 股基金时，缺少海外资产对冲。`,
    forecast: `三种情形：\n乐观：若量能放大、赛道回暖，估值修复可带动持仓走强。\n中性：大概率维持震荡，涨跌互相抵消，以时间换空间。\n悲观：若外部扰动加大，高估值品种可能继续承压。\n判断依据主要看成交量和资金流向。`,
    advice: `倾向：先持有观察，不急着加仓。\n加仓条件：回调到位、出现企稳信号，且手里有闲钱、能拿得住。\n减仓条件：单只占比过高、或基本面明显恶化。\n纪律比预测更重要，别一把梭哈。`,
    close: `今日复盘：\n领涨：${best ? `${best.name}（${best.changeRate >= 0 ? '+' : ''}${best.changeRate.toFixed(2)}%）` : '暂无数据'}。\n拖后腿：${worst ? `${worst.name}（${worst.changeRate.toFixed(2)}%）` : '暂无数据'}。\n明天关注：成交量变化与领涨板块能否延续。\n\n说明：以上涨跌基于最新已公布净值，请以基金公司公告为准。`
  }
  return head + bodies[type] + '\n\n风险提示：以上为演示内容，不构成投资建议。市场有风险，决策需谨慎。'
}

export function analysisTitle(type: AnalysisType): string {
  return TYPE_TITLE[type]
}
