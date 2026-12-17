/** 数量展示：最多保留 3 位小数，去掉末尾多余的零和小数点；空值/非数字原样返回 */
export function formatQty(v: string | number): string {
  if (v === null || v === undefined || v === '') return String(v ?? '')
  const text = String(v).trim()
  if (!text) return String(v)
  const num = Number(text)
  if (!Number.isFinite(num)) return String(v)
  const result = num.toFixed(3).replace(/\.?0+$/, '')
  return result === '-0' ? '0' : result
}
