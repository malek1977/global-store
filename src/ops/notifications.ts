/* =====================================================================
 *  GLOBAL STORE — Operational notifications
 *  Auto-generates notifications from live data (stock, dues, repairs...).
 * ===================================================================== */
import { q, one, getDB, tx, type Row } from '../db/db';
import { round2 } from '../lib/format';

export type NotifSeverity = 'info' | 'warn' | 'critical';
export type NotifKind = 'stock' | 'receivable' | 'payable' | 'repair' | 'system' | 'ai';

export interface NotifInput {
  dedupe_key: string;
  kind: NotifKind;
  severity: NotifSeverity;
  module: string;
  title_ar: string;
  title_en: string;
  body_ar: string;
  body_en: string;
  link?: string;
  entity_type?: string;
  entity_id?: number | null;
  roles?: string; // '*' or csv like 'admin,manager,accountant'
}

function nowIso() { return new Date().toISOString().slice(0, 19).replace('T', ' '); }
function daysBetween(dateStr: string) {
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return 0;
  return Math.floor((Date.now() - d.getTime()) / 86400000);
}

const MANAGED_PREFIXES = ['stock:', 'receivable:', 'payable:', 'repair:', 'customer:'];

export function buildNotifications(): NotifInput[] {
  const out: NotifInput[] = [];

  /* ----------------------------- STOCK / ITEMS ----------------------------- */
  const products = q<Row>(`SELECT p.id,p.sku,p.name_ar,p.name_en,p.qty,p.reorder_level,p.cost_price,p.is_service,p.is_active,
      c.name_ar AS cat_ar,c.name_en AS cat_en
    FROM products p LEFT JOIN categories c ON c.id=p.category_id
    WHERE p.is_active=1 AND p.is_service=0`);

  for (const p of products) {
    const qty = Number(p.qty || 0);
    const reorder = Number(p.reorder_level || 0);
    if (qty <= 0) {
      out.push({
        dedupe_key: `stock:out:${p.id}`,
        kind: 'stock', severity: 'critical', module: 'inventory',
        title_ar: `نفاد المخزون: ${p.name_ar}`,
        title_en: `Out of stock: ${p.name_en}`,
        body_ar: `الصنف ${p.sku} نفد من المخزون (الكمية 0). حد إعادة الطلب ${reorder}.`,
        body_en: `Item ${p.sku} is out of stock (qty 0). Reorder level is ${reorder}.`,
        link: '/app/inventory', entity_type: 'product', entity_id: p.id,
        roles: 'admin,manager,sales',
      });
    } else if (qty <= reorder) {
      out.push({
        dedupe_key: `stock:low:${p.id}`,
        kind: 'stock', severity: 'warn', module: 'inventory',
        title_ar: `مخزون منخفض: ${p.name_ar}`,
        title_en: `Low stock: ${p.name_en}`,
        body_ar: `الصنف ${p.sku} وصل إلى ${qty} (حد إعادة الطلب ${reorder}).`,
        body_en: `Item ${p.sku} is at ${qty} (reorder level ${reorder}).`,
        link: '/app/inventory', entity_type: 'product', entity_id: p.id,
        roles: 'admin,manager,sales',
      });
    }
  }

  /* ----------------------------- STAGNANT STOCK ----------------------------- */
  const stagnant = q<Row>(`SELECT p.id,p.sku,p.name_ar,p.name_en,p.qty,p.cost_price,
      MAX(so.placed_at) AS last_sale,
      CAST(julianday('now') - julianday(COALESCE(MAX(so.placed_at), p.created_at)) AS INTEGER) AS idle_days
    FROM products p
    LEFT JOIN sales_items si ON si.product_id=p.id
    LEFT JOIN sales_orders so ON so.id=si.order_id AND so.status <> 'cancelled'
    WHERE p.is_active=1 AND p.is_service=0 AND p.qty > 0
    GROUP BY p.id
    HAVING idle_days >= 60
    ORDER BY (p.qty*p.cost_price) DESC LIMIT 20`);
  for (const p of stagnant) {
    const value = round2(Number(p.qty || 0) * Number(p.cost_price || 0));
    const idle = Number(p.idle_days || 0);
    out.push({
      dedupe_key: `stock:stagnant:${p.id}`,
      kind: 'stock', severity: idle >= 120 ? 'warn' : 'info', module: 'inventory',
      title_ar: `صنف راكد: ${p.name_ar}`,
      title_en: `Stagnant item: ${p.name_en}`,
      body_ar: `الصنف ${p.sku} بدون مبيعات منذ ${idle} يوم. الكمية ${p.qty} بقيمة تقريبية ${value.toLocaleString('en-US')} ر.ي.`,
      body_en: `Item ${p.sku} has no sales for ${idle} days. Qty ${p.qty}, approx value ${value.toLocaleString('en-US')} YER.`,
      link: '/app/inventory', entity_type: 'product', entity_id: p.id,
      roles: 'admin,manager',
    });
  }

  /* ----------------------------- RECEIVABLES (CUSTOMERS) ----------------------------- */
  const overdueSales = q<Row>(`SELECT so.id, so.order_no, so.total, so.paid, so.placed_at, so.ship_name, so.status,
      p.name AS partner_name, p.phone AS partner_phone,
      (so.total - so.paid) AS due,
      CAST(julianday('now') - julianday(so.placed_at) AS INTEGER) AS age_days
    FROM sales_orders so
    LEFT JOIN partners p ON p.id = so.partner_id
    WHERE so.status <> 'cancelled' AND (so.total - so.paid) > 0.01
    ORDER BY age_days DESC LIMIT 50`);
  for (const o of overdueSales) {
    const due = round2(Number(o.due || 0));
    const age = Number(o.age_days || 0);
    const name = o.partner_name || o.ship_name || (o.order_no);
    const sev: NotifSeverity = age >= 60 ? 'critical' : age >= 14 ? 'warn' : 'info';
    out.push({
      dedupe_key: `receivable:sale:${o.id}`,
      kind: 'receivable', severity: sev, module: 'accounting',
      title_ar: `مستحق على عميل: ${name}`,
      title_en: `Customer due: ${name}`,
      body_ar: `فاتورة ${o.order_no} عليها متبقي ${due.toLocaleString('en-US')} ر.ي منذ ${age} يوم.`,
      body_en: `Invoice ${o.order_no} has outstanding ${due.toLocaleString('en-US')} YER, aged ${age} days.`,
      link: '/app/accounting/invoices', entity_type: 'sales_order', entity_id: o.id,
      roles: 'admin,manager,accountant,sales',
    });
  }

  /* ----------------------------- OVER CREDIT LIMIT ----------------------------- */
  const overLimit = q<Row>(`SELECT id,name,phone,balance,credit_limit FROM partners
    WHERE is_active=1 AND credit_limit > 0 AND balance > credit_limit ORDER BY (balance-credit_limit) DESC LIMIT 20`);
  for (const p of overLimit) {
    const over = round2(Number(p.balance || 0) - Number(p.credit_limit || 0));
    out.push({
      dedupe_key: `customer:overlimit:${p.id}`,
      kind: 'receivable', severity: 'warn', module: 'partners',
      title_ar: `تجاوز حد الائتمان: ${p.name}`,
      title_en: `Credit limit exceeded: ${p.name}`,
      body_ar: `العميل تجاوز الحد الائتماني بمبلغ ${over.toLocaleString('en-US')} ر.ي (الرصيد ${Number(p.balance||0).toLocaleString('en-US')} / الحد ${Number(p.credit_limit||0).toLocaleString('en-US')}).`,
      body_en: `Customer exceeded credit limit by ${over.toLocaleString('en-US')} YER (balance ${Number(p.balance||0).toLocaleString('en-US')} / limit ${Number(p.credit_limit||0).toLocaleString('en-US')}).`,
      link: '/app/partners', entity_type: 'partner', entity_id: p.id,
      roles: 'admin,manager,accountant,sales',
    });
  }

  /* ----------------------------- PAYABLES (SUPPLIERS) ----------------------------- */
  const payables = q<Row>(`SELECT po.id, po.order_no, po.total, po.paid, po.due_date, po.ordered_at, po.status,
      p.name AS supplier_name,
      (po.total - po.paid) AS due
    FROM purchase_orders po
    LEFT JOIN partners p ON p.id = po.partner_id
    WHERE po.status <> 'cancelled' AND (po.total - po.paid) > 0.01
    ORDER BY po.due_date ASC LIMIT 50`);
  for (const o of payables) {
    const due = round2(Number(o.due || 0));
    const dueDate = o.due_date ? String(o.due_date) : null;
    let sev: NotifSeverity = 'info';
    let ageLabelAr = '';
    let ageLabelEn = '';
    if (dueDate) {
      const daysToDue = Math.floor((new Date(dueDate).getTime() - Date.now()) / 86400000);
      if (daysToDue < 0) { sev = 'critical'; ageLabelAr = `متأخر ${Math.abs(daysToDue)} يوم`; ageLabelEn = `overdue by ${Math.abs(daysToDue)} days`; }
      else if (daysToDue <= 3) { sev = 'warn'; ageLabelAr = `مستحق خلال ${daysToDue} يوم`; ageLabelEn = `due in ${daysToDue} days`; }
      else { sev = 'info'; ageLabelAr = `تاريخ الاستحقاق ${dueDate}`; ageLabelEn = `due on ${dueDate}`; }
    } else {
      const age = daysBetween(o.ordered_at || nowIso());
      sev = age >= 30 ? 'warn' : 'info';
      ageLabelAr = `منذ ${age} يوم`;
      ageLabelEn = `aged ${age} days`;
    }
    out.push({
      dedupe_key: `payable:po:${o.id}`,
      kind: 'payable', severity: sev, module: 'purchases',
      title_ar: `مستحق لمورد: ${o.supplier_name || o.order_no}`,
      title_en: `Supplier payable: ${o.supplier_name || o.order_no}`,
      body_ar: `أمر الشراء ${o.order_no} عليه متبقي ${due.toLocaleString('en-US')} ر.ي (${ageLabelAr}).`,
      body_en: `Purchase ${o.order_no} has outstanding ${due.toLocaleString('en-US')} YER (${ageLabelEn}).`,
      link: '/app/purchases', entity_type: 'purchase_order', entity_id: o.id,
      roles: 'admin,manager,accountant',
    });
  }

  /* ----------------------------- REPAIRS / MAINTENANCE ----------------------------- */
  const repairs = q<Row>(`SELECT id,ticket_no,customer_name,device_brand,device_model,status,priority,promised_at,created_at,updated_at
    FROM repair_tickets WHERE status NOT IN ('delivered','cancelled') ORDER BY id DESC LIMIT 100`);
  for (const tkt of repairs) {
    const name = `${tkt.device_brand || ''} ${tkt.device_model || ''}`.trim() || tkt.ticket_no;
    if (tkt.promised_at) {
      const daysLate = Math.floor((Date.now() - new Date(tkt.promised_at).getTime()) / 86400000);
      if (daysLate > 0 && !['completed','delivered','cancelled'].includes(String(tkt.status))) {
        out.push({
          dedupe_key: `repair:late:${tkt.id}`,
          kind: 'repair', severity: daysLate >= 3 ? 'critical' : 'warn', module: 'repairs',
          title_ar: `تأخر صيانة: ${tkt.ticket_no}`,
          title_en: `Repair delayed: ${tkt.ticket_no}`,
          body_ar: `تذكرة ${tkt.ticket_no} (${name} - ${tkt.customer_name}) متأخرة ${daysLate} يوم عن موعد التسليم.`,
          body_en: `Ticket ${tkt.ticket_no} (${name} - ${tkt.customer_name}) is ${daysLate} day(s) past promised date.`,
          link: '/app/repairs', entity_type: 'repair_ticket', entity_id: tkt.id,
          roles: 'admin,manager,technician,sales',
        });
      }
    }
    if (tkt.status === 'completed') {
      out.push({
        dedupe_key: `repair:ready:${tkt.id}`,
        kind: 'repair', severity: 'info', module: 'repairs',
        title_ar: `جاهز للتسليم: ${tkt.ticket_no}`,
        title_en: `Ready for delivery: ${tkt.ticket_no}`,
        body_ar: `تذكرة ${tkt.ticket_no} (${name} - ${tkt.customer_name}) مكتملة وبانتظار التسليم للعميل.`,
        body_en: `Ticket ${tkt.ticket_no} (${name} - ${tkt.customer_name}) is completed and awaiting customer pickup.`,
        link: '/app/repairs', entity_type: 'repair_ticket', entity_id: tkt.id,
        roles: 'admin,manager,technician,sales',
      });
    }
    if (tkt.status === 'awaiting_parts') {
      const age = daysBetween(tkt.updated_at || tkt.created_at || nowIso());
      if (age >= 2) {
        out.push({
          dedupe_key: `repair:parts:${tkt.id}`,
          kind: 'repair', severity: age >= 7 ? 'warn' : 'info', module: 'repairs',
          title_ar: `بانتظار قطع غيار: ${tkt.ticket_no}`,
          title_en: `Awaiting parts: ${tkt.ticket_no}`,
          body_ar: `تذكرة ${tkt.ticket_no} (${name}) بانتظار قطع الغيار منذ ${age} يوم.`,
          body_en: `Ticket ${tkt.ticket_no} (${name}) has been awaiting parts for ${age} days.`,
          link: '/app/repairs', entity_type: 'repair_ticket', entity_id: tkt.id,
          roles: 'admin,manager,technician',
        });
      }
    }
  }

  return out;
}

