import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { UserRole } from '../../config/routes';
import {
  getUnreadNotificationCount,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type NotificationItem,
} from '../../services/lendingApi';

interface NotificationBellProps {
  role: UserRole;
  applicationsRoute: string;
  messagesRoute: string;
}

export function NotificationBell({
  role,
  applicationsRoute,
  messagesRoute,
}: NotificationBellProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [items, setItems] = useState<NotificationItem[]>([]);

  const refreshCount = useCallback(async () => {
    try {
      const count = await getUnreadNotificationCount(role);
      setUnreadCount(count);
    } catch {
      // Ignore transient polling errors
    }
  }, [role]);

  const loadList = useCallback(async () => {
    try {
      const data = await listNotifications(role, 20);
      setItems(data);
    } catch {
      // Ignore
    }
  }, [role]);

  useEffect(() => {
    void refreshCount();
    const timer = window.setInterval(() => {
      void refreshCount();
    }, 10000);
    return () => window.clearInterval(timer);
  }, [refreshCount]);

  const handleToggle = () => {
    const next = !open;
    setOpen(next);
    if (next) {
      void loadList();
    }
  };

  const handleItemClick = async (item: NotificationItem) => {
    if (!item.is_read) {
      await markNotificationRead(role, item.id);
      setUnreadCount((c) => Math.max(0, c - 1));
      setItems((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, is_read: true } : n)),
      );
    }
    setOpen(false);
    if (item.notification_type === 'NEW_MESSAGE' && item.related_application_id) {
      navigate(`${messagesRoute}?applicationId=${item.related_application_id}`);
    } else if (item.related_application_id) {
      navigate(`${applicationsRoute}?applicationId=${item.related_application_id}`);
    }
  };

  const handleMarkAll = async () => {
    await markAllNotificationsRead(role);
    setUnreadCount(0);
    setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={handleToggle}
        aria-label="Notifications"
        className="relative rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 z-50 mt-2 w-80 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg">
          <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-3 py-2">
            <span className="text-xs font-semibold text-slate-700">{t('notifications.title')}</span>
            <button
              type="button"
              onClick={handleMarkAll}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 hover:text-blue-700"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              {t('notifications.markAllRead')}
            </button>
          </div>
          <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
            {items.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-500">
                {t('notifications.empty')}
              </div>
            ) : (
              items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => void handleItemClick(item)}
                  className={`w-full px-3 py-2.5 text-left transition hover:bg-slate-50 ${
                    item.is_read ? 'bg-white' : 'bg-blue-50/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900">
                      {item.title}
                    </span>
                    {!item.is_read && (
                      <span className="h-2 w-2 rounded-full bg-blue-600" />
                    )}
                  </div>
                  <p className="mt-0.5 line-clamp-2 text-xs text-slate-600">
                    {item.message}
                  </p>
                  <span className="mt-1 block text-[10px] text-slate-400">
                    {new Date(item.created_at).toLocaleString()}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
