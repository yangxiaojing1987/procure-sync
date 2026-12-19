export const QUANTITY_UNIT_REGEX =
  /(\d+(?:\.\d+)?)\s*(台|个|件|套|卷|箱|包|米|公斤|千克|升|桶|张|双|支|只|组|把)/g;

export const UNIT_WHITELIST = [
  '台',
  '个',
  '件',
  '套',
  '卷',
  '箱',
  '包',
  '米',
  '公斤',
  '千克',
  '升',
  '桶',
  '张',
  '双',
  '支',
  '只',
  '组',
  '把',
] as const;

export function isAllowedUnit(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    (UNIT_WHITELIST as readonly string[]).includes(value)
  );
}

const DATE_HINT_REGEX =
  /(今天|明天|后天|本周[一二三四五六日]|下周[一二三四五六日]|月底|下月\d{1,2}[号日]|\d{1,2}月\d{1,2}[日号])(?:前|之前|以前)?/;

const SEGMENT_SPLIT_REGEX = /[，,。；;！!？?、\n]+|以及|和|及|\band\b/i;

export function parseNeedDateHint(text: string): string | undefined {
  return DATE_HINT_REGEX.exec(text)?.[0];
}

export function splitSegments(text: string): string[] {
  return text
    .split(SEGMENT_SPLIT_REGEX)
    .map((segment) => segment.trim())
    .filter((segment) => segment.length > 0);
}

function cleanMaterialName(segment: string): string {
  const quantityUnitRegex = new RegExp(QUANTITY_UNIT_REGEX.source, 'g');
  const dateRegex = new RegExp(DATE_HINT_REGEX.source, 'g');
  return segment
    .replace(dateRegex, ' ')
    .replace(quantityUnitRegex, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(?:请|帮我|帮忙|需要|采购|买|要|订|订购|申请)+/u, '')
    .replace(/[，,。；;！!？?、]+$/u, '')
    .trim()
    .slice(0, 128);
}

export interface RuleParsedItem {
  materialName: string;
  quantity: number | null;
  unit: string | null;
}

export interface RuleParseResult {
  needDateHint?: string;
  items: RuleParsedItem[];
}

export function parseRuleText(text: string): RuleParseResult {
  const needDateHint = parseNeedDateHint(text);
  const items: RuleParsedItem[] = [];

  for (const segment of splitSegments(text)) {
    const materialName = cleanMaterialName(segment);
    if (!materialName) continue;

    const quantityUnitRegex = new RegExp(QUANTITY_UNIT_REGEX.source, 'g');
    const match = quantityUnitRegex.exec(segment);
    items.push({
      materialName,
      quantity: match ? Number(match[1]) : null,
      unit: match && isAllowedUnit(match[2]) ? match[2] : null,
    });
  }

  return needDateHint ? { needDateHint, items } : { items };
}
