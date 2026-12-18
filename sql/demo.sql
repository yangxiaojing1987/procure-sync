-- ============================================================
-- 演示数据：在 init.sql 之后执行，把库补成 README 截图里的样子
--   需求单 8 张 / 询价单 6 张 / 报价 18 条 / 订单 3 张
-- 按业务单号与物料编码关联，不写死自增 id；可重复执行。
-- ============================================================

begin;

-- 一、需求单（init.sql 只有 XQ1001，这里补 7 张）

insert into purchase_demand (demand_no, title, dept_name, requester_id, status, total_amount, need_date, remark)
select 'XQ1004', '仓储货架补充采购', '仓储部', u.id, 'DRAFT', 4000.00, '2026-12-25', '三号库新增两个巷道，现有货架不够'
  from sys_user u
 where u.username = 'wh01'
   and not exists (select 1 from purchase_demand d where d.demand_no = 'XQ1004');


insert into purchase_demand (demand_no, title, dept_name, requester_id, status, total_amount, need_date, remark)
select 'XQ1005', '车间打包耗材月度补充', '采购部', u.id, 'CLOSED', 1100.00, '2026-12-22', '12 月生产旺季，用量约为上月两倍'
  from sys_user u
 where u.username = 'buyer01'
   and not exists (select 1 from purchase_demand d where d.demand_no = 'XQ1005');


insert into purchase_demand (demand_no, title, dept_name, requester_id, status, total_amount, need_date, remark)
select 'XQ1006', '质检部电子台秤更换', '质检部', u.id, 'IN_RFQ', 2400.00, '2026-12-20', '现有台秤精度漂移，已超校准周期'
  from sys_user u
 where u.username = 'qc01'
   and not exists (select 1 from purchase_demand d where d.demand_no = 'XQ1006');


insert into purchase_demand (demand_no, title, dept_name, requester_id, status, total_amount, need_date, remark)
select 'XQ1007', '品牌宣传素材拍摄设备', '采购部', u.id, 'REJECTED', 3600.00, '2027-01-10', '年度宣传片拍摄，外租成本高于自购'
  from sys_user u
 where u.username = 'manager01'
   and not exists (select 1 from purchase_demand d where d.demand_no = 'XQ1007');


insert into purchase_demand (demand_no, title, dept_name, requester_id, status, total_amount, need_date, remark)
select 'XQ1008', '信息部办公外设补充采购', '信息部', u.id, 'IN_RFQ', 4010.00, '2026-12-28', '新入职 3 人配套工位，月底前需到货'
  from sys_user u
 where u.username = 'admin'
   and not exists (select 1 from purchase_demand d where d.demand_no = 'XQ1008');


insert into purchase_demand (demand_no, title, dept_name, requester_id, status, total_amount, need_date, remark)
select 'XQ1009', '信息部办公外设补采（第二批）', '采购部', u.id, 'CLOSED', 4010.00, '2026-12-25', '备用机与外设补采'
  from sys_user u
 where u.username = 'buyer01'
   and not exists (select 1 from purchase_demand d where d.demand_no = 'XQ1009');


insert into purchase_demand (demand_no, title, dept_name, requester_id, status, total_amount, need_date, remark)
select 'XQ1010', '信息部新员工工位设备补配', '信息部', u.id, 'IN_RFQ', 14960.00, '2027-01-15', 'Q1 新入职 4 人，笔记本与显示器各 2 台'
  from sys_user u
 where u.username = 'admin'
   and not exists (select 1 from purchase_demand d where d.demand_no = 'XQ1010');


-- 二、需求明细（金额 amount 是生成列，不插）

insert into purchase_demand_item (demand_id, material_id, material_name, spec, quantity, unit, est_price)
select d.id, m.id, '仓储货架', '重型 4层 2000×600×2000', 5.000, '组', 800.0000
  from purchase_demand d, material m
 where d.demand_no = 'XQ1004' and m.code = 'MA-1014'
   and not exists (select 1 from purchase_demand_item i where i.demand_id = d.id and i.material_id = m.id);


insert into purchase_demand_item (demand_id, material_id, material_name, spec, quantity, unit, est_price)
select d.id, m.id, '打包纸箱', '5层 60×40×40', 200.000, '个', 3.5000
  from purchase_demand d, material m
 where d.demand_no = 'XQ1005' and m.code = 'MA-1008'
   and not exists (select 1 from purchase_demand_item i where i.demand_id = d.id and i.material_id = m.id);


insert into purchase_demand_item (demand_id, material_id, material_name, spec, quantity, unit, est_price)
select d.id, m.id, '封箱胶带', '透明 48mm×100m', 50.000, '卷', 8.0000
  from purchase_demand d, material m
 where d.demand_no = 'XQ1005' and m.code = 'MA-1011'
   and not exists (select 1 from purchase_demand_item i where i.demand_id = d.id and i.material_id = m.id);


insert into purchase_demand_item (demand_id, material_id, material_name, spec, quantity, unit, est_price)
select d.id, m.id, '电子台秤', '150kg 精度50g', 2.000, '台', 1200.0000
  from purchase_demand d, material m
 where d.demand_no = 'XQ1006' and m.code = 'MA-1018'
   and not exists (select 1 from purchase_demand_item i where i.demand_id = d.id and i.material_id = m.id);


insert into purchase_demand_item (demand_id, material_id, material_name, spec, quantity, unit, est_price)
select d.id, m.id, '摄影补光灯', 'LED 200W 双色温', 2.000, '套', 1500.0000
  from purchase_demand d, material m
 where d.demand_no = 'XQ1007' and m.code = 'MA-1019'
   and not exists (select 1 from purchase_demand_item i where i.demand_id = d.id and i.material_id = m.id);


insert into purchase_demand_item (demand_id, material_id, material_name, spec, quantity, unit, est_price)
select d.id, m.id, '摄影背景布', '3×6m 纯色', 3.000, '张', 200.0000
  from purchase_demand d, material m
 where d.demand_no = 'XQ1007' and m.code = 'MA-1020'
   and not exists (select 1 from purchase_demand_item i where i.demand_id = d.id and i.material_id = m.id);


insert into purchase_demand_item (demand_id, material_id, material_name, spec, quantity, unit, est_price)
select d.id, m.id, '显示器', '27寸 2K IPS', 3.000, '台', 680.0000
  from purchase_demand d, material m
 where d.demand_no = 'XQ1008' and m.code = 'MA-1004'
   and not exists (select 1 from purchase_demand_item i where i.demand_id = d.id and i.material_id = m.id);


