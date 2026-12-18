-- ============================================================
-- procure-sync 采购协同管理系统 · 初始化脚本
-- PostgreSQL 17 / UTF-8
-- 用法：psql -U postgres -d procure_sync -f sql/init.sql
-- 说明：本脚本可重复执行（先 drop 再建），仅用于本地与演示环境
-- ============================================================

-- WHY: trgm 用于物料名称模糊查重（"戴尔服务器" vs "戴尔 服务器"）
create extension if not exists pg_trgm;

begin;

-- ------------------------------------------------------------
-- 0. 清理（按依赖倒序）
-- ------------------------------------------------------------
drop table if exists ai_call_log        cascade;
drop table if exists audit_log          cascade;
drop table if exists doc_sequence       cascade;
drop table if exists system_param       cascade;
drop table if exists approval_record    cascade;
drop table if exists approval_task      cascade;
drop table if exists approval_flow      cascade;
drop table if exists inspection         cascade;
drop table if exists delivery_item      cascade;
drop table if exists delivery           cascade;
drop table if exists purchase_order_item cascade;
drop table if exists purchase_order     cascade;
drop table if exists quote_item         cascade;
drop table if exists quote              cascade;
drop table if exists rfq_item           cascade;
drop table if exists rfq_supplier       cascade;
drop table if exists rfq                cascade;
drop table if exists purchase_demand_item cascade;
drop table if exists purchase_demand    cascade;
drop table if exists material_alias     cascade;
drop table if exists material           cascade;
drop table if exists supplier           cascade;
drop table if exists sys_role_permission cascade;
drop table if exists sys_user_role      cascade;
drop table if exists sys_permission     cascade;
drop table if exists sys_role           cascade;
drop table if exists sys_user           cascade;

-- ------------------------------------------------------------
-- 1. 用户与权限
-- WHY: 用户与角色多对多，一个人可同时是"采购员"和"部门管理员"
-- ------------------------------------------------------------
create table sys_user (
    id              bigint generated always as identity primary key,
    username        varchar(64)  not null,
    display_name    varchar(64)  not null,
    dept_name       varchar(64),
    supplier_id     bigint,              -- 绑定的供应商主键，只有供应商账号有值；外键在 supplier 建表后补
    password_hash   varchar(128) not null,
    -- WHY: 停用或改密时自增，令牌校验时比对，实现"立即失效"
    token_version   integer      not null default 0,
    status          smallint     not null default 1,   -- 1 启用 0 停用
    created_at      timestamptz  not null default now(),
    updated_at      timestamptz  not null default now(),
    deleted_at      timestamptz
);
-- WHY: 唯一索引带 deleted_at 条件，删掉的账号可以再用同名重建
create unique index uq_sys_user_username on sys_user (username) where deleted_at is null;

create table sys_role (
    id          bigint generated always as identity primary key,
    code        varchar(32) not null unique,
    name        varchar(64) not null,
    -- WHY: 数据范围放在角色上，用户登录时算一次，查询时直接拼条件
    scope_type  varchar(16) not null default 'SELF',  -- ALL / DEPT / SELF
    remark      varchar(255),
    created_at  timestamptz not null default now(),
    constraint ck_sys_role_scope check (scope_type in ('ALL','DEPT','SELF'))
);

create table sys_permission (
    id      bigint generated always as identity primary key,
    code    varchar(64) not null unique,   -- 资源:动作，如 rfq:award
    name    varchar(64) not null,
    module  varchar(16) not null,          -- M1..M9
    remark  varchar(255)
);

create table sys_user_role (
    user_id bigint not null references sys_user(id) on delete cascade,
    role_id bigint not null references sys_role(id) on delete cascade,
    primary key (user_id, role_id)
);

create table sys_role_permission (
    role_id       bigint not null references sys_role(id) on delete cascade,
    permission_id bigint not null references sys_permission(id) on delete cascade,
    primary key (role_id, permission_id)
);

-- ------------------------------------------------------------
-- 2. 主数据
-- ------------------------------------------------------------
create table material (
    id            bigint generated always as identity primary key,
    code          varchar(32)  not null,
    name          varchar(128) not null,
    spec          varchar(128),
    category_code varchar(32)  not null,          -- 如 IT、PACK、WARE
    unit          varchar(16)  not null default '台',
    tax_rate      numeric(5,2) not null default 13.00,
    status        smallint     not null default 1,
    created_at    timestamptz  not null default now(),
    updated_at    timestamptz  not null default now(),
    deleted_at    timestamptz
);
-- WHY: 编码唯一是全系统的地基；重码会让人在"选哪条"上出错，AI 也会跟着错
create unique index uq_material_code on material (code) where deleted_at is null;
-- WHY: 名称用 trgm 索引，建档时能做相似查重，AI 匹配也靠它兜底
create index idx_material_name_trgm on material using gin (name gin_trgm_ops);
create index idx_material_category on material (category_code) where deleted_at is null;

