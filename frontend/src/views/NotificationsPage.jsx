'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toAppHref } from '../lib/routes';
import { Bell, CheckCheck } from 'lucide-react';
import { api } from '../services/api';
import { useAsync } from '../hooks/useAsync';
import { Card, EmptyState, ErrorState, PageHeader, PageLoader, Pills, cx } from '../components/ui';
import { fmtDateTime, timeAgo } from '../utils/format';

export default function NotificationsPage() {
  const [filter, setFilter] = useState('all');
  const router = useRouter();
  const { data, loading, error, reload } = useAsync(() => api.notifications({ limit: 200, unread: filter === 'unread' ? 'true' : undefined }), [filter]);
  if (loading && !data) return <PageLoader />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const open = async (n) => {
    if (!n.read) await api.readNotification(n._id);
    if (n.link) router.push(toAppHref(n.link));
    else reload(true);
  };
  return (
    <>
      <PageHeader
        title="Notifications"
        subtitle={`${data.unreadCount} unread`}
        actions={<button className="btn-secondary" onClick={() => api.readAllNotifications().then(() => reload(true))}><CheckCheck size={16} /> Mark all as read</button>}
      />
      <div className="mb-4"><Pills value={filter} onChange={setFilter} options={[{ value: 'all', label: 'All' }, { value: 'unread', label: 'Unread', count: data.unreadCount }]} /></div>
      <Card>
        {data.notifications.length === 0 ? (
          <EmptyState icon={Bell} title="Nothing here" message="Notifications about your ideas, reviews and implementations appear here." />
        ) : (
          <ul className="divide-y divide-slate-100">
            {data.notifications.map((n) => (
              <li key={n._id}>
                <button onClick={() => open(n)} className={cx('flex w-full gap-4 px-5 py-4 text-left transition hover:bg-slate-50', !n.read && 'bg-brand-50/40')}>
                  <span className={cx('mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl', n.read ? 'bg-slate-100 text-slate-400' : 'bg-brand-100 text-brand-600')}><Bell size={16} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-slate-800">{n.title}</span>
                      {!n.read && <span className="chip bg-brand-600 text-white">New</span>}
                    </span>
                    <span className="mt-0.5 block text-sm text-slate-600">{n.message}</span>
                    <span className="mt-1 block text-xs text-slate-400" title={fmtDateTime(n.createdAt)}>{timeAgo(n.createdAt)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