insert into purchase_demand_item (demand_id, material_id, material_name, spec, quantity, unit, est_price)
select d.id, m.id, '激光打印机', 'HP M405dn 黑白', 1.000, '台', 1450.0000
  from purchase_demand d, material m
 where d.demand_no = 'XQ1008' and m.code = 'MA-1005'
   and not exists (select 1 from purchase_demand_item i where i.demand_id = d.id and i.material_id = m.id);


insert into purchase_demand_item (demand_id, material_id, material_name, spec, quantity, unit, est_price)
select d.id, m.id, '扫码枪', '霍尼韦尔 1470G 有线', 2.000, '把', 260.0000
  from purchase_demand d, material m
 where d.demand_no = 'XQ1008' and m.code = 'MA-1006'
   and not exists (select 1 from purchase_demand_item i where i.demand_id = d.id and i.material_id = m.id);


insert into purchase_demand_item (demand_id, material_id, material_name, spec, quantity, unit, est_price)
select d.id, m.id, '显示器', '27寸 2K IPS', 3.000, '台', 680.0000
  from purchase_demand d, material m
 where d.demand_no = 'XQ1009' and m.code = 'MA-1004'
   and not exists (select 1 from purchase_demand_item i where i.demand_id = d.id and i.material_id = m.id);


insert into purchase_demand_item (demand_id, material_id, material_name, spec, quantity, unit, est_price)
select d.id, m.id, '激光打印机', 'HP M405dn 黑白', 1.000, '台', 1450.0000
  from purchase_demand d, material m
 where d.demand_no = 'XQ1009' and m.code = 'MA-1005'
   and not exists (select 1 from purchase_demand_item i where i.demand_id = d.id and i.material_id = m.id);


insert into purchase_demand_item (demand_id, material_id, material_name, spec, quantity, unit, est_price)
select d.id, m.id, '扫码枪', '霍尼韦尔 1470G 有线', 2.000, '把', 260.0000
  from purchase_demand d, material m
 where d.demand_no = 'XQ1009' and m.code = 'MA-1006'
   and not exists (select 1 from purchase_demand_item i where i.demand_id = d.id and i.material_id = m.id);


insert into purchase_demand_item (demand_id, material_id, material_name, spec, quantity, unit, est_price)
select d.id, m.id, '笔记本电脑', 'ThinkPad T14 i7/16G', 2.000, '台', 6800.0000
  from purchase_demand d, material m
 where d.demand_no = 'XQ1010' and m.code = 'MA-1003'
   and not exists (select 1 from purchase_demand_item i where i.demand_id = d.id and i.material_id = m.id);


insert into purchase_demand_item (demand_id, material_id, material_name, spec, quantity, unit, est_price)
select d.id, m.id, '显示器', '27寸 2K IPS', 2.000, '台', 680.0000
  from purchase_demand d, material m
 where d.demand_no = 'XQ1010' and m.code = 'MA-1004'
   and not exists (select 1 from purchase_demand_item i where i.demand_id = d.id and i.material_id = m.id);


-- 三、询价单（init.sql 只有 XJ2001，这里补 5 张）

insert into rfq (rfq_no, demand_id, status, deadline, created_by, awarded_at)
select 'XJ2002', d.id, 'QUOTING', '2026-12-24 12:12:52+08', u.id, NULL
  from purchase_demand d, sys_user u
 where d.demand_no = 'XQ1006' and u.username = 'admin'
   and not exists (select 1 from rfq r where r.rfq_no = 'XJ2002');


insert into rfq (rfq_no, demand_id, status, deadline, created_by, awarded_at)
select 'XJ2003', d.id, 'AWARDED', '2026-12-25 00:00:00+08', u.id, '2026-12-17 17:14:03.468+08'
  from purchase_demand d, sys_user u
 where d.demand_no = 'XQ1008' and u.username = 'buyer01'
   and not exists (select 1 from rfq r where r.rfq_no = 'XJ2003');


insert into rfq (rfq_no, demand_id, status, deadline, created_by, awarded_at)
select 'XJ2004', d.id, 'AWARDED', '2026-12-18 00:00:00+08', u.id, '2026-12-17 18:43:18.162+08'
  from purchase_demand d, sys_user u
 where d.demand_no = 'XQ1005' and u.username = 'manager01'
   and not exists (select 1 from rfq r where r.rfq_no = 'XJ2004');


insert into rfq (rfq_no, demand_id, status, deadline, created_by, awarded_at)
select 'XJ2005', d.id, 'AWARDED', '2026-12-31 18:00:00+08', u.id, '2026-12-17 23:40:51.835+08'
  from purchase_demand d, sys_user u
 where d.demand_no = 'XQ1009' and u.username = 'buyer01'
   and not exists (select 1 from rfq r where r.rfq_no = 'XJ2005');


insert into rfq (rfq_no, demand_id, status, deadline, created_by, awarded_at)
select 'XJ2006', d.id, 'QUOTING', '2026-12-30 18:00:00+08', u.id, NULL
  from purchase_demand d, sys_user u
 where d.demand_no = 'XQ1010' and u.username = 'admin'
   and not exists (select 1 from rfq r where r.rfq_no = 'XJ2006');


-- 四、询价明细（关联到来源需求明细，保证 rfq_item.demand_item_id 正确）

insert into rfq_item (rfq_id, demand_item_id, material_id, quantity)
select r.id, di.id, di.material_id, 2.000
  from rfq r
  join purchase_demand d on d.id = r.demand_id and d.demand_no = 'XQ1006'
  join purchase_demand_item di on di.demand_id = d.id
       and di.material_id = (select id from material where code = 'MA-1018')
 where r.rfq_no = 'XJ2002'
   and not exists (select 1 from rfq_item x where x.rfq_id = r.id and x.material_id = di.material_id);


insert into rfq_item (rfq_id, demand_item_id, material_id, quantity)
select r.id, di.id, di.material_id, 3.000
  from rfq r
  join purchase_demand d on d.id = r.demand_id and d.demand_no = 'XQ1008'
  join purchase_demand_item di on di.demand_id = d.id
       and di.material_id = (select id from material where code = 'MA-1004')
 where r.rfq_no = 'XJ2003'
   and not exists (select 1 from rfq_item x where x.rfq_id = r.id and x.material_id = di.material_id);


