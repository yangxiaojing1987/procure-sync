import { CreateDemandDto } from './create-demand.dto.js';

/**
 * 修改需求单（草稿）入参：与新建同结构，明细采用全删重建。
 * 不包含 deptName：部门是单据归属，来自需求提出人的账号，不允许在修改时变更。
 */
export class UpdateDemandDto extends CreateDemandDto {}