export function refreshNotifications(): number {
  const desired = buildNotifications();
  const desiredKeys = new Set(desired.map((n) => n.dedupe_key));
  const now = nowIso();
  tx(() => {
    const db = getDB();
    // upsert
    for (const n of desired) {
      const existing = q<Row>('SELECT id FROM notifications WHERE dedupe_key=? LIMIT 1', [n.dedupe_key])[0];
      if (existing) {
        db.run(`UPDATE notifications SET kind=?,severity=?,module=?,title_ar=?,title_en=?,body_ar=?,body_en=?,link=?,entity_type=?,entity_id=?,roles=?,updated_at=? WHERE id=?`,
          [n.kind, n.severity, n.module, n.title_ar, n.title_en, n.body_ar, n.body_en, n.link ?? null, n.entity_type ?? null, n.entity_id ?? null, n.roles ?? '*', now, existing.id]);
      } else {
        db.run(`INSERT INTO notifications (dedupe_key,kind,severity,module,title_ar,title_en,body_ar,body_en,link,entity_type,entity_id,roles,created_at,updated_at)
          VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
          [n.dedupe_key, n.kind, n.severity, n.module, n.title_ar, n.title_en, n.body_ar, n.body_en, n.link ?? null, n.entity_type ?? null, n.entity_id ?? null, n.roles ?? '*', now, now]);
      }
    }
    // remove stale managed notifications
    const existing = q<Row>('SELECT id,dedupe_key FROM notifications');
    for (const row of existing) {
      const k = String(row.dedupe_key || '');
      const managed = MANAGED_PREFIXES.some((p) => k.startsWith(p));
      if (managed && !desiredKeys.has(k)) {
        db.run('DELETE FROM notification_reads WHERE notification_id=?', [row.id]);
        db.run('DELETE FROM notifications WHERE id=?', [row.id]);
      }
    }
  });
  return desired.length;
}

export function canSeeNotification(rolesCsv: string | null | undefined, role: string | undefined): boolean {
  if (!role) return false;
  if (role === 'admin') return true;
  const r = (rolesCsv || '*').trim();
  if (!r || r === '*') return true;
  return r.split(',').map((s) => s.trim()).filter(Boolean).includes(role);
}

export function listNotificationsForRole(role: string | undefined, limit = 200): Row[] {
  const rows = q<Row>(`SELECT * FROM notifications ORDER BY CASE severity WHEN 'critical' THEN 0 WHEN 'warn' THEN 1 ELSE 2 END, datetime(updated_at) DESC, id DESC LIMIT ?`, [limit]);
  return rows.filter((n) => canSeeNotification(n.roles, role));
}

export function unreadCountForUser(userId: number, role: string | undefined): number {
  const rows = listNotificationsForRole(role, 500);
  if (!rows.length) return 0;
  const ids = rows.map((r) => r.id);
  const ph = ids.map(() => '?').join(',');
  const read = q<Row>(`SELECT notification_id FROM notification_reads WHERE user_id=? AND notification_id IN (${ph})`, [userId, ...ids]);
  const readSet = new Set(read.map((r) => Number(r.notification_id)));
  return rows.filter((r) => !readSet.has(Number(r.id))).length;
}

export function markNotificationRead(notificationId: number, userId: number) {
  tx(() => {
    getDB().run('INSERT OR IGNORE INTO notification_reads (notification_id,user_id,read_at) VALUES (?,?,?)', [notificationId, userId, nowIso()]);
  });
}

export function markAllNotificationsRead(userId: number, role: string | undefined) {
  const rows = listNotificationsForRole(role, 1000);
  if (!rows.length) return;
  tx(() => {
    const db = getDB();
    const now = nowIso();
    for (const r of rows) db.run('INSERT OR IGNORE INTO notification_reads (notification_id,user_id,read_at) VALUES (?,?,?)', [r.id, userId, now]);
  });
}

export function isNotificationRead(notificationId: number, userId: number): boolean {
  return !!one<Row>('SELECT 1 AS v FROM notification_reads WHERE notification_id=? AND user_id=? LIMIT 1', [notificationId, userId]);
}