insert into rfq_item (rfq_id, demand_item_id, material_id, quantity)
select r.id, di.id, di.material_id, 1.000
  from rfq r
  join purchase_demand d on d.id = r.demand_id and d.demand_no = 'XQ1008'
  join purchase_demand_item di on di.demand_id = d.id
       and di.material_id = (select id from material where code = 'MA-1005')
 where r.rfq_no = 'XJ2003'
   and not exists (select 1 from rfq_item x where x.rfq_id = r.id and x.material_id = di.material_id);


insert into rfq_item (rfq_id, demand_item_id, material_id, quantity)
select r.id, di.id, di.material_id, 2.000
  from rfq r
  join purchase_demand d on d.id = r.demand_id and d.demand_no = 'XQ1008'
  join purchase_demand_item di on di.demand_id = d.id
       and di.material_id = (select id from material where code = 'MA-1006')
 where r.rfq_no = 'XJ2003'
   and not exists (select 1 from rfq_item x where x.rfq_id = r.id and x.material_id = di.material_id);


insert into rfq_item (rfq_id, demand_item_id, material_id, quantity)
select r.id, di.id, di.material_id, 200.000
  from rfq r
  join purchase_demand d on d.id = r.demand_id and d.demand_no = 'XQ1005'
  join purchase_demand_item di on di.demand_id = d.id
       and di.material_id = (select id from material where code = 'MA-1008')
 where r.rfq_no = 'XJ2004'
   and not exists (select 1 from rfq_item x where x.rfq_id = r.id and x.material_id = di.material_id);


insert into rfq_item (rfq_id, demand_item_id, material_id, quantity)
select r.id, di.id, di.material_id, 50.000
  from rfq r
  join purchase_demand d on d.id = r.demand_id and d.demand_no = 'XQ1005'
  join purchase_demand_item di on di.demand_id = d.id
       and di.material_id = (select id from material where code = 'MA-1011')
 where r.rfq_no = 'XJ2004'
   and not exists (select 1 from rfq_item x where x.rfq_id = r.id and x.material_id = di.material_id);


insert into rfq_item (rfq_id, demand_item_id, material_id, quantity)
select r.id, di.id, di.material_id, 3.000
  from rfq r
  join purchase_demand d on d.id = r.demand_id and d.demand_no = 'XQ1009'
  join purchase_demand_item di on di.demand_id = d.id
       and di.material_id = (select id from material where code = 'MA-1004')
 where r.rfq_no = 'XJ2005'
   and not exists (select 1 from rfq_item x where x.rfq_id = r.id and x.material_id = di.material_id);


insert into rfq_item (rfq_id, demand_item_id, material_id, quantity)
select r.id, di.id, di.material_id, 1.000
  from rfq r
  join purchase_demand d on d.id = r.demand_id and d.demand_no = 'XQ1009'
  join purchase_demand_item di on di.demand_id = d.id
       and di.material_id = (select id from material where code = 'MA-1005')
 where r.rfq_no = 'XJ2005'
   and not exists (select 1 from rfq_item x where x.rfq_id = r.id and x.material_id = di.material_id);


insert into rfq_item (rfq_id, demand_item_id, material_id, quantity)
select r.id, di.id, di.material_id, 2.000
  from rfq r
  join purchase_demand d on d.id = r.demand_id and d.demand_no = 'XQ1009'
  join purchase_demand_item di on di.demand_id = d.id
       and di.material_id = (select id from material where code = 'MA-1006')
 where r.rfq_no = 'XJ2005'
   and not exists (select 1 from rfq_item x where x.rfq_id = r.id and x.material_id = di.material_id);


insert into rfq_item (rfq_id, demand_item_id, material_id, quantity)
select r.id, di.id, di.material_id, 2.000
  from rfq r
  join purchase_demand d on d.id = r.demand_id and d.demand_no = 'XQ1010'
  join purchase_demand_item di on di.demand_id = d.id
       and di.material_id = (select id from material where code = 'MA-1003')
 where r.rfq_no = 'XJ2006'
   and not exists (select 1 from rfq_item x where x.rfq_id = r.id and x.material_id = di.material_id);


insert into rfq_item (rfq_id, demand_item_id, material_id, quantity)
select r.id, di.id, di.material_id, 2.000
  from rfq r
  join purchase_demand d on d.id = r.demand_id and d.demand_no = 'XQ1010'
  join purchase_demand_item di on di.demand_id = d.id
       and di.material_id = (select id from material where code = 'MA-1004')
 where r.rfq_no = 'XJ2006'
   and not exists (select 1 from rfq_item x where x.rfq_id = r.id and x.material_id = di.material_id);


-- 五、被邀请的供应商

insert into rfq_supplier (rfq_id, supplier_id)
select r.id, s.id
  from rfq r, supplier s
 where r.rfq_no = 'XJ2002' and s.code = 'SUP-001'
   and not exists (select 1 from rfq_supplier x where x.rfq_id = r.id and x.supplier_id = s.id);


insert into rfq_supplier (rfq_id, supplier_id)
select r.id, s.id
  from rfq r, supplier s
 where r.rfq_no = 'XJ2002' and s.code = 'SUP-002'
   and not exists (select 1 from rfq_supplier x where x.rfq_id = r.id and x.supplier_id = s.id);


insert into rfq_supplier (rfq_id, supplier_id)
select r.id, s.id
  from rfq r, supplier s
 where r.rfq_no = 'XJ2002' and s.code = 'SUP-003'
   and not exists (select 1 from rfq_supplier x where x.rfq_id = r.id and x.supplier_id = s.id);


insert into rfq_supplier (rfq_id, supplier_id)
select r.id, s.id
  from rfq r, supplier s
 where r.rfq_no = 'XJ2003' and s.code = 'SUP-001'
   and not exists (select 1 from rfq_supplier x where x.rfq_id = r.id and x.supplier_id = s.id);


insert into rfq_supplier (rfq_id, supplier_id)
select r.id, s.id
  from rfq r, supplier s
 where r.rfq_no = 'XJ2003' and s.code = 'SUP-002'
   and not exists (select 1 from rfq_supplier x where x.rfq_id = r.id and x.supplier_id = s.id);


insert into rfq_supplier (rfq_id, supplier_id)
select r.id, s.id
  from rfq r, supplier s
 where r.rfq_no = 'XJ2003' and s.code = 'SUP-003'
   and not exists (select 1 from rfq_supplier x where x.rfq_id = r.id and x.supplier_id = s.id);


insert into rfq_supplier (rfq_id, supplier_id)
select r.id, s.id
  from rfq r, supplier s
 where r.rfq_no = 'XJ2004' and s.code = 'SUP-001'
   and not exists (select 1 from rfq_supplier x where x.rfq_id = r.id and x.supplier_id = s.id);


