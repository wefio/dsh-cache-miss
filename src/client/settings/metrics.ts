/**
 * Metric definitions: the single registry every value display reads from.
 *
 * One entry per non-obvious metric: plain name, symbol, definition, unit,
 * formula, data source kind and applicability. The Metrics panel renders the
 * full table; other surfaces attach a condensed tooltip via `tooltipOf`.
 * Definitions are documentation — the formulas themselves live in `src/math`
 * and `src/economics-text`, and this registry only quotes them.
 */

export type MetricSource = 'actual' | 'theory' | 'simulation'

/** One metric's documentation. */
export interface MetricDef {
  readonly key: string
  readonly name: string
  readonly symbol: string
  readonly definition: string
  readonly unit: string
  readonly formula: string
  readonly source: MetricSource
  /** When the metric's math assumptions hold. */
  readonly applies: string
}

export const METRIC_DEFS: Readonly<Record<string, MetricDef>> = {
  cost: {
    key: 'cost',
    name: '累计费用',
    symbol: 'C',
    definition: '整个会话（或参数化模拟）按请求逐次计费后的总额。真实口径含对话请求与压缩摘要调用两类计费调用。',
    unit: 'USD',
    formula: 'C = Σᵢ (P_h·hitᵢ + P_m·missᵢ + P_o·outᵢ) / 10⁶；等价于 C = (P_h·A + (P_m − P_h)·U + P_o·O) / 10⁶',
    source: 'actual',
    applies: '真实数据按每个计费调用自己的模型单价计费，压缩摘要调用也在内；模拟只含对话请求，按当前选定单价。',
  },
  hitRateToken: {
    key: 'hitRateToken',
    name: '缓存命中率（token）',
    symbol: 'h = H/A',
    definition: '累计输入 token 中被缓存命中部分所占的比例；真实口径的累计输入含压缩摘要调用。',
    unit: '比例',
    formula: 'h = H / A = (A − U) / A',
    source: 'actual',
    applies: 'U 含缓存写入；与「命中花费占比」不同，本值不受单价影响。含摘要调用后该值描述实际账单总体的缓存命中，不是纯对话轨迹的命中率。',
  },
  hitShareInput: {
    key: 'hitShareInput',
    name: '命中花费占比（输入内）',
    symbol: '—',
    definition: '输入账单（命中 + 未命中）里命中部分所花的钱的比例。',
    unit: '比例',
    formula: 'P_h·H / (P_h·H + P_m·U)',
    source: 'actual',
    applies: '输入内口径，不含输出费用；与总账单口径（费用结构卡）数值不同，两者并不矛盾。',
  },
  hitShareTotal: {
    key: 'hitShareTotal',
    name: '缓存命中费用占比（总账单）',
    symbol: '—',
    definition: '完整账单（含输出）里缓存命中部分所花的钱的比例。',
    unit: '比例',
    formula: 'P_h·H / C',
    source: 'actual',
    applies: '总账单口径；由于输出费用独立计价，本值 ≤ 输入内口径。',
  },
  shapeK: {
    key: 'shapeK',
    name: '增长形状 k',
    symbol: 'k = (A − N)/((m−1)·N)',
    definition: '把累计命中面积 A 除以「匀速增长会得到的面积 (m−1)·N」，衡量增长的快慢形状。',
    unit: '无量纲',
    formula: 'k = (A − N)/((m−1)·N)；k=1/2 匀速，<1/2 前快后慢，>1/2 前慢后快',
    source: 'actual',
    applies: '严格界与临界外推只在单调增长轨迹上成立；存在回落（压缩/编辑）时本值仅作描述。',
  },
  shapeKBounds: {
    key: 'shapeKBounds',
    name: 'k 的严格范围',
    symbol: 'k ∈ [k_min, k_max]',
    definition: '同样轮数、同样末端长度下，逐请求分配方式能把 k 压到/抬到的严格界限。',
    unit: '无量纲',
    formula: 'k_min = H_min/((m−1)N)，H_min = m(m−1)/2；k_max = H_max/((m−1)N)，H_max = (m−1)(N − m/2)',
    source: 'theory',
    applies: '单调增长轨迹；可由极端构造（全前倾/全后倾）达到。',
  },
  hitShareTarget: {
    key: 'hitShareTarget',
    name: '命中花费占比目标',
    symbol: 'θ',
    definition: '你设定的输入花费中命中部分的目标比例；是衡量尺子，不是建议。',
    unit: '比例',
    formula: '用户参数，0.05–0.95，默认 0.5（两类费用持平）',
    source: 'theory',
    applies: '任何轨迹；只是对照基准。',
  },
  criticalHitRate: {
    key: 'criticalHitRate',
    name: '命中花费占比达标线',
    symbol: 'h_crit(θ)',
    definition: '累计命中率到达多少时，命中部分占总输入花费的比例达到 θ。',
    unit: '比例',
    formula: 'h_crit = ρ·r/(ρ·r + 1)，其中 ρ = θ/(1−θ)，r = P_m/P_h',
    source: 'theory',
    applies: '单调增长模型口径；真实回落轨迹不直接适用（真实口径用实际占比曲线的交叉点）。',
  },
  criticalTurn: {
    key: 'criticalTurn',
    name: '命中花费占比达标轮次',
    symbol: 'm_crit(θ)',
    definition: '第几轮起命中花费占比超过 θ。理论值由形状系数推出；实际值是占比曲线首次达标的位置。',
    unit: '轮',
    formula: '理论：m_crit = 1 + ρ·r/k；实际：占比曲线首次 ≥ θ 的请求序号（线性插值）',
    source: 'actual',
    applies: '理论式需要单调增长；实际式直接来自真实账单，不受该限制。',
  },
  singleTurnBoundary: {
    key: 'singleTurnBoundary',
    name: '命中费反超原价新增的长度',
    symbol: 'T_boundary = r·L/(r+1)',
    definition: 'prompt 超过此长度后，下一轮带着它付命中费会比把新增内容按原价重算更贵（单轮口径的临界点）。',
    unit: 'token',
    formula: 'T_boundary = r·L/(r+1)（新增量取满 L−T 时的交点）',
    source: 'theory',
    applies: '单轮口径，与累计口径的 m_crit 不可混用；是否据此调整策略由使用者决定。',
  },
  referenceInterval: {
    key: 'referenceInterval',
    name: '平均费用最低的压缩间隔',
    symbol: 'm_ref',
    definition: '模拟费用函数（等长增长、每轮新增 s、每周期压缩）平均每轮费用的极小值位置。',
    unit: '轮',
    formula: 'm_ref = √(2·[(P_m − P_h)(B − p) + Q·K] / (P_h·s))，Q = 2 + 2·P_o·o/(P_h·s)',
    source: 'simulation',
    applies: '等长增长 + 每周期完整重建的模拟假设；不是实际策略建议。',
  },
  referenceTrigger: {
    key: 'referenceTrigger',
    name: '间隔末端的上下文长度',
    symbol: 'T_ref = B + m_ref·s',
    definition: '按最低费用间隔压缩时，prompt 已增长到的长度。',
    unit: 'token',
    formula: 'T_ref = B + m_ref·s',
    source: 'simulation',
    applies: '同 m_ref 的模拟假设。',
  },
  capacityTurns: {
    key: 'capacityTurns',
    name: '不压缩能撑的轮数',
    symbol: '⌊(L − B)/s⌋',
    definition: '当前窗口下，从周期起点按每轮新增 s 增长，到窗口上限前能进行的请求轮数。',
    unit: '轮',
    formula: '⌊(L − B)/s⌋',
    source: 'theory',
    applies: '等长增长假设。',
  },
  rebuildCount: {
    key: 'rebuildCount',
    name: '缓存重建（阈值识别）',
    symbol: '—',
    definition: '未命中达到该对话请求输入一半及以上的次数——整段 prompt 大部分被重算的事件分类。',
    unit: '次',
    formula: 'missᵢ ≥ 0.5·inputᵢ（i > 0）',
    source: 'actual',
    applies: '50% 只是人为选定的阈值，用来标记值得注意的事件，不是数学上的精确周期边界；压缩摘要调用不参与判定。0 次不代表没有部分失效或更小比例的重建。',
  },
  meanContext: {
    key: 'meanContext',
    name: '平均上下文长度',
    symbol: 'A/m',
    definition: '每次对话请求 prompt 长度的算术平均（按面积平均，非中位数）；只算对话请求，不含压缩摘要调用。',
    unit: 'token',
    formula: 'A / m',
    source: 'actual',
    applies: '回落轨迹同样可算，仅作描述。',
  },
  meanCostPerRound: {
    key: 'meanCostPerRound',
    name: '平均每轮费用',
    symbol: 'C/m',
    definition: '含摘要调用的累计总费用摊到每个对话请求的平均值（平均每轮费用含一次性压缩开销的分摊）。',
    unit: 'USD',
    formula: 'C / m',
    source: 'actual',
    applies: '—',
  },
  cycles: {
    key: 'cycles',
    name: '缓存周期数',
    symbol: '—',
    definition: '按 50% 未命中阈值切分出的缓存周期个数（每个周期从一次阈值重建/会话起点开始）；这是事件分类用的启发式切分，不是精确数学周期边界。',
    unit: '个',
    formula: '重建次数 + 1（重建次数为 0 时为 1）',
    source: 'actual',
    applies: '与模型计费段是不同概念：周期按阈值重建事件切分，计费段按对话模型切换切分；两者都不含压缩摘要调用。',
  },
}

/** Condensed tooltip text for a metric shown outside the Metrics panel. */
export function tooltipOf(key: string): string | undefined {
  const def = METRIC_DEFS[key]
  if (def === undefined) return undefined
  return `${def.name}（${def.symbol}）\n${def.definition}\n公式：${def.formula}\n单位：${def.unit}\n口径：${def.applies}`
}