create table material_alias (
    id          bigint generated always as identity primary key,
    material_id bigint not null references material(id) on delete cascade,
    alias       varchar(128) not null,
    created_at  timestamptz not null default now()
);
-- WHY: 一个别名只能挂一个物料，否则 AI 匹配又要在两个答案里猜
create unique index uq_material_alias on material_alias (alias);

create table supplier (
    id                      bigint generated always as identity primary key,
    code                    varchar(32)  not null,
    name                    varchar(128) not null,
    tax_no                  varchar(32),
    contact_name            varchar(32),
    contact_phone           varchar(32),
    bank_account            varchar(64),
    qualification_expire    date,                 -- 资质到期日，过期拦截下单
    status                  smallint not null default 1,  -- 1 合格 2 观察 0 停用
    created_at              timestamptz not null default now(),
    updated_at              timestamptz not null default now(),
    deleted_at              timestamptz
);
create unique index uq_supplier_code on supplier (code) where deleted_at is null;
create unique index uq_supplier_tax_no on supplier (tax_no) where deleted_at is null and tax_no is not null;

-- 供应商账号绑定：sys_user 先于 supplier 建表，外键在这里补上
alter table sys_user
    add constraint fk_sys_user_supplier
    foreign key (supplier_id) references supplier(id);

-- ------------------------------------------------------------
-- 3. 单号序列
-- WHY: 用独立表和行锁发号，避免 "select max(no)+1" 在并发下撞号
-- ------------------------------------------------------------
create table doc_sequence (
    biz_type    varchar(32) primary key,   -- DEMAND / RFQ / PO / DELIVERY
    prefix      varchar(8)  not null,      -- CG / XJ / DD / SH
    current_no  bigint      not null default 0,
    updated_at  timestamptz not null default now()
);

-- ------------------------------------------------------------
-- 4. 需求单
-- ------------------------------------------------------------
create table purchase_demand (
    id            bigint generated always as identity primary key,
    demand_no     varchar(32)  not null unique,
    title         varchar(128) not null,
    dept_name     varchar(64)  not null,
    requester_id  bigint       not null references sys_user(id),
    status        varchar(16)  not null default 'DRAFT',
    total_amount  numeric(18,2) not null default 0,   -- 服务端计算，不信前端
    need_date     date,
    remark        varchar(500),
    version       integer      not null default 0,    -- 乐观锁
    created_at    timestamptz  not null default now(),
    updated_at    timestamptz  not null default now(),
    deleted_at    timestamptz,
    constraint ck_demand_status check (status in ('DRAFT','PENDING','APPROVED','IN_RFQ','CLOSED','REJECTED'))
);
-- WHY: 列表页固定按"状态 + 创建时间倒序"查，这个组合索引直接命中
create index idx_demand_status_time on purchase_demand (status, created_at desc) where deleted_at is null;
create index idx_demand_requester on purchase_demand (requester_id);

create table purchase_demand_item (
    id            bigint generated always as identity primary key,
    demand_id     bigint not null references purchase_demand(id) on delete cascade,
    material_id   bigint references material(id),
    -- WHY: 冗余存名称与规格，物料改名后历史单据不跟着变
    material_name varchar(128) not null,
    spec          varchar(128),
    quantity      numeric(18,3) not null,
    unit          varchar(16)  not null,
    est_price     numeric(18,4) not null default 0,
    amount        numeric(18,2) generated always as (round(quantity * est_price, 2)) stored,
    constraint ck_demand_item_qty check (quantity > 0)
);
create index idx_demand_item_demand on purchase_demand_item (demand_id);

-- ------------------------------------------------------------
-- 5. 询价与报价
-- ------------------------------------------------------------
create table rfq (
    id          bigint generated always as identity primary key,
    rfq_no      varchar(32) not null unique,
    demand_id   bigint      not null references purchase_demand(id),
    status      varchar(16) not null default 'DRAFT',
    deadline    timestamptz not null,                  -- 服务端时间为准
    created_by  bigint      not null references sys_user(id),
    awarded_at  timestamptz,
    version     integer     not null default 0,
    created_at  timestamptz not null default now(),
    updated_at  timestamptz not null default now(),
    constraint ck_rfq_status check (status in ('DRAFT','QUOTING','CLOSED','AWARDED','VOID'))
);
create index idx_rfq_status_deadline on rfq (status, deadline);

create table rfq_supplier (
    id          bigint generated always as identity primary key,
    rfq_id      bigint not null references rfq(id) on delete cascade,
    supplier_id bigint not null references supplier(id),
    constraint uq_rfq_supplier unique (rfq_id, supplier_id)   -- 同一供应商不重复邀请
);