insert into rfq_supplier (rfq_id, supplier_id)
select r.id, s.id
  from rfq r, supplier s
 where r.rfq_no = 'XJ2004' and s.code = 'SUP-002'
   and not exists (select 1 from rfq_supplier x where x.rfq_id = r.id and x.supplier_id = s.id);


insert into rfq_supplier (rfq_id, supplier_id)
select r.id, s.id
  from rfq r, supplier s
 where r.rfq_no = 'XJ2004' and s.code = 'SUP-003'
   and not exists (select 1 from rfq_supplier x where x.rfq_id = r.id and x.supplier_id = s.id);


insert into rfq_supplier (rfq_id, supplier_id)
select r.id, s.id
  from rfq r, supplier s
 where r.rfq_no = 'XJ2005' and s.code = 'SUP-001'
   and not exists (select 1 from rfq_supplier x where x.rfq_id = r.id and x.supplier_id = s.id);


insert into rfq_supplier (rfq_id, supplier_id)
select r.id, s.id
  from rfq r, supplier s
 where r.rfq_no = 'XJ2005' and s.code = 'SUP-002'
   and not exists (select 1 from rfq_supplier x where x.rfq_id = r.id and x.supplier_id = s.id);


insert into rfq_supplier (rfq_id, supplier_id)
select r.id, s.id
  from rfq r, supplier s
 where r.rfq_no = 'XJ2005' and s.code = 'SUP-003'
   and not exists (select 1 from rfq_supplier x where x.rfq_id = r.id and x.supplier_id = s.id);


insert into rfq_supplier (rfq_id, supplier_id)
select r.id, s.id
  from rfq r, supplier s
 where r.rfq_no = 'XJ2006' and s.code = 'SUP-001'
   and not exists (select 1 from rfq_supplier x where x.rfq_id = r.id and x.supplier_id = s.id);


insert into rfq_supplier (rfq_id, supplier_id)
select r.id, s.id
  from rfq r, supplier s
 where r.rfq_no = 'XJ2006' and s.code = 'SUP-002'
   and not exists (select 1 from rfq_supplier x where x.rfq_id = r.id and x.supplier_id = s.id);


insert into rfq_supplier (rfq_id, supplier_id)
select r.id, s.id
  from rfq r, supplier s
 where r.rfq_no = 'XJ2006' and s.code = 'SUP-003'
   and not exists (select 1 from rfq_supplier x where x.rfq_id = r.id and x.supplier_id = s.id);


-- 六、报价单（一家一条，含 remark）

insert into quote (rfq_id, supplier_id, status, submitted_at, remark)
select r.id, s.id, 'SUBMITTED', '2026-12-17 12:12:52.621+08', '含税报价，含运费'
  from rfq r, supplier s
 where r.rfq_no = 'XJ2002' and s.code = 'SUP-001'
   and not exists (select 1 from quote q where q.rfq_id = r.id and q.supplier_id = s.id);


insert into quote (rfq_id, supplier_id, status, submitted_at, remark)
select r.id, s.id, 'SUBMITTED', '2026-12-18 12:38:12.788+08', '报价未含税，需另计 13% 增值税'
  from rfq r, supplier s
 where r.rfq_no = 'XJ2002' and s.code = 'SUP-002'
   and not exists (select 1 from quote q where q.rfq_id = r.id and q.supplier_id = s.id);


insert into quote (rfq_id, supplier_id, status, submitted_at, remark)
select r.id, s.id, 'SUBMITTED', '2026-12-17 12:12:52.758+08', '含税，交期偏长'
  from rfq r, supplier s
 where r.rfq_no = 'XJ2002' and s.code = 'SUP-003'
   and not exists (select 1 from quote q where q.rfq_id = r.id and q.supplier_id = s.id);


insert into quote (rfq_id, supplier_id, status, submitted_at, remark)
select r.id, s.id, 'AWARDED', '2026-12-17 17:02:44.391+08', NULL
  from rfq r, supplier s
 where r.rfq_no = 'XJ2003' and s.code = 'SUP-001'
   and not exists (select 1 from quote q where q.rfq_id = r.id and q.supplier_id = s.id);


insert into quote (rfq_id, supplier_id, status, submitted_at, remark)
select r.id, s.id, 'LOST', '2026-12-17 17:03:30.288+08', NULL
  from rfq r, supplier s
 where r.rfq_no = 'XJ2003' and s.code = 'SUP-002'
   and not exists (select 1 from quote q where q.rfq_id = r.id and q.supplier_id = s.id);


insert into quote (rfq_id, supplier_id, status, submitted_at, remark)
select r.id, s.id, 'LOST', '2026-12-17 17:04:28.558+08', NULL
  from rfq r, supplier s
 where r.rfq_no = 'XJ2003' and s.code = 'SUP-003'
   and not exists (select 1 from quote q where q.rfq_id = r.id and q.supplier_id = s.id);


insert into quote (rfq_id, supplier_id, status, submitted_at, remark)
select r.id, s.id, 'AWARDED', '2026-12-17 18:42:57.948+08', NULL
  from rfq r, supplier s
 where r.rfq_no = 'XJ2004' and s.code = 'SUP-001'
   and not exists (select 1 from quote q where q.rfq_id = r.id and q.supplier_id = s.id);


insert into quote (rfq_id, supplier_id, status, submitted_at, remark)
select r.id, s.id, 'LOST', '2026-12-17 18:43:06.046+08', NULL
  from rfq r, supplier s
 where r.rfq_no = 'XJ2004' and s.code = 'SUP-002'
   and not exists (select 1 from quote q where q.rfq_id = r.id and q.supplier_id = s.id);


insert into quote (rfq_id, supplier_id, status, submitted_at, remark)
select r.id, s.id, 'LOST', '2026-12-17 18:43:11.76+08', NULL
  from rfq r, supplier s
 where r.rfq_no = 'XJ2004' and s.code = 'SUP-003'
   and not exists (select 1 from quote q where q.rfq_id = r.id and q.supplier_id = s.id);


insert into quote (rfq_id, supplier_id, status, submitted_at, remark)
select r.id, s.id, 'LOST', '2026-12-17 23:39:19.194+08', '含税含运费，7 天到货'
  from rfq r, supplier s
 where r.rfq_no = 'XJ2005' and s.code = 'SUP-001'
   and not exists (select 1 from quote q where q.rfq_id = r.id and q.supplier_id = s.id);


