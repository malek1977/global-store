/* =====================================================================
 *  Administration — inventory / item management (products, stock, valuation)
 * ===================================================================== */
import { useEffect, useMemo, useState } from 'react';
import {
  Package, Boxes, ArrowDownToLine, ArrowUpFromLine, AlertTriangle, Plus, Minus,
  Search as SearchIcon, Wrench, ArrowRightLeft, Layers, Pencil, Copy, Eye, EyeOff,
  Image as ImageIcon, Barcode, Save, X, Tag, Smartphone,
} from 'lucide-react';
import { useI18n } from '../../i18n';
import { useQuery, useAuth } from '../../app/state';
import { q, one, update, insert, remove, type Row } from '../../db/db';
import {
  Badge, Button, Card, EmptyState, Field, Input, Modal, SectionTitle, Select,
  StatCard, Tabs, Textarea, useToast,
} from '../../ui/primitives';
import { money, num, fmtDateTime, downloadBlob } from '../../lib/format';
import { lowStock, stockValuation, adjustStock, inventoryTurnover } from '../../ops/commerce';
import { restockSuggestions } from '../../ai/engine';

type ProductForm = {
  sku: string; barcode: string; name_ar: string; name_en: string;
  desc_ar: string; desc_en: string; category_id: string; brand_id: string;
  unit: string; cost_price: string; retail_price: string; wholesale_price: string;
  vat_rate: string; qty: string; reorder_level: string; warranty_months: string;
  condition: string; is_service: number; image: string; is_active: number;
};

const EMPTY: ProductForm = {
  sku: '', barcode: '', name_ar: '', name_en: '', desc_ar: '', desc_en: '',
  category_id: '', brand_id: '', unit: 'piece', cost_price: '0', retail_price: '0',
  wholesale_price: '0', vat_rate: '0.15', qty: '0', reorder_level: '5',
  warranty_months: '12', condition: 'new', is_service: 0, image: '', is_active: 1,
};

function toForm(p?: Row | null): ProductForm {
  if (!p) return { ...EMPTY };
  return {
    sku: p.sku ?? '', barcode: p.barcode ?? '', name_ar: p.name_ar ?? '', name_en: p.name_en ?? '',
    desc_ar: p.desc_ar ?? '', desc_en: p.desc_en ?? '', category_id: p.category_id ? String(p.category_id) : '',
    brand_id: p.brand_id ? String(p.brand_id) : '', unit: p.unit ?? 'piece',
    cost_price: String(p.cost_price ?? 0), retail_price: String(p.retail_price ?? 0),
    wholesale_price: String(p.wholesale_price ?? 0), vat_rate: String(p.vat_rate ?? 0.15),
    qty: String(p.qty ?? 0), reorder_level: String(p.reorder_level ?? 5),
    warranty_months: String(p.warranty_months ?? 12), condition: p.condition ?? 'new',
    is_service: p.is_service ? 1 : 0, image: p.image ?? '', is_active: p.is_active ? 1 : 0,
  };
}