create table rfq_item (
    id             bigint generated always as identity primary key,
    rfq_id         bigint not null references rfq(id) on delete cascade,
    demand_item_id bigint not null references purchase_demand_item(id),
    material_id    bigint references material(id),
    quantity       numeric(18,3) not null
);
create index idx_rfq_item_rfq on rfq_item (rfq_id);

create table quote (
    id           bigint generated always as identity primary key,
    rfq_id       bigint not null references rfq(id) on delete cascade,
    supplier_id  bigint not null references supplier(id),
    status       varchar(16) not null default 'SUBMITTED',
    submitted_at timestamptz not null default now(),
    remark       varchar(500),
    constraint uq_quote unique (rfq_id, supplier_id),
    constraint ck_quote_status check (status in ('SUBMITTED','WITHDRAWN','AWARDED','LOST'))
);

create table quote_item (
    id              bigint generated always as identity primary key,
    quote_id        bigint not null references quote(id) on delete cascade,
    rfq_item_id     bigint not null references rfq_item(id) on delete cascade,
    unit_price      numeric(18,4) not null,
    tax_rate        numeric(5,2)  not null default 13.00,
    is_tax_included boolean       not null default true,
    -- WHY: 不含税价用生成列，入库即算好，应用层不可能算错，也不存在"忘了折算"
    unit_price_excl numeric(18,4) generated always as (
        case when is_tax_included then round(unit_price / (1 + tax_rate / 100), 4)
             else unit_price end
    ) stored,
    delivery_days   integer,
    constraint uq_quote_item unique (quote_id, rfq_item_id),
    constraint ck_quote_price check (unit_price > 0)
);
create index idx_quote_item_quote on quote_item (quote_id);

-- ------------------------------------------------------------
-- 6. 订单与收货
-- ------------------------------------------------------------
create table purchase_order (
    id            bigint generated always as identity primary key,
    order_no      varchar(32) not null unique,
    rfq_id        bigint references rfq(id),
    supplier_id   bigint not null references supplier(id),
    supplier_name varchar(128) not null,             -- 快照
    status        varchar(16) not null default 'DRAFT',
    total_amount  numeric(18,2) not null default 0,
    tax_amount    numeric(18,2) not null default 0,
    -- WHY: 订单要能回答「谁下的单」和「答应供应商哪天到货」，
    --      前者用于追责与超权限校验，后者是催货与到货看板的基准
    created_by    bigint references sys_user(id),
    expected_date date,
    version       integer not null default 0,
    created_at    timestamptz not null default now(),
    updated_at    timestamptz not null default now(),
    -- WHY: 分批到货是常态，必须有部分收货与关闭状态，否则只能靠线下催
    constraint ck_order_status check (status in ('DRAFT','PENDING','TO_PLACE','PLACED','PARTIAL','DONE','CLOSED','VOID'))
);
create index idx_order_status_time on purchase_order (status, created_at desc);
create index idx_order_supplier on purchase_order (supplier_id);
-- WHY: 一张询价单定标后只对应一张订单（分批到货在订单内累计 received_qty，不拆单），
--      用部分唯一索引把「重复生成」挡在数据库层，不只靠代码校验
create unique index uq_order_rfq on purchase_order (rfq_id) where rfq_id is not null;

create table purchase_order_item (
    id            bigint generated always as identity primary key,
    order_id      bigint not null references purchase_order(id) on delete cascade,
    material_id   bigint references material(id),
    material_name varchar(128) not null,
    spec          varchar(128),
    unit          varchar(16) not null,
    quantity      numeric(18,3) not null,
    received_qty  numeric(18,3) not null default 0,
    unit_price    numeric(18,4) not null,
    tax_rate      numeric(5,2) not null default 13.00,
    amount        numeric(18,2) generated always as (round(quantity * unit_price, 2)) stored,
    constraint ck_order_item_qty check (quantity > 0),
    constraint ck_order_item_received check (received_qty >= 0)
);
create index idx_order_item_order on purchase_order_item (order_id);

create table delivery (
    id           bigint generated always as identity primary key,
    delivery_no  varchar(32) not null unique,
    order_id     bigint not null references purchase_order(id),
    receiver_id  bigint references sys_user(id),
    status       varchar(16) not null default 'RECEIVED',
    received_at  timestamptz not null default now(),
    remark       varchar(500),
    constraint ck_delivery_status check (status in ('RECEIVED','INSPECTING','RETURNED'))
);
create index idx_delivery_order on delivery (order_id);

create table delivery_item (
    id             bigint generated always as identity primary key,
    delivery_id    bigint not null references delivery(id) on delete cascade,
    order_item_id  bigint not null references purchase_order_item(id),
    quantity       numeric(18,3) not null,
    batch_no       varchar(64),
    constraint ck_delivery_item_qty check (quantity > 0)
);
-- WHY: 同一订单同一批次号不允许重复登记，防手抖录两遍
create unique index uq_delivery_batch on delivery_item (order_item_id, batch_no) where batch_no is not null;