insert into quote (rfq_id, supplier_id, status, submitted_at, remark)
select r.id, s.id, 'AWARDED', '2026-12-17 23:39:19.293+08', '含税，5 天到货'
  from rfq r, supplier s
 where r.rfq_no = 'XJ2005' and s.code = 'SUP-002'
   and not exists (select 1 from quote q where q.rfq_id = r.id and q.supplier_id = s.id);


insert into quote (rfq_id, supplier_id, status, submitted_at, remark)
select r.id, s.id, 'LOST', '2026-12-17 23:39:19.371+08', '含税，10 天到货'
  from rfq r, supplier s
 where r.rfq_no = 'XJ2005' and s.code = 'SUP-003'
   and not exists (select 1 from quote q where q.rfq_id = r.id and q.supplier_id = s.id);


insert into quote (rfq_id, supplier_id, status, submitted_at, remark)
select r.id, s.id, 'SUBMITTED', '2026-12-18 10:05:00+08', '含税含运费，现货 3 天内发出'
  from rfq r, supplier s
 where r.rfq_no = 'XJ2006' and s.code = 'SUP-001'
   and not exists (select 1 from quote q where q.rfq_id = r.id and q.supplier_id = s.id);


insert into quote (rfq_id, supplier_id, status, submitted_at, remark)
select r.id, s.id, 'SUBMITTED', '2026-12-18 12:53:26.317+08', '含税含运费，交期 10 天，可开 13% 专用发票'
  from rfq r, supplier s
 where r.rfq_no = 'XJ2006' and s.code = 'SUP-002'
   and not exists (select 1 from quote q where q.rfq_id = r.id and q.supplier_id = s.id);


insert into quote (rfq_id, supplier_id, status, submitted_at, remark)
select r.id, s.id, 'SUBMITTED', '2026-12-18 11:20:00+08', '含税，交期较长，整单可再议'
  from rfq r, supplier s
 where r.rfq_no = 'XJ2006' and s.code = 'SUP-003'
   and not exists (select 1 from quote q where q.rfq_id = r.id and q.supplier_id = s.id);


-- 七、报价明细（unit_price_excl 是生成列；delivery_days 行级）

insert into quote_item (quote_id, rfq_item_id, unit_price, tax_rate, is_tax_included, delivery_days)
select q.id, ri.id, 2450.0000, 13.00, 't', '7'
  from quote q
  join supplier s on s.id = q.supplier_id and s.code = 'SUP-001'
  join rfq r on r.id = q.rfq_id and r.rfq_no = 'XJ2002'
  join rfq_item ri on ri.rfq_id = r.id
       and ri.material_id = (select id from material where code = 'MA-1018')
 where not exists (select 1 from quote_item x where x.quote_id = q.id and x.rfq_item_id = ri.id);


insert into quote_item (quote_id, rfq_item_id, unit_price, tax_rate, is_tax_included, delivery_days)
select q.id, ri.id, 2200.0000, 13.00, 'f', '5'
  from quote q
  join supplier s on s.id = q.supplier_id and s.code = 'SUP-002'
  join rfq r on r.id = q.rfq_id and r.rfq_no = 'XJ2002'
  join rfq_item ri on ri.rfq_id = r.id
       and ri.material_id = (select id from material where code = 'MA-1018')
 where not exists (select 1 from quote_item x where x.quote_id = q.id and x.rfq_item_id = ri.id);


insert into quote_item (quote_id, rfq_item_id, unit_price, tax_rate, is_tax_included, delivery_days)
select q.id, ri.id, 2550.0000, 13.00, 't', '12'
  from quote q
  join supplier s on s.id = q.supplier_id and s.code = 'SUP-003'
  join rfq r on r.id = q.rfq_id and r.rfq_no = 'XJ2002'
  join rfq_item ri on ri.rfq_id = r.id
       and ri.material_id = (select id from material where code = 'MA-1018')
 where not exists (select 1 from quote_item x where x.quote_id = q.id and x.rfq_item_id = ri.id);


insert into quote_item (quote_id, rfq_item_id, unit_price, tax_rate, is_tax_included, delivery_days)
select q.id, ri.id, 680.0000, 13.00, 't', '7'
  from quote q
  join supplier s on s.id = q.supplier_id and s.code = 'SUP-001'
  join rfq r on r.id = q.rfq_id and r.rfq_no = 'XJ2003'
  join rfq_item ri on ri.rfq_id = r.id
       and ri.material_id = (select id from material where code = 'MA-1004')
 where not exists (select 1 from quote_item x where x.quote_id = q.id and x.rfq_item_id = ri.id);


insert into quote_item (quote_id, rfq_item_id, unit_price, tax_rate, is_tax_included, delivery_days)
select q.id, ri.id, 1450.0000, 13.00, 't', '7'
  from quote q
  join supplier s on s.id = q.supplier_id and s.code = 'SUP-001'
  join rfq r on r.id = q.rfq_id and r.rfq_no = 'XJ2003'
  join rfq_item ri on ri.rfq_id = r.id
       and ri.material_id = (select id from material where code = 'MA-1005')
 where not exists (select 1 from quote_item x where x.quote_id = q.id and x.rfq_item_id = ri.id);


insert into quote_item (quote_id, rfq_item_id, unit_price, tax_rate, is_tax_included, delivery_days)
select q.id, ri.id, 260.0000, 13.00, 't', '7'
  from quote q
  join supplier s on s.id = q.supplier_id and s.code = 'SUP-001'
  join rfq r on r.id = q.rfq_id and r.rfq_no = 'XJ2003'
  join rfq_item ri on ri.rfq_id = r.id
       and ri.material_id = (select id from material where code = 'MA-1006')
 where not exists (select 1 from quote_item x where x.quote_id = q.id and x.rfq_item_id = ri.id);


insert into quote_item (quote_id, rfq_item_id, unit_price, tax_rate, is_tax_included, delivery_days)
select q.id, ri.id, 610.0000, 13.00, 'f', '5'
  from quote q
  join supplier s on s.id = q.supplier_id and s.code = 'SUP-002'
  join rfq r on r.id = q.rfq_id and r.rfq_no = 'XJ2003'
  join rfq_item ri on ri.rfq_id = r.id
       and ri.material_id = (select id from material where code = 'MA-1004')
 where not exists (select 1 from quote_item x where x.quote_id = q.id and x.rfq_item_id = ri.id);


