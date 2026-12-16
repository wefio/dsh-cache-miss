/**
 * The one-shot line a reader sends to load `session_economics` into a session.
 * It is also the line `/economics` submits, so the calculator page's copy
 * button and the slash command ask for exactly the same thing.
 */
export const ACTIVATION_PROMPT = '用 session_economics 工具读取本会话的真实缓存经济数据，把返回的统计复述一遍即可，不用额外分析。'
