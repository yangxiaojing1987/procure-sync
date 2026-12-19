import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { BusinessException } from '../common/exceptions/business.exception.js';
import { MaterialService } from '../material/material.service.js';
import type {
  DemandDraftDegradedReason,
  DemandDraftItemDto,
  DemandDraftResponseDto,
} from './dto/demand-draft.dto.js';
import {
  isAllowedUnit,
  parseRuleText,
  UNIT_WHITELIST,
  type RuleParseResult,
} from './rule-parser.js';

interface MaterialCandidate {
  id: string;
  name: string;
  spec: string | null;
  unit: string;
}

interface ModelDraft {
  title?: string;
  needDateHint?: string;
  remark?: string;
  items: DemandDraftItemDto[];
}

class AIModelError extends Error {
  constructor(readonly reason: 'invalid_output') {
    super(reason);
  }
}

const isTimeout = (e: unknown) =>
  e instanceof DOMException && e.name === 'TimeoutError';

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);

  constructor(private readonly materialService: MaterialService) {}

  async suggestDemandDraft(rawText: string): Promise<DemandDraftResponseDto> {
    const startedAt = Date.now();
    const text = rawText.trim();
    if (!text || text.length > 500) {
      throw new BusinessException(
        'DATA2004',
        'text 不能为空且不能超过 500 字',
        HttpStatus.BAD_REQUEST,
      );
    }

    const ruleDraft = parseRuleText(text);
    const { candidates, firstByKeyword } =
      await this.collectCandidates(ruleDraft);

    const aiEnabled = process.env.AI_ENABLED !== 'false';
    const apiKey = (process.env.AI_API_KEY ?? '').trim();
    if (!aiEnabled || !apiKey) {
      const reason: DemandDraftDegradedReason = aiEnabled
        ? 'no_key'
        : 'disabled';
      const response = this.buildRuleResponse(ruleDraft, firstByKeyword, reason);
      this.logResult(text, startedAt, true, reason);
      return response;
    }

    try {
      const draft = await this.callModel(text, candidates, apiKey);
      await this.fillAllNullMaterialIds(draft.items);
      const response: DemandDraftResponseDto = {
        degraded: false,
        items: draft.items,
      };
      if (draft.title) response.title = draft.title;
      const needDateHint = draft.needDateHint ?? ruleDraft.needDateHint;
      if (needDateHint) response.needDateHint = needDateHint;
      if (draft.remark) response.remark = draft.remark;
      this.logResult(text, startedAt, false);
      return response;
    } catch (error) {
      const reason: DemandDraftDegradedReason =
        error instanceof AIModelError
          ? error.reason
          : isTimeout(error)
            ? 'timeout'
            : 'error';
      const response = this.buildRuleResponse(ruleDraft, firstByKeyword, reason);
      this.logResult(text, startedAt, true, reason);
      return response;
    }
  }

  private async collectCandidates(ruleDraft: RuleParseResult): Promise<{
    candidates: MaterialCandidate[];
    firstByKeyword: Map<string, MaterialCandidate>;
  }> {
    const candidates: MaterialCandidate[] = [];
    const firstByKeyword = new Map<string, MaterialCandidate>();
    const seenIds = new Set<string>();

    for (const ruleItem of ruleDraft.items) {
      const keyword = ruleItem.materialName;
      const mapped = await this.findCandidatesByKeyword(keyword);
      if (mapped.length > 0) firstByKeyword.set(keyword, mapped[0]);

      for (const candidate of mapped) {
        if (candidates.length >= 12) break;
        if (seenIds.has(candidate.id)) continue;
        seenIds.add(candidate.id);
        candidates.push(candidate);
      }
    }

    return { candidates, firstByKeyword };
  }

  private async findCandidatesByKeyword(
    keyword: string,
  ): Promise<MaterialCandidate[]> {
    for (const attempt of this.buildKeywordAttempts(keyword)) {
      const result = await this.materialService.findAll({
        keyword: attempt,
        page: 1,
        pageSize: 5,
      });
      if (result.items.length > 0) {
        return result.items.map((item) => ({
          id: item.id,
          name: item.name,
          spec: item.spec,
          unit: item.unit,
        }));
      }
    }
    return [];
  }

  private buildKeywordAttempts(keyword: string): string[] {
    const attempts: string[] = [];
    const push = (value: string) => {
      const trimmed = value.trim();
      if (trimmed.length >= 2 && !attempts.includes(trimmed)) {
        attempts.push(trimmed);
      }
    };
    push(keyword);
    const tokens = keyword.split(/\s+/).filter(Boolean);
    if (tokens.length > 1) push(tokens[tokens.length - 1]);
    const compact = keyword.replace(/\s+/g, '');
    for (let i = 1; i <= 3; i += 1) {
      if (compact.length - i >= 2) push(compact.slice(i));
    }
    return attempts.slice(0, 4);
  }

  private buildRuleResponse(
    ruleDraft: RuleParseResult,
    firstByKeyword: Map<string, MaterialCandidate>,
    reason: DemandDraftDegradedReason,
  ): DemandDraftResponseDto {
    const firstMaterialName =
      ruleDraft.items.length > 0
        ? (firstByKeyword.get(ruleDraft.items[0].materialName)?.name ??
          ruleDraft.items[0].materialName)
        : '';
    const title = (
      ruleDraft.items.length === 0
        ? ''
        : ruleDraft.items.length === 1
          ? `${firstMaterialName}采购`
          : `${firstMaterialName}等${ruleDraft.items.length}项采购`
    ).slice(0, 20);
    const response: DemandDraftResponseDto = {
      degraded: true,
      reason,
      title,
      items: ruleDraft.items.map((item) => {
        const candidate = firstByKeyword.get(item.materialName);
        return {
          materialId: candidate?.id ?? null,
          materialName: candidate?.name ?? item.materialName,
          spec: candidate?.spec ?? null,
          quantity: item.quantity,
          unit: item.unit,
        };
      }),
    };
    if (ruleDraft.needDateHint) response.needDateHint = ruleDraft.needDateHint;
    return response;
  }

  private async callModel(
    text: string,
    candidates: MaterialCandidate[],
    apiKey: string,
  ): Promise<ModelDraft> {
    const baseUrl = (process.env.AI_BASE_URL ?? '')
      .trim()
      .replace(/\/+$/, '');
    const model = (process.env.AI_MODEL ?? '').trim();

    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0,
        response_format: { type: 'json_object' },
        max_tokens: 800,
        messages: [
          { role: 'system', content: this.buildSystemPrompt(candidates) },
          { role: 'user', content: text },
        ],
      }),
      signal: AbortSignal.timeout(8000),
    });

    if (response.status !== 200) {
      throw new AIModelError('invalid_output');
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch (error) {
      if (isTimeout(error)) throw error;
      throw new AIModelError('invalid_output');
    }

    return this.parseChatCompletion(payload, candidates);
  }

  private parseChatCompletion(
    payload: unknown,
    candidates: MaterialCandidate[],
  ): ModelDraft {
    if (typeof payload !== 'object' || payload === null) {
      throw new AIModelError('invalid_output');
    }
    const choices = (payload as { choices?: unknown }).choices;
    if (!Array.isArray(choices) || choices.length === 0) {
      throw new AIModelError('invalid_output');
    }
    const choice = choices[0];
    if (typeof choice !== 'object' || choice === null) {
      throw new AIModelError('invalid_output');
    }
    const record = choice as Record<string, unknown>;
    if (record.finish_reason === 'length') {
      throw new AIModelError('invalid_output');
    }
    const message = record.message;
    if (typeof message !== 'object' || message === null) {
      throw new AIModelError('invalid_output');
    }
    const content = (message as Record<string, unknown>).content;
    if (typeof content !== 'string' || !content.trim()) {
      throw new AIModelError('invalid_output');
    }

    let draftPayload: unknown;
    try {
      draftPayload = JSON.parse(content);
    } catch {
      throw new AIModelError('invalid_output');
    }
    return this.validateModelPayload(draftPayload, candidates);
  }

  private buildSystemPrompt(candidates: MaterialCandidate[]): string {
    const candidateLines =
      candidates.length > 0
        ? candidates
            .map(
              (candidate) =>
                `- id=${candidate.id} | 名称=${candidate.name} | 规格=${candidate.spec ?? '无'} | 单位=${candidate.unit}`,
            )
            .join('\n')
        : '（无候选）';

    return [
      '你是采购需求单的填单助手，只做信息抽取，不做建议。',
      '只输出一个 JSON 对象，不要输出解释文字或 markdown 代码块。',
      'JSON 结构固定为：',
      '{"title": string|null, "needDateHint": string|null, "remark": string|null, "items": [{"materialId": string|null, "materialName": string, "spec": string|null, "quantity": number|null, "unit": string|null}]}',
      `items 为 1-20 行；数量不明确就给 null，不要猜；unit 只能是以下量词之一，否则给 null：${UNIT_WHITELIST.join('、')}。`,
      'title 必须给出：用 12-20 个字概括这次要采购什么，不要照抄原文，不要给 null。',
      'materialId 只能从下面的候选物料清单中选择；取不到或不确定时必须给 null，禁止编造物料 id。',
      '候选物料清单（id、名称、规格、单位）：',
      candidateLines,
    ].join('\n');
  }

  private validateModelPayload(
    payload: unknown,
    candidates: MaterialCandidate[],
  ): ModelDraft {
    if (typeof payload !== 'object' || payload === null) {
      throw new AIModelError('invalid_output');
    }
    const record = payload as Record<string, unknown>;
    if (
      !Array.isArray(record.items) ||
      record.items.length < 1 ||
      record.items.length > 20
    ) {
      throw new AIModelError('invalid_output');
    }

    const candidateIds = new Set(candidates.map((candidate) => candidate.id));
    const items: DemandDraftItemDto[] = [];

    for (const rawItem of record.items) {
      if (typeof rawItem !== 'object' || rawItem === null) continue;
      const item = rawItem as Record<string, unknown>;
      const materialName =
        typeof item.materialName === 'string'
          ? item.materialName.trim().slice(0, 128)
          : '';
      if (!materialName) continue;

      const materialId =
        typeof item.materialId === 'string' &&
        candidateIds.has(item.materialId)
          ? item.materialId
          : null;
      const rawQuantity = item.quantity;
      const q =
        typeof rawQuantity === 'string' ? Number(rawQuantity) : rawQuantity;
      const quantity =
        typeof q === 'number' &&
        Number.isFinite(q) &&
        q > 0 &&
        q <= 999999
          ? q
          : null;
      const unit = isAllowedUnit(item.unit) ? item.unit : null;
      const spec =
        typeof item.spec === 'string' && item.spec.trim()
          ? item.spec.trim()
          : null;

      items.push({ materialId, materialName, spec, quantity, unit });
    }

    if (items.length === 0) {
      throw new AIModelError('invalid_output');
    }

    const result: ModelDraft = { items };
    if (typeof record.title === 'string' && record.title.trim()) {
      result.title = record.title.trim().slice(0, 128);
    }
    if (typeof record.needDateHint === 'string' && record.needDateHint.trim()) {
      result.needDateHint = record.needDateHint.trim();
    }
    if (typeof record.remark === 'string' && record.remark.trim()) {
      result.remark = record.remark.trim().slice(0, 500);
    }
    return result;
  }

  private async fillAllNullMaterialIds(
    items: DemandDraftItemDto[],
  ): Promise<void> {
    if (items.length === 0) return;
    if (items.some((item) => item.materialId !== null)) return;
    for (const item of items.slice(0, 5)) {
      if (!item.materialName) continue;
      const candidates = await this.findCandidatesByKeyword(item.materialName);
      const first = candidates[0];
      if (!first) continue;
      item.materialId = first.id;
      item.materialName = first.name;
      if (!item.spec) item.spec = first.spec;
      if (!item.unit) item.unit = first.unit;
    }
  }

  private logResult(
    text: string,
    startedAt: number,
    degraded: boolean,
    reason?: DemandDraftDegradedReason,
  ): void {
    const elapsedMs = Date.now() - startedAt;
    const textPrefix = text.slice(0, 20);
    this.logger.log(
      `AI demand-draft degraded=${degraded} reason=${reason ?? 'none'} elapsedMs=${elapsedMs} text=${textPrefix}`,
    );
  }
}