insert into quote_item (quote_id, rfq_item_id, unit_price, tax_rate, is_tax_included, delivery_days)
select q.id, ri.id, 1290.0000, 13.00, 'f', '5'
  from quote q
  join supplier s on s.id = q.supplier_id and s.code = 'SUP-002'
  join rfq r on r.id = q.rfq_id and r.rfq_no = 'XJ2003'
  join rfq_item ri on ri.rfq_id = r.id
       and ri.material_id = (select id from material where code = 'MA-1005')
 where not exists (select 1 from quote_item x where x.quote_id = q.id and x.rfq_item_id = ri.id);


insert into quote_item (quote_id, rfq_item_id, unit_price, tax_rate, is_tax_included, delivery_days)
select q.id, ri.id, 235.0000, 13.00, 'f', '5'
  from quote q
  join supplier s on s.id = q.supplier_id and s.code = 'SUP-002'
  join rfq r on r.id = q.rfq_id and r.rfq_no = 'XJ2003'
  join rfq_item ri on ri.rfq_id = r.id
       and ri.material_id = (select id from material where code = 'MA-1006')
 where not exists (select 1 from quote_item x where x.quote_id = q.id and x.rfq_item_id = ri.id);


insert into quote_item (quote_id, rfq_item_id, unit_price, tax_rate, is_tax_included, delivery_days)
select q.id, ri.id, 715.0000, 13.00, 't', '12'
  from quote q
  join supplier s on s.id = q.supplier_id and s.code = 'SUP-003'
  join rfq r on r.id = q.rfq_id and r.rfq_no = 'XJ2003'
  join rfq_item ri on ri.rfq_id = r.id
       and ri.material_id = (select id from material where code = 'MA-1004')
 where not exists (select 1 from quote_item x where x.quote_id = q.id and x.rfq_item_id = ri.id);


insert into quote_item (quote_id, rfq_item_id, unit_price, tax_rate, is_tax_included, delivery_days)
select q.id, ri.id, 1520.0000, 13.00, 't', '12'
  from quote q
  join supplier s on s.id = q.supplier_id and s.code = 'SUP-003'
  join rfq r on r.id = q.rfq_id and r.rfq_no = 'XJ2003'
  join rfq_item ri on ri.rfq_id = r.id
       and ri.material_id = (select id from material where code = 'MA-1005')
 where not exists (select 1 from quote_item x where x.quote_id = q.id and x.rfq_item_id = ri.id);


insert into quote_item (quote_id, rfq_item_id, unit_price, tax_rate, is_tax_included, delivery_days)
select q.id, ri.id, 250.0000, 13.00, 't', '12'
  from quote q
  join supplier s on s.id = q.supplier_id and s.code = 'SUP-003'
  join rfq r on r.id = q.rfq_id and r.rfq_no = 'XJ2003'
  join rfq_item ri on ri.rfq_id = r.id
       and ri.material_id = (select id from material where code = 'MA-1006')
 where not exists (select 1 from quote_item x where x.quote_id = q.id and x.rfq_item_id = ri.id);


insert into quote_item (quote_id, rfq_item_id, unit_price, tax_rate, is_tax_included, delivery_days)
select q.id, ri.id, 3.2000, 13.00, 't', '7'
  from quote q
  join supplier s on s.id = q.supplier_id and s.code = 'SUP-001'
  join rfq r on r.id = q.rfq_id and r.rfq_no = 'XJ2004'
  join rfq_item ri on ri.rfq_id = r.id
       and ri.material_id = (select id from material where code = 'MA-1008')
 where not exists (select 1 from quote_item x where x.quote_id = q.id and x.rfq_item_id = ri.id);


insert into quote_item (quote_id, rfq_item_id, unit_price, tax_rate, is_tax_included, delivery_days)
select q.id, ri.id, 7.5000, 13.00, 't', '7'
  from quote q
  join supplier s on s.id = q.supplier_id and s.code = 'SUP-001'
  join rfq r on r.id = q.rfq_id and r.rfq_no = 'XJ2004'
  join rfq_item ri on ri.rfq_id = r.id
       and ri.material_id = (select id from material where code = 'MA-1011')
 where not exists (select 1 from quote_item x where x.quote_id = q.id and x.rfq_item_id = ri.id);


insert into quote_item (quote_id, rfq_item_id, unit_price, tax_rate, is_tax_included, delivery_days)
select q.id, ri.id, 3.4500, 13.00, 't', '5'
  from quote q
  join supplier s on s.id = q.supplier_id and s.code = 'SUP-002'
  join rfq r on r.id = q.rfq_id and r.rfq_no = 'XJ2004'
  join rfq_item ri on ri.rfq_id = r.id
       and ri.material_id = (select id from material where code = 'MA-1008')
 where not exists (select 1 from quote_item x where x.quote_id = q.id and x.rfq_item_id = ri.id);


insert into quote_item (quote_id, rfq_item_id, unit_price, tax_rate, is_tax_included, delivery_days)
select q.id, ri.id, 7.2000, 13.00, 't', '5'
  from quote q
  join supplier s on s.id = q.supplier_id and s.code = 'SUP-002'
  join rfq r on r.id = q.rfq_id and r.rfq_no = 'XJ2004'
  join rfq_item ri on ri.rfq_id = r.id
       and ri.material_id = (select id from material where code = 'MA-1011')
 where not exists (select 1 from quote_item x where x.quote_id = q.id and x.rfq_item_id = ri.id);


insert into quote_item (quote_id, rfq_item_id, unit_price, tax_rate, is_tax_included, delivery_days)
select q.id, ri.id, 3.3000, 13.00, 't', '10'
  from quote q
  join supplier s on s.id = q.supplier_id and s.code = 'SUP-003'
  join rfq r on r.id = q.rfq_id and r.rfq_no = 'XJ2004'
  join rfq_item ri on ri.rfq_id = r.id
       and ri.material_id = (select id from material where code = 'MA-1008')
 where not exists (select 1 from quote_item x where x.quote_id = q.id and x.rfq_item_id = ri.id);


insert into quote_item (quote_id, rfq_item_id, unit_price, tax_rate, is_tax_included, delivery_days)
select q.id, ri.id, 8.2000, 13.00, 't', '10'
  from quote q
  join supplier s on s.id = q.supplier_id and s.code = 'SUP-003'
  join rfq r on r.id = q.rfq_id and r.rfq_no = 'XJ2004'
  join rfq_item ri on ri.rfq_id = r.id
       and ri.material_id = (select id from material where code = 'MA-1011')
 where not exists (select 1 from quote_item x where x.quote_id = q.id and x.rfq_item_id = ri.id);