create table inspection (
    id                bigint generated always as identity primary key,
    delivery_item_id  bigint not null references delivery_item(id) on delete cascade,
    result            varchar(16) not null,        -- PASS / FAIL / CONCESSION
    unqualified_qty   numeric(18,3) not null default 0,
    inspector_id      bigint references sys_user(id),
    remark            varchar(500),
    created_at        timestamptz not null default now(),
    constraint ck_inspection_result check (result in ('PASS','FAIL','CONCESSION'))
);

-- ------------------------------------------------------------
-- 7. 审批
-- ------------------------------------------------------------
create table approval_flow (
    id          bigint generated always as identity primary key,
    biz_type    varchar(16) not null,              -- DEMAND / ORDER
    biz_id      bigint      not null,
    level       smallint    not null,              -- 1 主管 / 2 总经理（固定两级）
    status      varchar(16) not null default 'PENDING',
    created_at  timestamptz not null default now(),
    constraint uq_approval_flow unique (biz_type, biz_id, level)
);

create table approval_task (
    id            bigint generated always as identity primary key,
    flow_id       bigint not null references approval_flow(id) on delete cascade,
    biz_type      varchar(16) not null,
    biz_id        bigint      not null,
    approver_id   bigint references sys_user(id),
    status        varchar(16) not null default 'PENDING',
    -- WHY: 并发处理同一任务时靠 version 条件更新，影响行数为 0 就报"已被处理"
    version       integer not null default 0,
    due_at        timestamptz,
    handled_at    timestamptz,
    ai_summary    text,
    constraint ck_task_status check (status in ('PENDING','APPROVED','REJECTED','TRANSFERRED','TIMEOUT'))
);
create index idx_task_approver on approval_task (approver_id, status);
create index idx_task_biz on approval_task (biz_type, biz_id);

create table approval_record (
    id          bigint generated always as identity primary key,
    task_id     bigint not null references approval_task(id) on delete cascade,
    action      varchar(16) not null,
    opinion     varchar(500),
    operator_id bigint references sys_user(id),
    created_at  timestamptz not null default now()
);

-- ------------------------------------------------------------
-- 8. 审计日志
-- WHY: 只增不改；每条带前一条哈希，改了中间任何一条，后面的链就断
-- ------------------------------------------------------------
create table audit_log (
    id          bigint generated always as identity primary key,
    biz_type    varchar(32) not null,
    biz_id      bigint,
    action      varchar(32) not null,
    operator_id bigint,
    operator_name varchar(64),
    before_data jsonb,
    after_data  jsonb,
    prev_hash   varchar(64),
    hash        varchar(64),
    created_at  timestamptz not null default now()
);
create index idx_audit_biz on audit_log (biz_type, biz_id);
create index idx_audit_time on audit_log (created_at desc);

-- ------------------------------------------------------------
-- 9. AI 调用日志 / 系统参数
-- ------------------------------------------------------------
create table ai_call_log (
    id           bigint generated always as identity primary key,
    scene        varchar(32) not null,        -- FILL / MATCH / SUMMARY / QA
    user_id      bigint,
    input_digest varchar(500),                -- 只存摘要，全文另存
    output       jsonb,
    latency_ms   integer,
    prompt_tokens  integer,
    output_tokens  integer,
    adopted      boolean,                     -- 用户是否采纳，用于评估准确率
    created_at   timestamptz not null default now()
);
create index idx_ai_log_scene_time on ai_call_log (scene, created_at desc);

create table system_param (
    param_key   varchar(64) primary key,
    param_value varchar(255) not null,
    remark      varchar(255),
    updated_at  timestamptz not null default now()
);

-- ------------------------------------------------------------
-- 10. updated_at 自动维护
-- WHY: 交给数据库，避免应用层每处手写、漏写
-- ------------------------------------------------------------
create or replace function fn_set_updated_at() returns trigger as $$
begin
    new.updated_at = now();
    return new;
end;
$$ language plpgsql;

create trigger trg_user_updated  before update on sys_user          for each row execute function fn_set_updated_at();
create trigger trg_material_updated before update on material       for each row execute function fn_set_updated_at();
create trigger trg_supplier_updated before update on supplier       for each row execute function fn_set_updated_at();
create trigger trg_demand_updated before update on purchase_demand  for each row execute function fn_set_updated_at();
create trigger trg_rfq_updated    before update on rfq              for each row execute function fn_set_updated_at();
create trigger trg_order_updated  before update on purchase_order   for each row execute function fn_set_updated_at();

commit;

-- ============================================================
-- 种子数据
-- ============================================================
begin;