export default function Inventory() {
  const { t, lang } = useI18n();
  const { can, user } = useAuth();
  const toast = useToast();
  const [tab, setTab] = useState('items');
  const [search, setSearch] = useState('');
  const [cat, setCat] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('active');
  const [edit, setEdit] = useState<Row | null | 'new'>(null);
  const [adjust, setAdjust] = useState<Row | null>(null);

  const cats = useQuery(() => q<Row>('SELECT * FROM categories ORDER BY sort'), []);
  const brands = useQuery(() => q<Row>('SELECT * FROM brands ORDER BY name_en'), []);
  const low = useQuery(() => lowStock(), [tab]);
  const valuation = useQuery(() => stockValuation(), [tab]);
  const turnover = useQuery(() => inventoryTurnover(90), [tab]);
  const restock = useQuery(() => restockSuggestions(), [tab]);

  const products = useQuery(() => {
    const where = ['1=1'];
    const params: any[] = [];
    if (statusFilter === 'active') where.push('p.is_active=1');
    if (statusFilter === 'inactive') where.push('p.is_active=0');
    if (cat) { where.push('c.slug=?'); params.push(cat); }
    if (search) {
      where.push('(p.name_ar LIKE ? OR p.name_en LIKE ? OR p.sku LIKE ? OR IFNULL(p.barcode,\'\') LIKE ?)');
      params.push(`%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`);
    }
    return q<Row>(
      `SELECT p.*, c.name_ar AS cat_ar, c.name_en AS cat_en, c.slug AS cat_slug, b.name_ar AS brand_ar, b.name_en AS brand_en
       FROM products p LEFT JOIN categories c ON c.id=p.category_id LEFT JOIN brands b ON b.id=p.brand_id
       WHERE ${where.join(' AND ')} ORDER BY p.is_active DESC, p.id DESC`, params);
  }, [cat, search, statusFilter, tab, edit]);

  const moves = useQuery(() => q<Row>(
    `SELECT sm.*, p.sku, p.name_ar, p.name_en, w.name_ar AS wh_ar, w.name_en AS wh_en
     FROM stock_moves sm
     JOIN products p ON p.id=sm.product_id
     LEFT JOIN warehouses w ON w.id=sm.warehouse_id
     ORDER BY sm.id DESC LIMIT 100`), [tab]);

  const totalValue = products.filter((p) => p.is_active).reduce((s, p) => s + p.qty * p.cost_price, 0);
  const canWrite = can('admin.inventory.write');

  const tabs = [
    { id: 'items', label: lang === 'ar' ? 'الأصناف' : 'Items', count: products.length },
    { id: 'low', label: lang === 'ar' ? 'تحت الحد' : 'Low stock', count: low.length },
    { id: 'restock', label: lang === 'ar' ? 'اقتراحات إعادة الطلب' : 'Restock', count: restock.length },
    { id: 'valuation', label: lang === 'ar' ? 'تقييم المخزون' : 'Valuation' },
    { id: 'moves', label: lang === 'ar' ? 'حركات المخزون' : 'Movements' },
  ];

  function openNew() { setEdit('new'); }
  function openEdit(p: Row) { setEdit(p); }
  function duplicate(p: Row) {
    const copy = { ...p };
    delete copy.id; delete copy.created_at;
    copy.sku = p.sku + '-COPY';
    copy.name_ar = p.name_ar + ' (نسخة)';
    copy.name_en = p.name_en + ' (Copy)';
    copy.qty = 0;
    setEdit({ ...copy, __duplicate: true } as any);
  }
  function toggleActive(p: Row) {
    if (!canWrite) return;
    try {
      update('products', p.id, { is_active: p.is_active ? 0 : 1 });
      toast.push({ kind: 'success', title: p.is_active ? (lang === 'ar' ? 'تم تعطيل الصنف' : 'Item deactivated') : (lang === 'ar' ? 'تم تفعيل الصنف' : 'Item activated') });
      setTab((v) => v);
    } catch (e: any) { toast.push({ kind: 'danger', title: String(e.message || e) }); }
  }
  function exportCsv() {
    const header = ['sku','barcode','name_ar','name_en','category','brand','unit','cost_price','retail_price','wholesale_price','vat_rate','qty','reorder_level','warranty_months','condition','is_service','is_active','image'];
    const lines = products.map((p) => [p.sku,p.barcode||'',p.name_ar,p.name_en,(lang==='ar'?p.cat_ar:p.cat_en)||'',(lang==='ar'?p.brand_ar:p.brand_en)||'',p.unit,p.cost_price,p.retail_price,p.wholesale_price,p.vat_rate,p.qty,p.reorder_level,p.warranty_months,p.condition,p.is_service,p.is_active,p.image||'']
      .map((v) => `"${String(v ?? '').replace(/"/g,'""')}"`).join(','));
    downloadBlob([header.join(','), ...lines].join('\n'), `products-${new Date().toISOString().slice(0,10)}.csv`, 'text/csv;charset=utf-8;');
  }

  return (
    <div className="space-y-5">
      <div className="stat-grid">
        <StatCard label={t('adm.products')} value={num(products.length, lang)} icon={<Package size={19} />} tone="brand"
          sub={`${num(products.reduce((s, p) => s + Number(p.qty||0), 0), lang)} ${lang === 'ar' ? 'وحدة' : 'units'}`} />
        <StatCard label={t('adm.valuation')} value={money(totalValue, 'YER', lang)} icon={<Boxes size={19} />} tone="good" />
        <StatCard label={lang === 'ar' ? 'تحت حد الطلب' : 'Below reorder'} value={num(low.length, lang)} icon={<AlertTriangle size={19} />} tone="bad" />
        <StatCard label={lang === 'ar' ? 'دوران المخزون' : 'Inventory turns'} value={`${turnover.turns}×`} icon={<ArrowRightLeft size={19} />} tone="info"
          sub={lang === 'ar' ? 'خلال 90 يوم' : 'last 90 days'} />
      </div>

      <Card>
        <div className="mb-5 flex flex-wrap items-center gap-3">
          <Tabs tabs={tabs} value={tab} onChange={setTab} />
          {tab === 'items' && (
            <div className="ms-auto flex flex-wrap gap-2">
              <div className="w-56"><Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={`${t('c.search')}… (SKU/باركود/اسم)`} /></div>
              <div className="w-40">
                <Select value={cat} onChange={(e) => setCat(e.target.value)}>
                  <option value="">{t('c.all')}</option>
                  {cats.map((c) => <option key={c.id} value={c.slug}>{lang === 'ar' ? c.name_ar : c.name_en}</option>)}
                </Select>
              </div>
              <div className="w-36">
                <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as any)}>
                  <option value="active">{lang === 'ar' ? 'النشطة' : 'Active'}</option>
                  <option value="inactive">{lang === 'ar' ? 'المعطّلة' : 'Inactive'}</option>
                  <option value="all">{t('c.all')}</option>
                </Select>
              </div>
              <Button variant="outline" onClick={exportCsv}>{lang === 'ar' ? 'تصدير CSV' : 'Export CSV'}</Button>
              {canWrite && <Button icon={<Plus size={15} />} onClick={openNew}>{lang === 'ar' ? 'صنف جديد' : 'New item'}</Button>}
            </div>
          )}
        </div>

        {tab === 'items' && (
          products.length === 0 ? <EmptyState icon={<Package size={24} />} title={lang === 'ar' ? 'لا توجد أصناف' : 'No items'} body={lang === 'ar' ? 'أضف صنفاً جديداً أو غيّر الفلتر.' : 'Add a new item or change filters.'} /> : (
            <div className="overflow-auto">
              <table className="data-table min-w-[1180px]">
                <thead><tr>
                  <th>{lang === 'ar' ? 'الصنف' : 'Item'}</th><th>SKU / Barcode</th><th>{t('prod.category')}</th>
                  <th className="text-end">{t('adm.onHand')}</th><th className="text-end">{t('adm.reorderAt')}</th>
                  <th className="text-end">{t('adm.cost')}</th><th className="text-end">{t('adm.retail')}</th>
                  <th className="text-end">{t('c.total')}</th><th>{t('c.status')}</th><th>{t('c.actions')}</th>
                </tr></thead>
                <tbody>
                  {products.slice(0, 300).map((p) => (
                    <tr key={String(p.id) + String(p.is_active)} className={!p.is_active ? 'opacity-60' : ''}>
                      <td>
                        <div className="flex items-center gap-3">
                          <div className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-lg bg-ink-100 dark:bg-white/10">
                            {p.image ? <img src={p.image} alt="" className="h-full w-full object-cover" loading="lazy" onError={(e)=>{(e.currentTarget as HTMLImageElement).style.display='none';}} /> : <Smartphone size={16} className="text-ink-400" />}
                          </div>
                          <div className="min-w-0">
                            <p className="max-w-[220px] truncate font-semibold">{lang === 'ar' ? p.name_ar : p.name_en}</p>
                            <p className="text-[10px] text-ink-400">{(lang === 'ar' ? p.brand_ar : p.brand_en) || (p.is_service ? (lang==='ar'?'خدمة':'Service') : (lang==='ar'?'بدون علامة':'No brand'))}</p>
                          </div>
                        </div>
                      </td>
                      <td className="text-xs"><div className="num">{p.sku}</div>{p.barcode && <div className="text-[10px] text-ink-400">{p.barcode}</div>}</td>
                      <td className="text-xs">{lang === 'ar' ? p.cat_ar : p.cat_en}</td>
                      <td className="text-end"><span className={`num font-bold ${p.is_service ? 'text-ink-400' : p.qty <= 0 ? 'text-red-500' : p.qty <= p.reorder_level ? 'text-amber-500' : ''}`}>{p.is_service ? '—' : num(p.qty, lang)}</span></td>
                      <td className="num text-end text-xs text-ink-500">{p.is_service ? '—' : num(p.reorder_level, lang)}</td>
                      <td className="num text-end text-xs">{money(p.cost_price, 'YER', lang)}</td>
                      <td className="num text-end text-xs">{money(p.retail_price, 'YER', lang)}</td>
                      <td className="num text-end text-xs font-semibold">{money(p.qty * p.cost_price, 'YER', lang)}</td>
                      <td><Badge tone={p.is_active ? 'good' : 'muted'}>{p.is_active ? (lang==='ar'?'نشط':'Active') : (lang==='ar'?'معطّل':'Inactive')}</Badge></td>
                      <td>
                        <div className="flex gap-1.5">
                          {canWrite && <Button variant="ghost" size="sm" icon={<Pencil size={13} />} onClick={() => openEdit(p)}>{lang === 'ar' ? 'تعديل' : 'Edit'}</Button>}
                          {canWrite && <Button variant="ghost" size="sm" icon={<Copy size={13} />} onClick={() => duplicate(p)}>{lang === 'ar' ? 'نسخ' : 'Copy'}</Button>}
                          {canWrite && !p.is_service && <Button variant="ghost" size="sm" icon={<ArrowRightLeft size={13} />} onClick={() => setAdjust(p)}>{lang === 'ar' ? 'كمية' : 'Qty'}</Button>}
                          {canWrite && <Button variant="ghost" size="sm" icon={p.is_active ? <EyeOff size={13} /> : <Eye size={13} />} onClick={() => toggleActive(p)}>{p.is_active ? (lang==='ar'?'تعطيل':'Disable') : (lang==='ar'?'تفعيل':'Enable')}</Button>}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        )}

        {tab === 'low' && (
          low.length === 0 ? <EmptyState icon={<Boxes size={24} />} title={lang === 'ar' ? 'لا توجد نواقص' : 'No low stock'} body={lang === 'ar' ? 'كل الأصناف فوق حد إعادة الطلب.' : 'All items are above reorder level.'} /> : (
            <div className="overflow-auto">
              <table className="data-table">
                <thead><tr>
                  <th>{lang === 'ar' ? 'الصنف' : 'Item'}</th><th>SKU</th><th className="text-end">{t('adm.onHand')}</th>
                  <th className="text-end">{t('adm.reorderAt')}</th><th className="text-end">{lang==='ar'?'النقص':'Shortage'}</th>
                  <th className="text-end">{t('adm.cost')}</th><th>{t('c.actions')}</th>
                </tr></thead>
                <tbody>
                  {low.map((p) => (
                    <tr key={p.id}>
                      <td className="max-w-[260px] truncate font-semibold">{lang === 'ar' ? p.name_ar : p.name_en}</td>
                      <td className="num text-xs">{p.sku}</td>
                      <td className="text-end"><Badge tone={p.qty <= 0 ? 'bad' : 'warn'}>{num(p.qty, lang)}</Badge></td>
                      <td className="num text-end text-xs">{num(p.reorder_level, lang)}</td>
                      <td className="num text-end text-xs font-bold text-red-500">{num(Math.max(0, (p.reorder_level||0) - (p.qty||0)), lang)}</td>
                      <td className="num text-end text-xs">{money(p.cost_price, 'YER', lang)}</td>
                      <td>{canWrite && <Button variant="ghost" size="sm" icon={<ArrowRightLeft size={13} />} onClick={() => setAdjust(p)}>{lang === 'ar' ? 'تعديل الكمية' : 'Adjust qty'}</Button>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        )}

        {tab === 'restock' && (
          restock.length === 0 ? <EmptyState icon={<Boxes size={24} />} title={lang === 'ar' ? 'لا توجد اقتراحات' : 'No suggestions'} /> : (
            <div className="overflow-auto">
              <table className="data-table">
                <thead><tr>
                  <th>{lang === 'ar' ? 'الصنف' : 'Item'}</th><th className="text-end">{lang === 'ar' ? 'الكمية الحالية' : 'On hand'}</th>
                  <th className="text-end">{lang === 'ar' ? 'المباع/30 يوم' : 'Sold / 30d'}</th><th className="text-end">{lang === 'ar' ? 'الكمية المقترحة' : 'Suggested qty'}</th>
                  <th>{t('c.actions')}</th>
                </tr></thead>
                <tbody>
                  {restock.map((r: any) => (
                    <tr key={r.id}>
                      <td><p className="font-semibold">{lang === 'ar' ? r.name_ar : r.name_en}</p><p className="text-[10px] text-ink-400">{r.sku}</p></td>
                      <td className="num text-end">{num(r.qty, lang)}</td>
                      <td className="num text-end">{num(r.sold30, lang)}</td>
                      <td className="num text-end font-bold text-brand-600">{num(r.suggested, lang)}</td>
                      <td>{canWrite && <Button variant="ghost" size="sm" icon={<ArrowRightLeft size={13} />} onClick={() => { const p = one<Row>('SELECT * FROM products WHERE id=?', [r.id]); if (p) setAdjust(p); }}>{lang === 'ar' ? 'توريد' : 'Restock'}</Button>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        )}

        {tab === 'valuation' && (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="rounded-xl bg-ink-50 p-4 dark:bg-white/[0.04]"><p className="text-xs text-ink-500">{lang === 'ar' ? 'قيمة المخزون (بالتكلفة)' : 'Stock value (cost)'}</p><p className="num mt-1 text-xl font-extrabold text-brand-600">{money(valuation.cost, 'YER', lang)}</p></div>
              <div className="rounded-xl bg-ink-50 p-4 dark:bg-white/[0.04]"><p className="text-xs text-ink-500">{lang === 'ar' ? 'قيمة المخزون (بالبيع)' : 'Stock value (retail)'}</p><p className="num mt-1 text-xl font-extrabold text-good-600">{money(valuation.retail, 'YER', lang)}</p></div>
              <div className="rounded-xl bg-ink-50 p-4 dark:bg-white/[0.04]"><p className="text-xs text-ink-500">{lang === 'ar' ? 'هامش الربح المتوقع' : 'Expected margin'}</p><p className="num mt-1 text-xl font-extrabold">{money(valuation.retail - valuation.cost, 'YER', lang)}</p></div>
            </div>
            <div className="overflow-auto">
              <table className="data-table">
                <thead><tr><th>{lang === 'ar' ? 'القسم' : 'Category'}</th><th className="text-end">{lang==='ar'?'عدد الأصناف':'Items'}</th><th className="text-end">{lang==='ar'?'الكمية':'Qty'}</th><th className="text-end">{lang==='ar'?'قيمة التكلفة':'Cost value'}</th><th className="text-end">{lang==='ar'?'قيمة البيع':'Retail value'}</th></tr></thead>
                <tbody>
                  {valuation.byCategory.map((r: any) => (
                    <tr key={r.id}><td className="font-medium">{lang==='ar'?r.name_ar:r.name_en}</td><td className="num text-end">{num(r.items, lang)}</td><td className="num text-end">{num(r.qty, lang)}</td><td className="num text-end">{money(r.cost, 'YER', lang)}</td><td className="num text-end">{money(r.retail, 'YER', lang)}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'moves' && (
          moves.length === 0 ? <EmptyState icon={<ArrowRightLeft size={24} />} title={lang === 'ar' ? 'لا توجد حركات' : 'No movements'} /> : (
            <div className="overflow-auto">
              <table className="data-table">
                <thead><tr>
                  <th>{t('c.date')}</th><th>{lang === 'ar' ? 'الصنف' : 'Item'}</th><th>{lang === 'ar' ? 'النوع' : 'Type'}</th>
                  <th className="text-end">{t('c.qty')}</th><th className="text-end">{lang==='ar'?'قبل':'Before'}</th><th className="text-end">{lang==='ar'?'بعد':'After'}</th>
                  <th>{lang==='ar'?'المرجع':'Ref'}</th><th>{t('c.notes')}</th>
                </tr></thead>
                <tbody>
                  {moves.map((m) => (
                    <tr key={m.id}>
                      <td className="num text-xs text-ink-500">{fmtDateTime(m.created_at, lang)}</td>
                      <td><p className="font-medium">{lang==='ar'?m.name_ar:m.name_en}</p><p className="text-[10px] text-ink-400">{m.sku}</p></td>
                      <td><Badge tone={m.qty > 0 ? 'good' : 'bad'}>{m.move_type}</Badge></td>
                      <td className={`num text-end font-bold ${m.qty > 0 ? 'text-good-600' : 'text-red-500'}`}>{m.qty > 0 ? '+' : ''}{num(m.qty, lang)}</td>
                      <td className="num text-end text-xs">{num(m.qty_before, lang)}</td>
                      <td className="num text-end text-xs">{num(m.qty_after, lang)}</td>
                      <td className="text-xs text-ink-500">{m.ref_type}{m.ref_id ? ` #${m.ref_id}` : ''}</td>
                      <td className="max-w-[200px] truncate text-xs text-ink-500">{m.note || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        )}
      </Card>

      <ProductModal
        open={edit !== null}
        initial={edit === 'new' ? null : (edit as Row)}
        categories={cats}
        brands={brands}
        onClose={() => setEdit(null)}
        onSaved={(msg) => { toast.push({ kind: 'success', title: msg }); setEdit(null); }}
      />

      <AdjustModal product={adjust} onClose={() => setAdjust(null)} onDone={(m) => { toast.push({ kind: 'success', title: t('c.success'), body: m }); setAdjust(null); }} />
    </div>
  );
}



function ProductModal({ open, initial, categories, brands, onClose, onSaved }: {
  open: boolean; initial: Row | null; categories: Row[]; brands: Row[]; onClose: () => void; onSaved: (msg: string) => void;
}) {
  const { lang } = useI18n();
  const { can } = useAuth();
  const isNew = !initial || !!(initial as any).__duplicate;
  const [f, setF] = useState<ProductForm>(() => toForm(initial));
  const [err, setErr] = useState<Record<string,string>>({});
  const [busy, setBusy] = useState(false);

  // reset when opening/changing item
  useMemo(() => { if (open) { setF(toForm(initial)); setErr({}); } }, [open, initial?.id, (initial as any)?.__duplicate]);

  const set = (k: keyof ProductForm, v: any) => setF((p) => ({ ...p, [k]: v }));
  const canWrite = can('admin.inventory.write');

  function validate() {
    const e: Record<string,string> = {};
    if (!f.name_ar.trim()) e.name_ar = lang==='ar'?'الاسم العربي مطلوب':'Arabic name is required';
    if (!f.name_en.trim()) e.name_en = lang==='ar'?'الاسم الإنجليزي مطلوب':'English name is required';
    if (!f.sku.trim()) e.sku = lang==='ar'?'كود الصنف SKU مطلوب':'SKU is required';
    if (Number(f.retail_price) < 0 || Number(f.cost_price) < 0) e.price = lang==='ar'?'الأسعار لا يمكن أن تكون سالبة':'Prices cannot be negative';
    if (!f.is_service && Number(f.qty) < 0) e.qty = lang==='ar'?'الكمية لا يمكن أن تكون سالبة':'Qty cannot be negative';
    setErr(e);
    return Object.keys(e).length === 0;
  }

  function save() {
    if (!canWrite || !validate()) return;
    setBusy(true);
    try {
      const data: any = {
        sku: f.sku.trim(),
        barcode: f.barcode.trim() || null,
        name_ar: f.name_ar.trim(),
        name_en: f.name_en.trim(),
        desc_ar: f.desc_ar.trim() || null,
        desc_en: f.desc_en.trim() || null,
        category_id: f.category_id ? Number(f.category_id) : null,
        brand_id: f.brand_id ? Number(f.brand_id) : null,
        unit: f.unit || 'piece',
        cost_price: Number(f.cost_price || 0),
        retail_price: Number(f.retail_price || 0),
        wholesale_price: Number(f.wholesale_price || 0),
        vat_rate: Number(f.vat_rate || 0),
        reorder_level: Number(f.reorder_level || 0),
        warranty_months: Number(f.warranty_months || 0),
        condition: f.condition || 'new',
        is_service: f.is_service ? 1 : 0,
        image: f.image.trim() || null,
        is_active: f.is_active ? 1 : 0,
      };
      if (isNew) {
        data.qty = f.is_service ? 0 : Number(f.qty || 0);
        insert('products', data);
        onSaved(lang==='ar'?'تم إضافة الصنف':'Item added');
      } else {
        // don't overwrite qty here (use stock adjustment)
        update('products', initial!.id, data);
        onSaved(lang==='ar'?'تم حفظ التعديلات':'Changes saved');
      }
    } catch (e: any) {
      const msg = String(e.message || e);
      setErr({ form: msg.includes('UNIQUE') ? (lang==='ar'?'كود SKU أو الباركود مستخدم بالفعل':'SKU/barcode already exists') : msg });
    } finally { setBusy(false); }
  }

  const margin = (Number(f.retail_price||0) - Number(f.cost_price||0));
  const marginPct = Number(f.retail_price||0) > 0 ? (margin / Number(f.retail_price||0)) * 100 : 0;

  return (
    <Modal open={open} onClose={onClose} size="xl"
      title={isNew ? (lang==='ar'?'إضافة صنف جديد':'Add new item') : (lang==='ar'?`تعديل الصنف — ${initial?.sku||''}`:`Edit item — ${initial?.sku||''}`)}
      footer={<>
        <Button variant="ghost" onClick={onClose}>{lang==='ar'?'إلغاء':'Cancel'}</Button>
        {canWrite && <Button icon={<Save size={15} />} onClick={save} disabled={busy}>{busy ? (lang==='ar'?'جارٍ الحفظ...':'Saving...') : (lang==='ar'?'حفظ الصنف':'Save item')}</Button>}
      </>}>
      <div className="space-y-5">
        {err.form && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-500/20 dark:bg-red-500/10 dark:text-red-300">{err.form}</div>}

        <div className="grid gap-5 lg:grid-cols-[1fr_260px]">
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={lang==='ar'?'الاسم (عربي) *':'Name (Arabic) *'} error={err.name_ar}>
                <Input value={f.name_ar} onChange={(e)=>set('name_ar', e.target.value)} placeholder="مثال: سامسونج جالكسي S24" />
              </Field>
              <Field label={lang==='ar'?'الاسم (إنجليزي) *':'Name (English) *'} error={err.name_en}>
                <Input value={f.name_en} onChange={(e)=>set('name_en', e.target.value)} placeholder="e.g. Samsung Galaxy S24" />
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="SKU *" error={err.sku}>
                <Input value={f.sku} onChange={(e)=>set('sku', e.target.value)} placeholder="GS-0001" />
              </Field>
              <Field label={lang==='ar'?'الباركود':'Barcode'}>
                <Input value={f.barcode} onChange={(e)=>set('barcode', e.target.value)} placeholder="628..." icon={<Barcode size={15} />} />
              </Field>
              <Field label={lang==='ar'?'الوحدة':'Unit'}>
                <Select value={f.unit} onChange={(e)=>set('unit', e.target.value)}>
                  <option value="piece">{lang==='ar'?'قطعة':'Piece'}</option>
                  <option value="box">{lang==='ar'?'علبة':'Box'}</option>
                  <option value="set">{lang==='ar'?'طقم':'Set'}</option>
                  <option value="service">{lang==='ar'?'خدمة':'Service'}</option>
                </Select>
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label={lang==='ar'?'القسم':'Category'}>
                <Select value={f.category_id} onChange={(e)=>set('category_id', e.target.value)}>
                  <option value="">{lang==='ar'?'— بدون —':'— None —'}</option>
                  {categories.map((c)=> <option key={c.id} value={String(c.id)}>{lang==='ar'?c.name_ar:c.name_en}</option>)}
                </Select>
              </Field>
              <Field label={lang==='ar'?'العلامة التجارية':'Brand'}>
                <Select value={f.brand_id} onChange={(e)=>set('brand_id', e.target.value)}>
                  <option value="">{lang==='ar'?'— بدون —':'— None —'}</option>
                  {brands.map((b)=> <option key={b.id} value={String(b.id)}>{lang==='ar'?b.name_ar:b.name_en}</option>)}
                </Select>
              </Field>
              <Field label={lang==='ar'?'الحالة':'Condition'}>
                <Select value={f.condition} onChange={(e)=>set('condition', e.target.value)}>
                  <option value="new">{lang==='ar'?'جديد':'New'}</option>
                  <option value="refurbished">{lang==='ar'?'مجدّد':'Refurbished'}</option>
                  <option value="used">{lang==='ar'?'مستعمل':'Used'}</option>
                  <option value="part">{lang==='ar'?'قطعة غيار':'Part'}</option>
                </Select>
              </Field>
            </div>
          </div>

          <div className="space-y-3">
            <p className="text-xs font-semibold text-ink-500">{lang==='ar'?'صورة الصنف':'Item image'}</p>
            <div className="grid aspect-square place-items-center overflow-hidden rounded-2xl border border-ink-200 bg-ink-50 dark:border-white/10 dark:bg-white/[0.04]">
              {f.image ? (
                <img src={f.image} alt="" className="h-full w-full object-contain p-3" onError={(e)=>{(e.currentTarget as HTMLImageElement).style.display='none';}} />
              ) : (
                <div className="text-center text-ink-400"><ImageIcon size={34} className="mx-auto mb-2 opacity-50" /><p className="text-xs">{lang==='ar'?'لا توجد صورة':'No image'}</p></div>
              )}
            </div>
            <Input value={f.image} onChange={(e)=>set('image', e.target.value)} placeholder="https://... (رابط الصورة)" />
            <p className="text-[11px] text-ink-400">{lang==='ar'?'ضع رابط صورة (Unsplash/موقعك). تُحفظ في قاعدة الديمو المحلية.':'Paste an image URL. Stored in local demo DB.'}</p>
          </div>
        </div>

        <div className="border-t border-ink-100 pt-4 dark:border-white/10">
          <p className="mb-3 text-sm font-bold">{lang==='ar'?'التسعير والمخزون':'Pricing & stock'}</p>
          <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
            <Field label={lang==='ar'?'سعر التكلفة':'Cost price'}><Input type="number" min="0" step="0.01" value={f.cost_price} onChange={(e)=>set('cost_price', e.target.value)} /></Field>
            <Field label={lang==='ar'?'سعر البيع':'Retail price'}><Input type="number" min="0" step="0.01" value={f.retail_price} onChange={(e)=>set('retail_price', e.target.value)} /></Field>
            <Field label={lang==='ar'?'سعر الجملة':'Wholesale'}><Input type="number" min="0" step="0.01" value={f.wholesale_price} onChange={(e)=>set('wholesale_price', e.target.value)} /></Field>
            <Field label={lang==='ar'?'الضريبة VAT':'VAT rate'}><Input type="number" min="0" step="0.01" value={f.vat_rate} onChange={(e)=>set('vat_rate', e.target.value)} /></Field>
            <Field label={lang==='ar'?'حد إعادة الطلب':'Reorder level'}><Input type="number" min="0" step="1" value={f.reorder_level} onChange={(e)=>set('reorder_level', e.target.value)} /></Field>
            <Field label={lang==='ar'?'الضمان (شهر)':'Warranty (mo)'}><Input type="number" min="0" step="1" value={f.warranty_months} onChange={(e)=>set('warranty_months', e.target.value)} /></Field>
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <Field label={lang==='ar'?'الكمية الافتتاحية':'Opening qty'} hint={!isNew ? (lang==='ar'?'لتغيير الكمية استخدم "تعديل كمية/حركة مخزون".':'Use stock adjustment to change qty.') : undefined}>
              <Input type="number" min="0" step="1" value={f.qty} onChange={(e)=>set('qty', e.target.value)} disabled={!isNew || !!f.is_service} />
            </Field>
            <div className="flex items-end gap-4 pb-2">
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!f.is_service} onChange={(e)=>{ set('is_service', e.target.checked?1:0); if(e.target.checked) set('qty','0'); }} />{lang==='ar'?'خدمة (بدون مخزون)':'Service (no stock)'}</label>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!f.is_active} onChange={(e)=>set('is_active', e.target.checked?1:0)} />{lang==='ar'?'نشط':'Active'}</label>
            </div>
            <div className="rounded-xl bg-ink-50 px-4 py-3 text-sm dark:bg-white/[0.04]">
              <div className="flex justify-between"><span className="text-ink-500">{lang==='ar'?'هامش الربح':'Margin'}</span><span className={`font-bold ${margin>=0?'text-good-600':'text-red-500'}`}>{money(margin,'YER',lang)} ({marginPct.toFixed(1)}%)</span></div>
            </div>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={lang==='ar'?'الوصف (عربي)':'Description (Arabic)'}><Textarea value={f.desc_ar} onChange={(e)=>set('desc_ar', e.target.value)} rows={3} /></Field>
          <Field label={lang==='ar'?'الوصف (إنجليزي)':'Description (English)'}><Textarea value={f.desc_en} onChange={(e)=>set('desc_en', e.target.value)} rows={3} /></Field>
        </div>
        {err.price && <p className="text-sm text-red-500">{err.price}</p>}
      </div>
    </Modal>
  );
}


function AdjustModal({ product, onClose, onDone }: { product: Row | null; onClose: () => void; onDone: (m: string) => void }) {
  const { t, lang } = useI18n();
  const { user } = useAuth();
  const [qty, setQty] = useState('');
  const [kind, setKind] = useState<'in' | 'out'>('in');
  const [reason, setReason] = useState('purchase');
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => { if (product) { setQty(''); setKind('in'); setReason('purchase'); setNote(''); setErr(''); } }, [product?.id]);

  function save() {
    const n = Number(qty);
    if (!n || n <= 0 || !Number.isFinite(n)) { setErr(lang === 'ar' ? 'أدخل كمية صحيحة أكبر من صفر' : 'Enter a valid quantity > 0'); return; }
    const delta = kind === 'out' ? -n : n;
    try {
      adjustStock({
        product_id: product!.id,
        warehouse_id: 1,
        qty: delta,
        move_type: reason as any,
        reason,
        note,
        user_id: user?.id,
      });
      onDone(`${delta > 0 ? '+' : ''}${n} — ${lang === 'ar' ? product!.name_ar : product!.name_en}`);
      onClose();
    } catch (e: any) { setErr(String(e.message || e)); }
  }

  return (
    <Modal open={!!product} onClose={onClose} title={`${t('adm.adjustStock')} — ${product?.sku ?? ''}`}
      footer={<><Button variant="ghost" onClick={onClose}>{t('c.cancel')}</Button><Button icon={<Save size={15} />} onClick={save}>{t('c.save')}</Button></>}>
      <div className="space-y-4">
        {product && (
          <div className="flex items-center gap-3 rounded-xl bg-ink-50 p-3 dark:bg-white/[0.04]">
            <div className="grid h-12 w-12 place-items-center overflow-hidden rounded-lg bg-white dark:bg-white/10">
              {product.image ? <img src={product.image} alt="" className="h-full w-full object-cover" /> : <Smartphone size={18} className="text-ink-400" />}
            </div>
            <div><p className="font-semibold">{lang==='ar'?product.name_ar:product.name_en}</p><p className="text-xs text-ink-500">{product.sku} · {lang==='ar'?'الرصيد الحالي':'Current qty'}: <span className="num font-bold">{num(product.qty, lang)}</span></p></div>
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={lang === 'ar' ? 'نوع الحركة' : 'Movement'}>
            <Select value={kind} onChange={(e) => setKind(e.target.value as any)}>
              <option value="in">{lang === 'ar' ? 'إضافة / توريد (+)' : 'Add / In (+)'}</option>
              <option value="out">{lang === 'ar' ? 'صرف / خصم (-)' : 'Remove / Out (-)'}</option>
            </Select>
          </Field>
          <Field label={lang === 'ar' ? 'السبب' : 'Reason'}>
            <Select value={reason} onChange={(e) => setReason(e.target.value)}>
              <option value="purchase">{lang === 'ar' ? 'مشتريات' : 'Purchase'}</option>
              <option value="sale_return">{lang === 'ar' ? 'مرتجع بيع' : 'Sales return'}</option>
              <option value="damage">{lang === 'ar' ? 'تالف' : 'Damaged'}</option>
              <option value="loss">{lang === 'ar' ? 'فاقد' : 'Loss'}</option>
              <option value="correction">{lang === 'ar' ? 'تصحيح جرد' : 'Count correction'}</option>
              <option value="opening">{lang === 'ar' ? 'رصيد افتتاحي' : 'Opening balance'}</option>
            </Select>
          </Field>
          <Field label={t('c.qty')} error={err}><Input type="number" min="1" step="1" value={qty} onChange={(e) => setQty(e.target.value)} autoFocus /></Field>
          <Field label={t('c.notes')}><Input value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        </div>
      </div>
    </Modal>
  );
}