insert into quote_item (quote_id, rfq_item_id, unit_price, tax_rate, is_tax_included, delivery_days)
select q.id, ri.id, 680.0000, 13.00, 't', '7'
  from quote q
  join supplier s on s.id = q.supplier_id and s.code = 'SUP-001'
  join rfq r on r.id = q.rfq_id and r.rfq_no = 'XJ2005'
  join rfq_item ri on ri.rfq_id = r.id
       and ri.material_id = (select id from material where code = 'MA-1004')
 where not exists (select 1 from quote_item x where x.quote_id = q.id and x.rfq_item_id = ri.id);


insert into quote_item (quote_id, rfq_item_id, unit_price, tax_rate, is_tax_included, delivery_days)
select q.id, ri.id, 1450.0000, 13.00, 't', '7'
  from quote q
  join supplier s on s.id = q.supplier_id and s.code = 'SUP-001'
  join rfq r on r.id = q.rfq_id and r.rfq_no = 'XJ2005'
  join rfq_item ri on ri.rfq_id = r.id
       and ri.material_id = (select id from material where code = 'MA-1005')
 where not exists (select 1 from quote_item x where x.quote_id = q.id and x.rfq_item_id = ri.id);


insert into quote_item (quote_id, rfq_item_id, unit_price, tax_rate, is_tax_included, delivery_days)
select q.id, ri.id, 250.0000, 13.00, 't', '7'
  from quote q
  join supplier s on s.id = q.supplier_id and s.code = 'SUP-001'
  join rfq r on r.id = q.rfq_id and r.rfq_no = 'XJ2005'
  join rfq_item ri on ri.rfq_id = r.id
       and ri.material_id = (select id from material where code = 'MA-1006')
 where not exists (select 1 from quote_item x where x.quote_id = q.id and x.rfq_item_id = ri.id);


insert into quote_item (quote_id, rfq_item_id, unit_price, tax_rate, is_tax_included, delivery_days)
select q.id, ri.id, 610.0000, 13.00, 't', '5'
  from quote q
  join supplier s on s.id = q.supplier_id and s.code = 'SUP-002'
  join rfq r on r.id = q.rfq_id and r.rfq_no = 'XJ2005'
  join rfq_item ri on ri.rfq_id = r.id
       and ri.material_id = (select id from material where code = 'MA-1004')
 where not exists (select 1 from quote_item x where x.quote_id = q.id and x.rfq_item_id = ri.id);


insert into quote_item (quote_id, rfq_item_id, unit_price, tax_rate, is_tax_included, delivery_days)
select q.id, ri.id, 1520.0000, 13.00, 't', '5'
  from quote q
  join supplier s on s.id = q.supplier_id and s.code = 'SUP-002'
  join rfq r on r.id = q.rfq_id and r.rfq_no = 'XJ2005'
  join rfq_item ri on ri.rfq_id = r.id
       and ri.material_id = (select id from material where code = 'MA-1005')
 where not exists (select 1 from quote_item x where x.quote_id = q.id and x.rfq_item_id = ri.id);


insert into quote_item (quote_id, rfq_item_id, unit_price, tax_rate, is_tax_included, delivery_days)
select q.id, ri.id, 260.0000, 13.00, 't', '5'
  from quote q
  join supplier s on s.id = q.supplier_id and s.code = 'SUP-002'
  join rfq r on r.id = q.rfq_id and r.rfq_no = 'XJ2005'
  join rfq_item ri on ri.rfq_id = r.id
       and ri.material_id = (select id from material where code = 'MA-1006')
 where not exists (select 1 from quote_item x where x.quote_id = q.id and x.rfq_item_id = ri.id);


insert into quote_item (quote_id, rfq_item_id, unit_price, tax_rate, is_tax_included, delivery_days)
select q.id, ri.id, 700.0000, 13.00, 't', '10'
  from quote q
  join supplier s on s.id = q.supplier_id and s.code = 'SUP-003'
  join rfq r on r.id = q.rfq_id and r.rfq_no = 'XJ2005'
  join rfq_item ri on ri.rfq_id = r.id
       and ri.material_id = (select id from material where code = 'MA-1004')
 where not exists (select 1 from quote_item x where x.quote_id = q.id and x.rfq_item_id = ri.id);


insert into quote_item (quote_id, rfq_item_id, unit_price, tax_rate, is_tax_included, delivery_days)
select q.id, ri.id, 1390.0000, 13.00, 't', '10'
  from quote q
  join supplier s on s.id = q.supplier_id and s.code = 'SUP-003'
  join rfq r on r.id = q.rfq_id and r.rfq_no = 'XJ2005'
  join rfq_item ri on ri.rfq_id = r.id
       and ri.material_id = (select id from material where code = 'MA-1005')
 where not exists (select 1 from quote_item x where x.quote_id = q.id and x.rfq_item_id = ri.id);


insert into quote_item (quote_id, rfq_item_id, unit_price, tax_rate, is_tax_included, delivery_days)
select q.id, ri.id, 245.0000, 13.00, 't', '10'
  from quote q
  join supplier s on s.id = q.supplier_id and s.code = 'SUP-003'
  join rfq r on r.id = q.rfq_id and r.rfq_no = 'XJ2005'
  join rfq_item ri on ri.rfq_id = r.id
       and ri.material_id = (select id from material where code = 'MA-1006')
 where not exists (select 1 from quote_item x where x.quote_id = q.id and x.rfq_item_id = ri.id);


insert into quote_item (quote_id, rfq_item_id, unit_price, tax_rate, is_tax_included, delivery_days)
select q.id, ri.id, 6780.0000, 13.00, 't', '7'
  from quote q
  join supplier s on s.id = q.supplier_id and s.code = 'SUP-001'
  join rfq r on r.id = q.rfq_id and r.rfq_no = 'XJ2006'
  join rfq_item ri on ri.rfq_id = r.id
       and ri.material_id = (select id from material where code = 'MA-1003')
 where not exists (select 1 from quote_item x where x.quote_id = q.id and x.rfq_item_id = ri.id);


insert into quote_item (quote_id, rfq_item_id, unit_price, tax_rate, is_tax_included, delivery_days)
select q.id, ri.id, 675.0000, 13.00, 't', '7'
  from quote q
  join supplier s on s.id = q.supplier_id and s.code = 'SUP-001'
  join rfq r on r.id = q.rfq_id and r.rfq_no = 'XJ2006'
  join rfq_item ri on ri.rfq_id = r.id
       and ri.material_id = (select id from material where code = 'MA-1004')
 where not exists (select 1 from quote_item x where x.quote_id = q.id and x.rfq_item_id = ri.id);


