import { Controller, Get, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '../auth/permission.decorator.js';
import { AuditService } from './audit.service.js';
import { PaginatedAuditLogDto } from './dto/audit-log-list.dto.js';
import { QueryAuditLogDto } from './dto/query-audit-log.dto.js';

@ApiTags('M1 权限 · 审计日志')
@Controller('audit-logs')
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get()
  @ApiOperation({
    summary: '审计日志列表（分页 + 多条件筛选）',
    description:
      '只读接口。按发生时间倒序返回审计日志，支持按业务类型、业务单据、动作、' +
      '操作人、操作人姓名关键字与日期范围筛选。',
  })
  @ApiOkResponse({ description: '分页结果', type: PaginatedAuditLogDto })
  @RequirePermission('sys:audit:view')
  findAll(@Query() query: QueryAuditLogDto): Promise<PaginatedAuditLogDto> {
    return this.auditService.findAll(query);
  }
}