-- 角色（scope_type 决定能看多少数据）
insert into sys_role (code, name, scope_type, remark) values
 ('ADMIN',   '系统管理员', 'ALL',  '全部数据'),
 ('BUYER',   '采购员',     'DEPT', '本部门单据'),
 ('MANAGER', '采购主管',   'DEPT', '本部门审批'),
 ('GM',      '总经理',     'ALL',  '金额 5 万以上审批'),
 ('WH',      '仓管',       'DEPT', '收货与库存'),
 ('QC',      '质检员',     'DEPT', '质检登记'),
 ('SUPPLIER','供应商',     'SELF', '只能看自己的报价');

-- 权限点（与 docs 里的权限点表一一对应）
insert into sys_permission (code, name, module) values
 ('auth:login','登录','M1'), ('auth:password','修改密码','M1'),
 ('sys:user:manage','用户管理','M1'), ('sys:role:manage','角色配置','M1'), ('sys:data:scope','数据范围','M1'),
 ('sys:audit:view','审计日志查看','M1'),
 ('md:material:view','物料查看','M2'), ('md:material:create','物料新建','M2'),
 ('md:material:alias','别名维护','M2'), ('md:material:merge','物料合并','M2'),
 ('md:supplier:view','供应商查看','M2'),
 ('md:supplier:create','供应商建档','M2'), ('md:supplier:status','供应商准入','M2'), ('md:price:view','价格库查看','M2'),
 ('pd:demand:create','需求单创建','M3'), ('pd:demand:submit','需求单提交','M3'),
 ('pd:demand:withdraw','需求单撤回','M3'), ('pd:demand:toRfq','需求单转询价','M3'),
 ('rfq:create','创建询价','M4'), ('rfq:quote:view','报价查询','M4'), ('rfq:quote:write','报价录入','M4'),
 ('rfq:compare','比价查看','M4'),
 ('rfq:award','定标','M4'), ('rfq:void','废标','M4'),
 ('po:create','生成订单','M5'), ('po:update','订单变更','M5'), ('po:close','订单关闭','M5'), ('po:export','订单导出','M5'),
 ('wm:receipt:create','收货登记','M6'), ('wm:receipt:tolerance','超容差确认','M6'),
 ('qc:inspect','质检登记','M6'), ('wm:return','退货处理','M6'),
 ('rpt:amount','金额报表','M8'), ('rpt:supplier','供应商绩效','M8'), ('rpt:export','报表导出','M8'),
 ('ap:task:view','审批待办','M9'), ('ap:task:handle','审批处理','M9'), ('ap:history:view','审批历史','M9');

-- 角色授权
insert into sys_role_permission (role_id, permission_id)
select r.id, p.id from sys_role r, sys_permission p where r.code = 'ADMIN';

insert into sys_role_permission (role_id, permission_id)
select r.id, p.id from sys_role r join sys_permission p on p.code in
 ('auth:login','auth:password','md:material:view','md:supplier:view','md:supplier:create','md:price:view',
  'pd:demand:create','pd:demand:submit','pd:demand:withdraw','pd:demand:toRfq',
  'rfq:create','rfq:quote:view','rfq:quote:write','rfq:compare','po:create','po:update','po:export',
  'ap:history:view','rpt:amount')
where r.code = 'BUYER';

insert into sys_role_permission (role_id, permission_id)
select r.id, p.id from sys_role r join sys_permission p on p.code in
 ('auth:login','auth:password','rfq:award','rfq:void','po:close','po:update',
  'md:supplier:view','md:supplier:status','wm:receipt:tolerance','ap:task:view','ap:task:handle','ap:history:view',
  'rfq:quote:view','rfq:compare',
  'rpt:amount','rpt:supplier','rpt:export','md:price:view')
where r.code = 'MANAGER';

insert into sys_role_permission (role_id, permission_id)
select r.id, p.id from sys_role r join sys_permission p on p.code in
 ('auth:login','auth:password','ap:task:view','ap:task:handle','ap:history:view','rpt:amount',
  'md:supplier:view','sys:audit:view','rfq:quote:view','rfq:compare')
where r.code = 'GM';

insert into sys_role_permission (role_id, permission_id)
select r.id, p.id from sys_role r join sys_permission p on p.code in
 ('auth:login','auth:password','wm:receipt:create','wm:return','ap:history:view','md:supplier:view')
where r.code = 'WH';

insert into sys_role_permission (role_id, permission_id)
select r.id, p.id from sys_role r join sys_permission p on p.code in
 ('auth:login','auth:password','qc:inspect','ap:history:view','md:supplier:view')
where r.code = 'QC';

insert into sys_role_permission (role_id, permission_id)
select r.id, p.id from sys_role r join sys_permission p on p.code in
 ('auth:login','auth:password','rfq:quote:view','rfq:quote:write')