insert into quote_item (quote_id, rfq_item_id, unit_price, tax_rate, is_tax_included, delivery_days)
select q.id, ri.id, 6600.0000, 13.00, 't', '10'
  from quote q
  join supplier s on s.id = q.supplier_id and s.code = 'SUP-002'
  join rfq r on r.id = q.rfq_id and r.rfq_no = 'XJ2006'
  join rfq_item ri on ri.rfq_id = r.id
       and ri.material_id = (select id from material where code = 'MA-1003')
 where not exists (select 1 from quote_item x where x.quote_id = q.id and x.rfq_item_id = ri.id);


insert into quote_item (quote_id, rfq_item_id, unit_price, tax_rate, is_tax_included, delivery_days)
select q.id, ri.id, 700.0000, 13.00, 't', '10'
  from quote q
  join supplier s on s.id = q.supplier_id and s.code = 'SUP-002'
  join rfq r on r.id = q.rfq_id and r.rfq_no = 'XJ2006'
  join rfq_item ri on ri.rfq_id = r.id
       and ri.material_id = (select id from material where code = 'MA-1004')
 where not exists (select 1 from quote_item x where x.quote_id = q.id and x.rfq_item_id = ri.id);


insert into quote_item (quote_id, rfq_item_id, unit_price, tax_rate, is_tax_included, delivery_days)
select q.id, ri.id, 6550.0000, 13.00, 't', '15'
  from quote q
  join supplier s on s.id = q.supplier_id and s.code = 'SUP-003'
  join rfq r on r.id = q.rfq_id and r.rfq_no = 'XJ2006'
  join rfq_item ri on ri.rfq_id = r.id
       and ri.material_id = (select id from material where code = 'MA-1003')
 where not exists (select 1 from quote_item x where x.quote_id = q.id and x.rfq_item_id = ri.id);


insert into quote_item (quote_id, rfq_item_id, unit_price, tax_rate, is_tax_included, delivery_days)
select q.id, ri.id, 690.0000, 13.00, 't', '15'
  from quote q
  join supplier s on s.id = q.supplier_id and s.code = 'SUP-003'
  join rfq r on r.id = q.rfq_id and r.rfq_no = 'XJ2006'
  join rfq_item ri on ri.rfq_id = r.id
       and ri.material_id = (select id from material where code = 'MA-1004')
 where not exists (select 1 from quote_item x where x.quote_id = q.id and x.rfq_item_id = ri.id);


-- 八、采购订单（DD3001 已在 init.sql，这里补 DD3002 / DD3003）

insert into purchase_order (order_no, rfq_id, supplier_id, supplier_name, status, total_amount, tax_amount, expected_date, created_by)
select 'DD3002', (select id from rfq where rfq_no = 'XJ2004'), s.id, '天津恒信办公设备有限公司', 'DRAFT', 1015.00, 116.77, '2026-12-22', u.id
  from supplier s, sys_user u
 where s.code = 'SUP-001' and u.username = 'admin'
   and not exists (select 1 from purchase_order o where o.order_no = 'DD3002');


insert into purchase_order (order_no, rfq_id, supplier_id, supplier_name, status, total_amount, tax_amount, expected_date, created_by)
select 'DD3003', (select id from rfq where rfq_no = 'XJ2005'), s.id, '北京云启科技有限公司', 'DRAFT', 3870.00, 445.22, '2026-12-25', u.id
  from supplier s, sys_user u
 where s.code = 'SUP-002' and u.username = 'buyer01'
   and not exists (select 1 from purchase_order o where o.order_no = 'DD3003');


-- 九、订单明细

insert into purchase_order_item (order_id, material_id, material_name, spec, unit, quantity, received_qty, unit_price, tax_rate)
select o.id, m.id, '打包纸箱', '5层 60×40×40', '个', 200.000, 0.000, 3.2000, 13.00
  from purchase_order o, material m
 where o.order_no = 'DD3002' and m.code = 'MA-1008'
   and not exists (select 1 from purchase_order_item x where x.order_id = o.id and x.material_id = m.id);


insert into purchase_order_item (order_id, material_id, material_name, spec, unit, quantity, received_qty, unit_price, tax_rate)
select o.id, m.id, '封箱胶带', '透明 48mm×100m', '卷', 50.000, 0.000, 7.5000, 13.00
  from purchase_order o, material m
 where o.order_no = 'DD3002' and m.code = 'MA-1011'
   and not exists (select 1 from purchase_order_item x where x.order_id = o.id and x.material_id = m.id);


insert into purchase_order_item (order_id, material_id, material_name, spec, unit, quantity, received_qty, unit_price, tax_rate)
select o.id, m.id, '显示器', '27寸 2K IPS', '台', 3.000, 0.000, 610.0000, 13.00
  from purchase_order o, material m
 where o.order_no = 'DD3003' and m.code = 'MA-1004'
   and not exists (select 1 from purchase_order_item x where x.order_id = o.id and x.material_id = m.id);


insert into purchase_order_item (order_id, material_id, material_name, spec, unit, quantity, received_qty, unit_price, tax_rate)
select o.id, m.id, '激光打印机', 'HP M405dn 黑白', '台', 1.000, 0.000, 1520.0000, 13.00
  from purchase_order o, material m
 where o.order_no = 'DD3003' and m.code = 'MA-1005'
   and not exists (select 1 from purchase_order_item x where x.order_id = o.id and x.material_id = m.id);


insert into purchase_order_item (order_id, material_id, material_name, spec, unit, quantity, received_qty, unit_price, tax_rate)
select o.id, m.id, '扫码枪', '霍尼韦尔 1470G 有线', '把', 2.000, 0.000, 260.0000, 13.00
  from purchase_order o, material m
 where o.order_no = 'DD3003' and m.code = 'MA-1006'
   and not exists (select 1 from purchase_order_item x where x.order_id = o.id and x.material_id = m.id);


-- 十、单号序列推到当前最大号，避免下一张单撞号
update doc_sequence set current_no = greatest(current_no, 1010) where biz_type = 'DEMAND';
update doc_sequence set current_no = greatest(current_no, 2006) where biz_type = 'RFQ';
update doc_sequence set current_no = greatest(current_no, 3003) where biz_type = 'PO';

commit;

-- 自检：应为 8 张需求单 / 6 张询价单 / 18 条报价 / 39 条报价明细 / 3 张订单
select (select count(*) from purchase_demand) demand,
       (select count(*) from rfq) rfq,
       (select count(*) from quote) quote,
       (select count(*) from quote_item) quote_item,
       (select count(*) from purchase_order) po;
