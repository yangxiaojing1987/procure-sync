-- 清理：删除 XJ2007 / XQ1011 属主校验验收数据，并把发号表退回原值
-- 配套 fixture-rfq-owner.sql 使用；只在造过这份验收数据之后执行
-- 执行：psql -U postgres -d procure_sync -f sql/dev/fixture-rfq-owner-cleanup.sql
BEGIN;

-- 1. 删掉验收过程中 admin 发布产生的审计（否则会留下指向已删询价单的悬空记录）
DELETE FROM audit_log
 WHERE biz_type = 'rfq'
   AND biz_id = (SELECT id FROM rfq WHERE rfq_no = 'XJ2007');

-- 2. 询价单本体（rfq_item / rfq_supplier / quote 均为 ON DELETE CASCADE）
DELETE FROM rfq WHERE rfq_no = 'XJ2007';

-- 3. 需求单本体（purchase_demand_item 为 ON DELETE CASCADE）
--    注意：若在验收中走过「定标 → 生成订单」，purchase_order 对 rfq 是普通外键，
--    必须先处理订单，否则第 2 步会外键报错。
DELETE FROM purchase_demand WHERE demand_no = 'XQ1011';

-- 4. 发号表退回（只在确认没有更新的单号被用掉时才执行）
UPDATE doc_sequence SET current_no = 2006, updated_at = now()
 WHERE biz_type = 'RFQ' AND current_no = 2007;
UPDATE doc_sequence SET current_no = 1010, updated_at = now()
 WHERE biz_type = 'DEMAND' AND current_no = 1011;

-- 5. 自检：三个 leftover 都应为 0，发号应为 2006 / 1010
SELECT (SELECT count(*) FROM rfq WHERE rfq_no = 'XJ2007') AS leftover_rfq,
       (SELECT count(*) FROM purchase_demand WHERE demand_no = 'XQ1011') AS leftover_demand,
       (SELECT count(*) FROM audit_log WHERE biz_type = 'rfq' AND biz_id = 18) AS leftover_audit;
SELECT biz_type, current_no FROM doc_sequence WHERE biz_type IN ('RFQ', 'DEMAND') ORDER BY biz_type;

COMMIT;