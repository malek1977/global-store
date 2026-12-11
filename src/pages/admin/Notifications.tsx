/* =====================================================================
 *  Notifications center
 * ===================================================================== */
import { useEffect, useMemo, useState } from 'react';
import { Bell, CheckCheck, RefreshCw, AlertTriangle, Package, Wrench, Wallet, ReceiptText, ExternalLink } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useI18n } from '../../i18n';
import { useAuth, useQuery } from '../../app/state';
import { Badge, Button, Card, EmptyState, SectionTitle, Tabs } from '../../ui/primitives';
import { fmtDateTime, num } from '../../lib/format';
import {
  refreshNotifications, listNotificationsForRole, unreadCountForUser,
  markNotificationRead, markAllNotificationsRead, isNotificationRead,
} from '../../ops/notifications';

const KIND_ICON: Record<string, any> = {
  stock: Package, receivable: Wallet, payable: ReceiptText, repair: Wrench, ai: AlertTriangle, system: Bell,
};

export default function Notifications() {
  const { lang } = useI18n();
  const { user } = useAuth();
  const [kind, setKind] = useState('all');
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => { try { refreshNotifications(); setTick(v=>v+1); } catch {} }, []);

  const rows = useQuery(() => listNotificationsForRole(user?.role, 500), [user?.role, tick]);
  const unread = useQuery(() => (user ? unreadCountForUser(user.id, user.role) : 0), [user?.id, user?.role, tick, rows.length]);

  const filtered = useMemo(() => rows.filter((n: any) => {
    if (kind !== 'all' && n.kind !== kind) return false;
    if (onlyUnread && user && isNotificationRead(n.id, user.id)) return false;
    return true;
  }), [rows, kind, onlyUnread, user, tick]);

  function refresh() {
    refreshNotifications();
    setTick((v) => v + 1);
  }
  function markAll() {
    if (!user) return;
    markAllNotificationsRead(user.id, user.role);
    setTick((v) => v + 1);
  }

  const tabs = [
    { id: 'all', label: lang==='ar'?'الكل':'All', count: rows.length },
    { id: 'stock', label: lang==='ar'?'المخزون':'Stock', count: rows.filter((r:any)=>r.kind==='stock').length },
    { id: 'receivable', label: lang==='ar'?'مستحقات العملاء':'Receivables', count: rows.filter((r:any)=>r.kind==='receivable').length },
    { id: 'payable', label: lang==='ar'?'مستحقات الموردين':'Payables', count: rows.filter((r:any)=>r.kind==='payable').length },
    { id: 'repair', label: lang==='ar'?'الصيانة':'Repairs', count: rows.filter((r:any)=>r.kind==='repair').length },
  ];

  return (
    <div className="space-y-5">
      <SectionTitle
        title={lang==='ar'?'الإشعارات':'Notifications'}
        sub={lang==='ar'?'تنبيهات تلقائية للمخزون والمستحقات والصيانة والأصناف الراكدة.':'Automatic alerts for stock, dues, repairs, and stagnant items.'}
        action={<div className="flex gap-2">
          <Button variant="outline" size="sm" icon={<RefreshCw size={14} />} onClick={refresh}>{lang==='ar'?'تحديث':'Refresh'}</Button>
          <Button size="sm" icon={<CheckCheck size={14} />} onClick={markAll}>{lang==='ar'?'تعليم الكل كمقروء':'Mark all read'}</Button>
        </div>}
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="p-4"><p className="text-xs text-ink-500">{lang==='ar'?'إجمالي الإشعارات':'Total notifications'}</p><p className="num mt-1 text-2xl font-extrabold">{num(rows.length, lang)}</p></Card>
        <Card className="p-4"><p className="text-xs text-ink-500">{lang==='ar'?'غير مقروء':'Unread'}</p><p className="num mt-1 text-2xl font-extrabold text-brand-600">{num(unread, lang)}</p></Card>
        <Card className="p-4"><p className="text-xs text-ink-500">{lang==='ar'?'حرجة':'Critical'}</p><p className="num mt-1 text-2xl font-extrabold text-red-500">{num(rows.filter((r:any)=>r.severity==='critical').length, lang)}</p></Card>
      </div>

      <Card>
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <Tabs tabs={tabs} value={kind} onChange={setKind} />
          <label className="ms-auto flex items-center gap-2 text-sm text-ink-600 dark:text-ink-300">
            <input type="checkbox" checked={onlyUnread} onChange={(e)=>setOnlyUnread(e.target.checked)} />
            {lang==='ar'?'غير المقروء فقط':'Unread only'}
          </label>
        </div>

        {filtered.length === 0 ? (
          <EmptyState icon={<Bell size={24} />} title={lang==='ar'?'لا توجد إشعارات':'No notifications'} body={lang==='ar'?'كل شيء يبدو جيداً حالياً.':'Everything looks good right now.'} />
        ) : (
          <div className="space-y-3">
            {filtered.map((n: any) => {
              const Icon = KIND_ICON[n.kind] || Bell;
              const read = user ? isNotificationRead(n.id, user.id) : false;
              const border = n.severity === 'critical' ? 'border-red-500/25 bg-red-500/[0.04]' : n.severity === 'warn' ? 'border-amber-500/25 bg-amber-500/[0.04]' : 'border-ink-200 bg-white dark:border-white/10 dark:bg-white/[0.02]';
              return (
                <div key={n.id} className={`rounded-2xl border p-4 ${border} ${read ? 'opacity-75' : ''}`}>
                  <div className="flex items-start gap-3">
                    <div className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${n.severity==='critical'?'bg-red-500/10 text-red-500':n.severity==='warn'?'bg-amber-500/10 text-amber-500':'bg-brand-500/10 text-brand-600'}`}>
                      <Icon size={18} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-bold">{lang==='ar'?n.title_ar:n.title_en}</p>
                          <p className="mt-1 text-xs leading-relaxed text-ink-600 dark:text-ink-300">{lang==='ar'?n.body_ar:n.body_en}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge tone={n.severity==='critical'?'bad':n.severity==='warn'?'warn':'neutral'}>
                            {n.severity==='critical' ? (lang==='ar'?'حرج':'Critical') : n.severity==='warn' ? (lang==='ar'?'تنبيه':'Warning') : (lang==='ar'?'معلومة':'Info')}
                          </Badge>
                          {!read && <span className="h-2.5 w-2.5 rounded-full bg-brand-500" title={lang==='ar'?'غير مقروء':'Unread'} />}
                        </div>
                      </div>
                      <div className="mt-3 flex flex-wrap items-center gap-3 text-[11px] text-ink-400">
                        <span>{fmtDateTime(n.updated_at || n.created_at, lang)}</span>
                        <span>•</span>
                        <span>{n.module}</span>
                        <div className="ms-auto flex items-center gap-2">
                          {n.link && <Link to={n.link} className="inline-flex items-center gap-1 font-semibold text-brand-600 hover:underline" onClick={() => { if (user && !read) { markNotificationRead(n.id, user.id); setTick(v=>v+1); } }}>
                            {lang==='ar'?'فتح':'Open'} <ExternalLink size={12} />
                          </Link>}
                          {user && !read && <button className="font-semibold hover:text-brand-600" onClick={() => { markNotificationRead(n.id, user.id); setTick(v=>v+1); }}>{lang==='ar'?'تعليم كمقروء':'Mark read'}</button>}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