where r.code = 'SUPPLIER';

-- 用户（口令统一 123456）
-- WHY: 七个账号存真实 bcrypt 哈希（cost 10，每个账号独立盐），执行完即可直接登录
insert into sys_user (username, display_name, dept_name, password_hash, status) values
 ('admin',     '系统管理员', '信息部', '$2b$10$quwZCS3bRW8acCzgFQ9Ia.7T/aFq0WD14h3XbIlFHk/Qccym.cPNi', 1),
 ('buyer01',   '王采购',     '采购部', '$2b$10$HGFX.OcLbLap2omHpTIabu00f/mTHrYXC2kIl.fgB9VOBPdP.e50a', 1),
 ('manager01', '李主管',     '采购部', '$2b$10$OrzVZ/1tzyM10zL/FGgRBecVqG8HxlNMmBp7xHUxTaU/aQb7xZH2W', 1),
 ('gm01',      '张总',       '总经理室','$2b$10$re/m5i22BGHYw9Ax94PvhueEp9Z.2IL9VZ9s6uVq5lRzXDKK5zBMe', 1),
 ('wh01',      '赵仓管',     '仓储部', '$2b$10$ECOUknCUP1p6kkKebbTCW.gJVYHGB7kbACxt6uD.YKXNbKecVCOGG', 1),
 ('qc01',      '钱质检',     '质检部', '$2b$10$BPLO4KT1flV11uVX6Midguo2joeMe0utDfosj7UIGxcL5mzSOZ8Vi', 1);

insert into sys_user_role (user_id, role_id)
select u.id, r.id from sys_user u join sys_role r on
     (u.username = 'admin'     and r.code = 'ADMIN')
  or (u.username = 'buyer01'   and r.code = 'BUYER')
  or (u.username = 'manager01' and r.code = 'MANAGER')
  or (u.username = 'gm01'      and r.code = 'GM')
  or (u.username = 'wh01'      and r.code = 'WH')
  or (u.username = 'qc01'      and r.code = 'QC');

-- 单号序列
insert into doc_sequence (biz_type, prefix, current_no) values
 ('DEMAND','XQ',1000), ('RFQ','XJ',2000), ('PO','DD',3000), ('DELIVERY','SH',4000),
 ('supplier','SUP-',8);

-- 物料（20 条，含两组易混项，用于演示 AI 匹配与查重）
insert into material (code, name, spec, category_code, unit, tax_rate) values
 ('MA-1001','机架式服务器','Dell R750 2U 双路','IT','台',13),
 ('MA-1002','机架式服务器','Dell R740 2U 双路','IT','台',13),
 ('MA-1003','笔记本电脑','ThinkPad T14 i7/16G','IT','台',13),
 ('MA-1004','显示器','27寸 2K IPS','IT','台',13),
 ('MA-1005','激光打印机','HP M405dn 黑白','IT','台',13),
 ('MA-1006','扫码枪','霍尼韦尔 1470G 有线','IT','把',13),
 ('MA-1007','网络交换机','华三 S5130 24口千兆','IT','台',13),
 ('MA-1008','打包纸箱','5层 60×40×40','PACK','个',13),
 ('MA-1009','打包纸箱','5层 40×30×30','PACK','个',13),
 ('MA-1010','气泡膜','宽1.2m 双层','PACK','卷',13),
 ('MA-1011','封箱胶带','透明 48mm×100m','PACK','卷',13),
 ('MA-1012','快递袋','28×38 破坏性','PACK','个',13),
 ('MA-1013','热敏标签纸','100×100 三防','PACK','卷',13),
 ('MA-1014','仓储货架','重型 4层 2000×600×2000','WARE','组',13),
 ('MA-1015','塑料托盘','1200×1000 九脚','WARE','个',13),
 ('MA-1016','仓储笼','1200×1000 折叠','WARE','个',13),
 ('MA-1017','电动叉车','1.5吨 站驾式','WARE','台',13),
 ('MA-1018','电子台秤','150kg 精度50g','WARE','台',13),
 ('MA-1019','摄影补光灯','LED 200W 双色温','MEDIA','套',13),
 ('MA-1020','摄影背景布','3×6m 纯色','MEDIA','张',13);

-- 别名（AI 匹配的关键：把"用户嘴里的叫法"挂到标准物料上）
insert into material_alias (material_id, alias)
select m.id, a.alias from material m join (values
 ('MA-1001','戴尔服务器'), ('MA-1001','R750'), ('MA-1001','DELL R750'), ('MA-1001','服务器'),
 ('MA-1002','R740'), ('MA-1002','DELL R740'),
 ('MA-1003','联想笔记本'), ('MA-1003','T14'),
 ('MA-1008','纸箱'), ('MA-1008','大纸箱'),
 ('MA-1009','小纸箱'),
 ('MA-1013','标签纸'), ('MA-1013','热敏纸'),
 ('MA-1017','叉车')
) as a(code, alias) on m.code = a.code;

