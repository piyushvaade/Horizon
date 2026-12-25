import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { FileText, MessageSquare, Send } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { UserRole } from '../../config/routes';
import {
  getApplicationConversation,
  listConversationMessages,
  listConversations,
  markConversationRead,
  sendConversationMessage,
  type ConversationMessageItem,
  type ConversationSummary,
} from '../../services/lendingApi';

interface MessagesPageViewProps {
  role: UserRole;
  applicationsRoute: string;
}

export function MessagesPageView({ role, applicationsRoute }: MessagesPageViewProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const appIdParam = searchParams.get('applicationId');

  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [selectedConvId, setSelectedConvId] = useState<number | null>(null);
  const [messages, setMessages] = useState<ConversationMessageItem[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadConversations = useCallback(async () => {
    try {
      const list = await listConversations(role);
      setConversations(list);
      if (appIdParam) {
        const appId = Number(appIdParam);
        const existing = list.find((c) => c.application_id === appId);
        if (existing) {
          setSelectedConvId(existing.id);
        } else if (!Number.isNaN(appId)) {
          const conv = await getApplicationConversation(role, appId);
          setConversations((prev) => [conv, ...prev.filter((c) => c.id !== conv.id)]);
          setSelectedConvId(conv.id);
        }
      } else if (list.length > 0 && selectedConvId === null) {
        setSelectedConvId(list[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load conversations.');
    } finally {
      setLoading(false);
    }
  }, [role, appIdParam, selectedConvId]);

  const loadMessages = useCallback(
    async (convId: number) => {
      try {
        const msgs = await listConversationMessages(role, convId);
        setMessages(msgs);
        await markConversationRead(role, convId);
        setConversations((prev) =>
          prev.map((c) => (c.id === convId ? { ...c, unread_count: 0 } : c)),
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load messages.');
      }
    },
    [role],
  );

  useEffect(() => {
    void loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    if (selectedConvId === null) return;
    void loadMessages(selectedConvId);
    const interval = window.setInterval(() => {
      void loadMessages(selectedConvId);
    }, 5000);
    return () => window.clearInterval(interval);
  }, [selectedConvId, loadMessages]);

  const selectedConv = conversations.find((c) => c.id === selectedConvId) ?? null;

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedConvId || !draft.trim() || sending) return;
    setSending(true);
    setError(null);
    try {
      await sendConversationMessage(role, selectedConvId, draft.trim());
      setDraft('');
      await loadMessages(selectedConvId);
      await loadConversations();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send message.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">{t('messages.title')}</h1>
          <p className="text-sm text-slate-500">{t('messages.subtitle')}</p>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="grid min-h-[540px] grid-cols-1 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm md:grid-cols-3">
        <div className="border-b border-slate-200 md:border-b-0 md:border-r">
          <div className="border-b border-slate-100 bg-slate-50 px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
            {t('messages.threads')}
          </div>
          {loading ? (
            <div className="p-4 text-sm text-slate-500">{t('common.loading')}</div>
          ) : conversations.length === 0 ? (
            <div className="p-6 text-center text-sm text-slate-500">
              {t('messages.empty')}
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {conversations.map((conv) => {
                const active = conv.id === selectedConvId;
                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => {
                      setSelectedConvId(conv.id);
                      setSearchParams({ applicationId: String(conv.application_id) });
                    }}
                    className={`w-full px-4 py-3 text-left transition ${
                      active ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900">
                        {conv.application_reference}
                      </span>
                      {conv.unread_count > 0 && (
                        <span className="rounded-full bg-blue-600 px-2 py-0.5 text-xs font-semibold text-white">
                          {conv.unread_count}
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 flex items-center justify-between text-xs text-slate-500">
                      <span>{conv.participant_name}</span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-700">
                        {conv.application_status.replace(/_/g, ' ')}
                      </span>
                    </div>
                    {conv.last_message_preview && (
                      <p className="mt-1 truncate text-xs text-slate-500">
                        {conv.last_message_preview}
                      </p>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex flex-col md:col-span-2">
          {selectedConv ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3">
                <div>
                  <div className="text-sm font-semibold text-slate-900">
                    {selectedConv.application_reference} · {selectedConv.participant_name}
                  </div>
                  <div className="text-xs text-slate-500">
                    Status: {selectedConv.application_status.replace(/_/g, ' ')}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    navigate(`${applicationsRoute}?applicationId=${selectedConv.application_id}`)
                  }
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  {t('common.viewApplication')}
                </button>
              </div>

              <div className="flex-1 space-y-3 overflow-y-auto p-4 max-h-[420px]">
                {messages.length === 0 ? (
                  <div className="flex h-full flex-col items-center justify-center py-12 text-center text-slate-400">
                    <MessageSquare className="mb-2 h-8 w-8" />
                    <p className="text-sm">No messages yet. Start the conversation below.</p>
                  </div>
                ) : (
                  messages.map((msg) => {
                    const isSystem = msg.sender_role === 'system' || msg.message_type === 'system_event';
                    const isOwn = msg.sender_role === role;
                    if (isSystem) {
                      return (
                        <div
                          key={msg.id}
                          className="mx-auto max-w-xl rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-center text-xs text-amber-900"
                        >
                          <div className="font-semibold uppercase tracking-wide text-[10px] text-amber-700">
                            System Workflow Event
                          </div>
                          <p className="mt-0.5">{msg.body}</p>
                          {msg.related_document_request_id && (
                            <button
                              type="button"
                              onClick={() =>
                                navigate(
                                  `${applicationsRoute}?applicationId=${selectedConv.application_id}&requestId=${msg.related_document_request_id}`,
                                )
                              }
                              className="mt-1.5 inline-flex items-center gap-1 rounded bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-900 hover:bg-amber-200"
                            >
                              <FileText className="h-3 w-3" />
                              {role === 'owner' ? 'Upload / View Request' : 'View Document Request'}
                            </button>
                          )}
                          <div className="mt-1 text-[10px] text-amber-600">
                            {new Date(msg.created_at).toLocaleString()}
                          </div>
                        </div>
                      );
                    }
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isOwn ? 'items-end' : 'items-start'}`}
                      >
                        <div
                          className={`max-w-[80%] rounded-xl px-3.5 py-2 text-sm ${
                            isOwn
                              ? 'bg-blue-600 text-white'
                              : 'border border-slate-200 bg-slate-100 text-slate-900'
                          }`}
                        >
                          <div
                            className={`mb-0.5 text-[10px] font-semibold uppercase ${
                              isOwn ? 'text-blue-100' : 'text-slate-500'
                            }`}
                          >
                            {msg.sender_name} ({msg.sender_role})
                          </div>
                          <p className="whitespace-pre-wrap">{msg.body}</p>
                        </div>
                        <span className="mt-1 text-[10px] text-slate-400">
                          {new Date(msg.created_at).toLocaleString()}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>

              <form
                onSubmit={handleSend}
                className="flex items-center gap-2 border-t border-slate-200 bg-white p-3"
              >
                <input
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder={t('messages.placeholder')}
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={sending || !draft.trim()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  <Send className="h-4 w-4" />
                  {t('common.send')}
                </button>
              </form>
            </>
          ) : (
            <div className="flex flex-1 items-center justify-center p-8 text-sm text-slate-500">
              Select a conversation to view messages.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
