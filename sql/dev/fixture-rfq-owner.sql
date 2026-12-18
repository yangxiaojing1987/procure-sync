-- 【仅开发验收用，勿并入 init.sql / demo.sql】
-- 询价单属主校验验收数据：采购部需求单 XQ1011 + 草稿询价单 XJ2007（创建人 admin）
-- 用途：验证 publish/void 的「创建人本人」校验；验完用 fixture-rfq-owner-cleanup.sql 删干净
-- 执行：psql -U postgres -d procure_sync -f sql/dev/fixture-rfq-owner.sql
BEGIN;

-- 1. 需求单（采购部，buyer01 提需求，已通过但已发起询价）
INSERT INTO purchase_demand
  (demand_no, title, dept_name, requester_id, status, total_amount, need_date, remark)
VALUES
  ('XQ1011', '采购部外设补充采购（属主校验验收）', '采购部', 2, 'IN_RFQ', 8500.00, DATE '2026-12-31',
   '属主校验验收临时数据，验证完请删除');

-- 2. 需求明细三行（金额 = 数量 × 预估单价，列 amount 是生成列，不用写）
INSERT INTO purchase_demand_item
  (demand_id, material_id, material_name, spec, quantity, unit, est_price)
SELECT d.id, v.material_id, v.material_name, v.spec, v.quantity, v.unit, v.est_price
  FROM purchase_demand d
  CROSS JOIN (VALUES
    (4::bigint, '显示器',     '27寸 2K IPS',       4::numeric, '台', 780.0000::numeric),
    (5::bigint, '激光打印机', 'HP M405dn 黑白',    2::numeric, '台', 1850.0000::numeric),
    (6::bigint, '扫码枪',     '霍尼韦尔 1470G 有线', 3::numeric, '把', 560.0000::numeric)
  ) AS v(material_id, material_name, spec, quantity, unit, est_price)
 WHERE d.demand_no = 'XQ1011';

-- 3. 草稿询价单，创建人 admin(1)、截止 12-31 18:00
INSERT INTO rfq (rfq_no, demand_id, status, deadline, created_by)
SELECT 'XJ2007', d.id, 'DRAFT', TIMESTAMPTZ '2026-12-31 18:00:00+08', 1
  FROM purchase_demand d
 WHERE d.demand_no = 'XQ1011';

-- 4. 询价明细从需求明细整段复制
INSERT INTO rfq_item (rfq_id, demand_item_id, material_id, quantity)
SELECT r.id, i.id, i.material_id, i.quantity
  FROM rfq r
  JOIN purchase_demand d ON d.id = r.demand_id
  JOIN purchase_demand_item i ON i.demand_id = d.id
 WHERE r.rfq_no = 'XJ2007'
 ORDER BY i.id;

-- 5. 邀请三家供应商：恒信(1)、云启(2)、华创(3)
INSERT INTO rfq_supplier (rfq_id, supplier_id)
SELECT r.id, s.id
  FROM rfq r
  CROSS JOIN (VALUES (1::bigint), (2::bigint), (3::bigint)) AS s(id)
 WHERE r.rfq_no = 'XJ2007';

-- 6. 发号表推进到刚用掉的号，避免下次建单撞号
UPDATE doc_sequence SET current_no = 1011, updated_at = now()
 WHERE biz_type = 'DEMAND' AND current_no = 1010;
UPDATE doc_sequence SET current_no = 2007, updated_at = now()
 WHERE biz_type = 'RFQ' AND current_no = 2006;

-- 7. 自检：应该是 1 张草稿单、3 行明细、3 家受邀
SELECT r.rfq_no, r.status, r.created_by, d.dept_name,
       (SELECT count(*) FROM rfq_item i WHERE i.rfq_id = r.id) AS item_cnt,
       (SELECT count(*) FROM rfq_supplier s WHERE s.rfq_id = r.id) AS supplier_cnt
  FROM rfq r JOIN purchase_demand d ON d.id = r.demand_id
 WHERE r.rfq_no = 'XJ2007';

COMMIT;