-- 供应商
insert into supplier (code, name, tax_no, contact_name, contact_phone, bank_account, qualification_expire, status) values
 ('SUP-001','天津恒信办公设备有限公司','91120101MA05X0011A','刘经理','13800000001','6222 **** **** 1001','2027-06-30',1),
 ('SUP-002','北京云启科技有限公司','91110108MA01Y0022B','陈经理','13800000002','6222 **** **** 1002','2027-03-31',1),
 ('SUP-003','深圳华创电子有限公司','91440300MA5F0033C','周经理','13800000003','6222 **** **** 1003','2026-12-31',1),
 ('SUP-004','天津顺发包装材料厂','91120102MA06X0044D','孙经理','13800000004','6222 **** **** 1004','2028-01-31',1),
 ('SUP-005','河北鑫源货架制造有限公司','91130100MA07Y0055E','吴经理','13800000005','6222 **** **** 1005','2027-09-30',1),
 ('SUP-006','上海锐迈工业设备有限公司','91310115MA1K0066F','郑经理','13800000006','6222 **** **** 1006','2027-05-31',1),
 ('SUP-007','天津通联网络科技有限公司','91120116MA05Z0077G','冯经理','13800000007','6222 **** **** 1007','2027-11-30',1),
 ('SUP-008','广州锐拍影像器材有限公司','91440101MA5C0088H','许经理','13800000008','6222 **** **** 1008','2026-11-30',2);

-- 供应商账号（必须在供应商种子之后插入，supplier_id 用子查询取 SUP-002）
insert into sys_user (username, display_name, dept_name, password_hash, status, supplier_id) values
 ('supplier01', '云启报价员', null, '$2b$10$HGFX.OcLbLap2omHpTIabu00f/mTHrYXC2kIl.fgB9VOBPdP.e50a', 1,
  (select id from supplier where code = 'SUP-002'));

insert into sys_user_role (user_id, role_id)
select u.id, r.id from sys_user u join sys_role r on r.code = 'SUPPLIER'
where u.username = 'supplier01';

-- 系统参数（阈值全部外置，改配置不发版）
insert into system_param (param_key, param_value, remark) values
 ('approval.level1.amount','5000',   '5000 元及以下仅主管一级审批'),
 ('approval.level2.amount','5000',   '超过 5000 加总经理二级审批'),
 ('receipt.tolerance.rate','0.05',   '溢短装容差 ±5%'),
 ('rfq.min.supplier','3',            '询价最少邀请供应商数'),
 ('ai.match.auto.fill','0.85',       '相似度高于此值且领先 0.1 才自动填'),
 ('ai.match.candidate','0.60',       '低于此值不给候选'),
 ('ai.enabled','true',               'AI 总开关，关掉后全部降级为手工'),
 ('ai.timeout.ms','6000',            '单次模型调用超时');

-- 一张演示用的完整单据链（需求单 → 询价 → 报价 → 订单 → 收货）
insert into purchase_demand (demand_no, title, dept_name, requester_id, status, total_amount, need_date, remark)
select 'XQ1001', 'IT 机房扩容服务器采购', '信息部', u.id, 'IN_RFQ', 86000.00, current_date + 10, '现有机房承载不足'
from sys_user u where u.username = 'buyer01';

insert into purchase_demand_item (demand_id, material_id, material_name, spec, quantity, unit, est_price)
select d.id, m.id, m.name, m.spec, 2, '台', 43000.00
from purchase_demand d, material m where d.demand_no = 'XQ1001' and m.code = 'MA-1001';

insert into purchase_demand_item (demand_id, material_id, material_name, spec, quantity, unit, est_price)
select d.id, m.id, m.name, m.spec, 10, '台', 0
from purchase_demand d, material m where d.demand_no = 'XQ1001' and m.code = 'MA-1018';

insert into rfq (rfq_no, demand_id, status, deadline, created_by)
select 'XJ2001', d.id, 'CLOSED', now() - interval '1 day', u.id
from purchase_demand d, sys_user u where d.demand_no = 'XQ1001' and u.username = 'buyer01';

insert into rfq_supplier (rfq_id, supplier_id)
select r.id, s.id from rfq r, supplier s where r.rfq_no = 'XJ2001' and s.code in ('SUP-001','SUP-002','SUP-003');

insert into rfq_item (rfq_id, demand_item_id, material_id, quantity)
select r.id, di.id, di.material_id, di.quantity
from rfq r join purchase_demand d on d.id = r.demand_id and d.demand_no = 'XQ1001'
join purchase_demand_item di on di.demand_id = d.id;

