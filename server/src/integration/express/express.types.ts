export interface ExpressTrackDto {
  time: string;
  context: string;
}

export interface ExpressQueryResult {
  nu: string;
  com: string;
  state: number | null;
  stateText: string;
  tracks: ExpressTrackDto[];
  provider: 'kuaidi100' | 'mock';
  degraded: boolean;
  reason?: string;
  latencyMs: number;
}

export interface ExpressProvider {
  readonly name: 'kuaidi100' | 'mock';
  query(input: {
    nu: string;
    com?: string;
    phone?: string;
  }): Promise<ExpressQueryResult>;
}

export const EXPRESS_PROVIDER = Symbol('EXPRESS_PROVIDER');

export const EXPRESS_STATE_LABELS: Record<number, string> = {
  0: '在途',
  1: '已揽收',
  2: '疑难件',
  3: '已签收',
  4: '已退签',
  5: '派送中',
  6: '退回',
  7: '转投',
  8: '清关',
  14: '拒签',
};
