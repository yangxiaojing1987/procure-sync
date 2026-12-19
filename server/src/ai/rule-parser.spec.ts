import {
  parseNeedDateHint,
  parseRuleText,
  splitSegments,
} from './rule-parser.js';

describe('rule-parser 规则解析', () => {
  it('单物料带数量', () => {
    const result = parseRuleText('下周三前要 200 个 5 层纸箱');
    expect(result.needDateHint).toBe('下周三前');
    expect(result.items).toEqual([
      { materialName: '5 层纸箱', quantity: 200, unit: '个' },
    ]);
  });

  it('多物料', () => {
    const result = parseRuleText('200 个纸箱和 50 卷胶带');
    expect(result.items).toEqual([
      { materialName: '纸箱', quantity: 200, unit: '个' },
      { materialName: '胶带', quantity: 50, unit: '卷' },
    ]);
  });

  it('只有日期没数量', () => {
    const result = parseRuleText('月底前采购服务器');
    expect(result.needDateHint).toBe('月底前');
    expect(result.items).toEqual([
      { materialName: '服务器', quantity: null, unit: null },
    ]);
  });

  it('只有数量没单位', () => {
    const result = parseRuleText('采购 200 纸箱');
    expect(result.items).toEqual([
      { materialName: '200 纸箱', quantity: null, unit: null },
    ]);
  });

  it('纯文字无数量', () => {
    const result = parseRuleText('办公用品');
    expect(result.items).toEqual([
      { materialName: '办公用品', quantity: null, unit: null },
    ]);
  });

  it('空字符串', () => {
    expect(parseRuleText('   ')).toEqual({ items: [] });
  });

  it('超长文本', () => {
    const result = parseRuleText('办'.repeat(200));
    expect(result.items).toHaveLength(1);
    expect(result.items[0].materialName).toHaveLength(128);
  });

  it('中英混写', () => {
    const result = parseRuleText('2台 Dell R750 服务器 and 5 套 交换机');
    expect(result.items).toEqual([
      { materialName: 'Dell R750 服务器', quantity: 2, unit: '台' },
      { materialName: '交换机', quantity: 5, unit: '套' },
    ]);
  });

  it('日期关键词解析', () => {
    expect(parseNeedDateHint('明天要 1 台')).toBe('明天');
    expect(parseNeedDateHint('12月31日前交付')).toBe('12月31日前');
  });

  it('按标点和连接词切段', () => {
    expect(splitSegments('纸箱，胶带和封箱机')).toEqual([
      '纸箱',
      '胶带',
      '封箱机',
    ]);
  });
});