-- 三家报价：A 含税 44500、B 不含税 39000、C 含税 43000（故意让"看起来最便宜"的其实是 B）
insert into quote (rfq_id, supplier_id, status, submitted_at)
select r.id, s.id, 'SUBMITTED', now() - interval '2 day'
from rfq r, supplier s where r.rfq_no = 'XJ2001' and s.code in ('SUP-001','SUP-002','SUP-003');

insert into quote_item (quote_id, rfq_item_id, unit_price, tax_rate, is_tax_included, delivery_days)
select q.id, ri.id, 44500.0000, 13.00, true, 7
from quote q join supplier s on s.id = q.supplier_id and s.code = 'SUP-001'
join rfq r on r.id = q.rfq_id and r.rfq_no = 'XJ2001'
join rfq_item ri on ri.rfq_id = r.id
where ri.material_id = (select id from material where code = 'MA-1001');

insert into quote_item (quote_id, rfq_item_id, unit_price, tax_rate, is_tax_included, delivery_days)
select q.id, ri.id, 39000.0000, 13.00, false, 15
from quote q join supplier s on s.id = q.supplier_id and s.code = 'SUP-002'
join rfq r on r.id = q.rfq_id and r.rfq_no = 'XJ2001'
join rfq_item ri on ri.rfq_id = r.id
where ri.material_id = (select id from material where code = 'MA-1001');

insert into quote_item (quote_id, rfq_item_id, unit_price, tax_rate, is_tax_included, delivery_days)
select q.id, ri.id, 43000.0000, 13.00, true, 20
from quote q join supplier s on s.id = q.supplier_id and s.code = 'SUP-003'
join rfq r on r.id = q.rfq_id and r.rfq_no = 'XJ2001'
join rfq_item ri on ri.rfq_id = r.id
where ri.material_id = (select id from material where code = 'MA-1001');

insert into quote_item (quote_id, rfq_item_id, unit_price, tax_rate, is_tax_included, delivery_days)
select q.id, ri.id, 1520.0000, 13.00, true, 7
from quote q join supplier s on s.id = q.supplier_id and s.code = 'SUP-001'
join rfq r on r.id = q.rfq_id and r.rfq_no = 'XJ2001'
join rfq_item ri on ri.rfq_id = r.id
where ri.material_id = (select id from material where code = 'MA-1018');

insert into quote_item (quote_id, rfq_item_id, unit_price, tax_rate, is_tax_included, delivery_days)
select q.id, ri.id, 1400.0000, 13.00, false, 15
from quote q join supplier s on s.id = q.supplier_id and s.code = 'SUP-002'
join rfq r on r.id = q.rfq_id and r.rfq_no = 'XJ2001'
join rfq_item ri on ri.rfq_id = r.id
where ri.material_id = (select id from material where code = 'MA-1018');

insert into quote_item (quote_id, rfq_item_id, unit_price, tax_rate, is_tax_included, delivery_days)
select q.id, ri.id, 1580.0000, 13.00, true, 20
from quote q join supplier s on s.id = q.supplier_id and s.code = 'SUP-003'
join rfq r on r.id = q.rfq_id and r.rfq_no = 'XJ2001'
join rfq_item ri on ri.rfq_id = r.id
where ri.material_id = (select id from material where code = 'MA-1018');

-- 一张历史已完成后订单，用于价格库演示
insert into purchase_order (order_no, rfq_id, supplier_id, supplier_name, status, total_amount, tax_amount)
select 'DD3001', null, s.id, s.name, 'DONE', 26000.00, 2991.15
from supplier s where s.code = 'SUP-004';

insert into purchase_order_item (order_id, material_id, material_name, spec, unit, quantity, received_qty, unit_price, tax_rate)
select o.id, m.id, m.name, m.spec, m.unit, 200, 200, 130.0000, 13.00
from purchase_order o, material m where o.order_no = 'DD3001' and m.code = 'MA-1008';

insert into delivery (delivery_no, order_id, receiver_id, status)
select 'SH4001', o.id, u.id, 'RECEIVED'
from purchase_order o, sys_user u where o.order_no = 'DD3001' and u.username = 'wh01';

insert into delivery_item (delivery_id, order_item_id, quantity, batch_no)
select dv.id, oi.id, 200, 'B20261101'
from delivery dv join purchase_order o on o.id = dv.order_id and o.order_no = 'DD3001'
join purchase_order_item oi on oi.order_id = o.id;

commit;

-- ============================================================
-- 自检：执行完应看到 20 个物料、8 个供应商、1 个询价、2 张订单相关数据
-- ============================================================
select 'material' as t, count(*) from material
union all select 'supplier', count(*) from supplier
union all select 'demand', count(*) from purchase_demand
union all select 'quote_item', count(*) from quote_item
union all select 'order', count(*) from purchase_order;