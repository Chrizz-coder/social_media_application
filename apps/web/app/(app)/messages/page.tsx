"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useLazyQuery, useMutation, useQuery } from "@apollo/client/react";
import { useSession } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { GET_CONVERSATIONS, GET_MESSAGES, GET_SUGGESTED_USERS, SEARCH } from "@/lib/gql/queries";
import { CREATE_OR_GET_CONVERSATION, MARK_CONVERSATION_READ, SEND_MESSAGE } from "@/lib/gql/mutations";
import { ON_NEW_MESSAGE } from "@/lib/gql/subscriptions";
import { Avatar } from "@/components/common/Avatar";
import { ConversationRowSkeleton, MessageBubbleSkeleton } from "@/components/ui/Skeletons";
import { classifyApolloError } from "@/lib/error-utils";
import { ArrowLeft, Edit, Loader2, MessageCircle, Send } from "lucide-react";
import { cn } from "@/lib/utils";

function relTime(d: string) {
  const diff = Date.now() - new Date(d).getTime();
  if (diff < 60000) return "now";
  if (diff < 3600000) return `${Math.floor(diff / 60000)}m`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}h`;
  return `${Math.floor(diff / 86400000)}d`;
}

function NewDMSheet({
  open,
  viewerId,
  onClose,
  onSelect,
}: {
  open: boolean;
  viewerId?: string;
  onClose: () => void;
  onSelect: (user: any) => void;
}) {
  const [q, setQ] = useState("");
  const [search, { data, loading }] = useLazyQuery<any>(SEARCH);
  const { data: suggestedData } = useQuery<any>(GET_SUGGESTED_USERS, {
    variables: { limit: 8 },
    skip: !open || Boolean(q.trim()),
  });

  useEffect(() => {
    if (!q.trim()) return;
    const t = setTimeout(() => void search({ variables: { query: q.trim(), limit: 8 } }), 300);
    return () => clearTimeout(t);
  }, [q, search]);

  if (!open) return null;

  const rawUsers: any[] = q.trim()
    ? data?.search?.users ?? []
    : suggestedData?.suggestedUsers ?? [];
  const users = rawUsers.filter((u) => u.id !== viewerId);

  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center">
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div className="relative w-full max-w-sm rounded-t-2xl md:rounded-2xl border border-border bg-card z-10 overflow-hidden shadow-xl" style={{ maxHeight: "65vh" }}>
        <div className="flex items-center gap-3 p-4 border-b border-border">
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search people to message…"
            className="flex-1 bg-transparent text-sm text-foreground focus:outline-none"
          />
          {loading && <Loader2 size={14} className="animate-spin text-muted-foreground" />}
        </div>
        <div className="overflow-y-auto" style={{ maxHeight: "calc(65vh - 60px)" }}>
          {users.map((u: any) => (
            <button
              key={u.id}
              type="button"
              onClick={() => {
                onSelect(u);
                onClose();
              }}
              className="flex w-full items-center gap-3 px-4 py-3 hover:bg-secondary transition-colors"
            >
              <Avatar src={u.avatarUrl} alt={u.displayName} size={36} />
              <div className="min-w-0 text-left">
                <p className="text-sm font-semibold truncate text-foreground">{u.displayName}</p>
                <p className="text-xs truncate text-muted-foreground">@{u.username}</p>
              </div>
            </button>
          ))}
          {!loading && users.length === 0 && (
            <p className="p-6 text-sm text-center text-muted-foreground">
              {q.trim() ? "No people found." : "No other members available yet."}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function ChatPanel({
  conversationId,
  viewer,
  participants,
  onBack,
}: {
  conversationId: string;
  viewer: any;
  participants?: any[];
  onBack: () => void;
}) {
  const bottomRef = useRef<HTMLDivElement>(null);
  const [text, setText] = useState("");
  const [sendError, setSendError] = useState<string | null>(null);
  const viewerId = viewer?.id ?? viewer?._id;

  const recipient = participants?.find((p: any) => p.id !== viewerId);

  const { data, loading, error, fetchMore, subscribeToMore, refetch } = useQuery<any>(
    GET_MESSAGES,
    {
      variables: { conversationId, limit: 30 },
      skip: !conversationId,
    }
  );

  const [markRead] = useMutation(MARK_CONVERSATION_READ, {
    refetchQueries: [{ query: GET_CONVERSATIONS }],
  });

  const [sendMessage, { loading: sending }] = useMutation<any>(SEND_MESSAGE, {
    update(cache, { data: resData }) {
      const sent = resData?.sendMessage;
      if (!sent) return;
      const existing: any = cache.readQuery({
        query: GET_MESSAGES,
        variables: { conversationId, limit: 30 },
      });
      if (existing?.messages) {
        const edges = existing.messages.edges ?? [];
        if (!edges.some((m: any) => m.id === sent.id)) {
          cache.writeQuery({
            query: GET_MESSAGES,
            variables: { conversationId, limit: 30 },
            data: {
              messages: {
                ...existing.messages,
                edges: [sent, ...edges],
              },
            },
          });
        }
      }
    },
    refetchQueries: [{ query: GET_CONVERSATIONS }],
    onCompleted: () => {
      setText("");
      setSendError(null);
    },
    onError: (err) => setSendError(classifyApolloError(err).message),
  });

  const messages = useMemo(() => {
    const rawMessages: any[] = data?.messages?.edges ?? [];
    const seen = new Set<string>();
    const deduped = rawMessages.filter((m) => {
      if (!m?.id || seen.has(m.id)) return false;
      seen.add(m.id);
      return true;
    });
    return [...deduped].reverse();
  }, [data]);

  const pageInfo = data?.messages?.pageInfo;

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  useEffect(() => {
    if (conversationId) {
      void markRead({ variables: { conversationId } });
    }
  }, [conversationId, markRead]);

  useEffect(() => {
    if (!conversationId) return;
    return subscribeToMore({
      document: ON_NEW_MESSAGE,
      variables: { conversationId },
      updateQuery(prev: any, { subscriptionData }: any) {
        const newMsg = subscriptionData.data?.newMessage;
        if (!newMsg) return prev;
        const existing = prev.messages?.edges ?? [];
        if (existing.some((m: any) => m.id === newMsg.id)) return prev;
        return {
          ...prev,
          messages: { ...prev.messages, edges: [newMsg, ...existing] },
        };
      },
    });
  }, [conversationId, subscribeToMore]);

  const send = () => {
    if (!text.trim() || sending) return;
    setSendError(null);
    void sendMessage({
      variables: { input: { conversationId, content: text.trim() } },
    });
  };

  const grouped: { date: string; msgs: any[] }[] = [];
  let lastDate = "";
  for (const m of messages) {
    const d = new Date(m.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric" });
    if (d !== lastDate) {
      grouped.push({ date: d, msgs: [] });
      lastDate = d;
    }
    grouped[grouped.length - 1].msgs.push(m);
  }

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center gap-3 px-4 py-3 border-b border-border bg-card shrink-0">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to conversations"
          className="md:hidden rounded-lg p-1 text-foreground hover:bg-secondary"
        >
          <ArrowLeft size={20} />
        </button>
        {recipient && (
          <Link href={`/profile/${recipient.username}`} className="shrink-0">
            <Avatar src={recipient.avatarUrl} alt={recipient.displayName} size={36} />
          </Link>
        )}
        <div className="min-w-0 flex-1">
          {recipient ? (
            <>
              <Link href={`/profile/${recipient.username}`} className="font-semibold text-sm truncate hover:underline block text-foreground">
                {recipient.displayName}
              </Link>
              <p className="text-xs text-muted-foreground truncate">@{recipient.username}</p>
            </>
          ) : (
            <p className="font-semibold text-sm text-foreground">Conversation</p>
          )}
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-1">
        {pageInfo?.hasNextPage && (
          <button
            type="button"
            onClick={() => void fetchMore({ variables: { conversationId, limit: 30, cursor: pageInfo.endCursor } })}
            className="w-full text-xs py-2 text-center font-medium hover:underline"
            style={{ color: "var(--color-brand)" }}
          >
            Load older messages
          </button>
        )}

        {loading && messages.length === 0 && <MessageBubbleSkeleton />}

        {error && messages.length === 0 && (
          <div className="py-12 text-center space-y-2">
            <p className="text-sm text-muted-foreground">{classifyApolloError(error).message}</p>
            <button
              type="button"
              onClick={() => void refetch()}
              className="text-xs font-semibold hover:underline"
              style={{ color: "var(--color-brand)" }}
            >
              Retry
            </button>
          </div>
        )}

        {!loading && !error && messages.length === 0 && (
          <p className="py-12 text-center text-sm text-muted-foreground">
            Say hello to start the conversation.
          </p>
        )}

        {grouped.map(({ date, msgs }) => (
          <div key={date}>
            <div className="flex items-center justify-center py-3">
              <span className="text-xs px-3 text-muted-foreground">{date}</span>
            </div>
            {msgs.map((m: any, i: number) => {
              const isMe = m.sender.id === viewerId;
              const showAvatar = !isMe && (i === 0 || msgs[i - 1]?.sender.id !== m.sender.id);
              return (
                <div key={m.id} className={cn("flex items-end gap-2 mb-1.5", isMe ? "justify-end" : "justify-start")}>
                  {!isMe && (
                    <div style={{ width: 28 }}>
                      {showAvatar && <Avatar src={m.sender.avatarUrl} alt={m.sender.displayName} size={28} />}
                    </div>
                  )}
                  <div
                    className={cn(
                      "max-w-[75%] rounded-2xl px-3.5 py-2 text-sm break-words",
                      isMe ? "bg-primary text-primary-foreground rounded-br-sm" : "bg-secondary text-foreground rounded-bl-sm"
                    )}
                  >
                    {m.content}
                  </div>
                </div>
              );
            })}
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      {sendError && (
        <p className="px-4 pb-1 text-xs" style={{ color: "var(--color-danger)" }}>
          {sendError}
        </p>
      )}

      {/* Input */}
      <div className="shrink-0 flex items-center gap-2.5 px-4 py-3 border-t border-border bg-card">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
          placeholder="Write a message…"
          className="flex-1 rounded-full border border-border bg-background px-4 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
        />
        <button
          type="button"
          onClick={send}
          disabled={!text.trim() || sending}
          aria-label="Send message"
          className="flex h-9 w-9 items-center justify-center rounded-full bg-primary text-primary-foreground disabled:opacity-40 transition-opacity hover:opacity-90"
        >
          {sending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
        </button>
      </div>
    </div>
  );
}

function MessagesContent() {
  const { data: session } = useSession();
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryConvId = searchParams.get("conv");

  const viewer = session?.user as { id?: string; _id?: string; username?: string; name?: string } | undefined;
  const viewerId = viewer?.id ?? viewer?._id;

  const [newDMOpen, setNewDMOpen] = useState(false);
  const [activeConvId, setActiveConvId] = useState<string | null>(queryConvId);
  const [pendingConvMap, setPendingConvMap] = useState<Record<string, any[]>>({});

  useEffect(() => {
    if (queryConvId) {
      setActiveConvId(queryConvId);
    }
  }, [queryConvId]);

  const { data, loading, error, refetch } = useQuery<any>(GET_CONVERSATIONS, {
    skip: !viewer,
  });
  const conversations: any[] = data?.conversations ?? [];

  const [createConv] = useMutation<any>(CREATE_OR_GET_CONVERSATION, {
    refetchQueries: [{ query: GET_CONVERSATIONS }],
    onCompleted: (d) => {
      const conv = d.createOrGetConversation;
      setPendingConvMap((prev) => ({ ...prev, [conv.id]: conv.participants }));
      setActiveConvId(conv.id);
      router.replace(`/messages?conv=${conv.id}`);
    },
  });

  const activeConv = conversations.find((c) => c.id === activeConvId);
  const activeParticipants =
    activeConv?.participants ?? (activeConvId ? pendingConvMap[activeConvId] : undefined);

  const selectConversation = (id: string) => {
    setActiveConvId(id);
    router.replace(`/messages?conv=${id}`);
  };

  return (
    <>
      <div className="flex h-[calc(100dvh-7.5rem)] md:h-[calc(100vh-1.5rem)] sm:border sm:rounded-2xl border-border bg-card overflow-hidden">
        {/* Conversation list */}
        <div
          className={cn(
            "flex flex-col border-r border-border shrink-0 w-full md:w-[270px]",
            activeConvId ? "hidden md:flex" : "flex"
          )}
        >
          <div className="flex items-center justify-between px-4 py-3.5 border-b border-border">
            <h1 className="font-bold text-base text-foreground">Messages</h1>
            <button
              type="button"
              onClick={() => setNewDMOpen(true)}
              aria-label="Start a conversation"
              className="rounded-lg p-1.5 text-foreground hover:bg-secondary transition-colors"
            >
              <Edit size={18} />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto">
            {loading && conversations.length === 0 && (
              <>
                <ConversationRowSkeleton />
                <ConversationRowSkeleton />
                <ConversationRowSkeleton />
              </>
            )}

            {error && conversations.length === 0 && (
              <div className="p-6 text-center space-y-2">
                <p className="text-xs text-muted-foreground">{classifyApolloError(error).message}</p>
                <button
                  type="button"
                  onClick={() => void refetch()}
                  className="text-xs font-semibold hover:underline"
                  style={{ color: "var(--color-brand)" }}
                >
                  Retry
                </button>
              </div>
            )}

            {conversations
              .slice()
              .sort((a, b) => new Date(b.lastMessageAt ?? 0).getTime() - new Date(a.lastMessageAt ?? 0).getTime())
              .map((conv: any) => {
                const other = conv.participants.find((p: any) => p.id !== viewerId) ?? conv.participants[0];
                const isActive = conv.id === activeConvId;
                const lastMsg = conv.lastMessage;
                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => selectConversation(conv.id)}
                    className={cn(
                      "flex w-full items-center gap-3 px-4 py-3 hover:bg-secondary transition-colors text-left",
                      isActive && "bg-secondary"
                    )}
                  >
                    <Avatar src={other?.avatarUrl} alt={other?.displayName ?? "?"} size={44} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className={cn("text-sm truncate text-foreground", conv.unreadCount > 0 ? "font-bold" : "font-medium")}>
                          {other?.displayName ?? "Member"}
                        </span>
                        {lastMsg && (
                          <span className="text-[11px] shrink-0 text-muted-foreground">
                            {relTime(lastMsg.createdAt)}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <p className={cn("text-xs truncate text-muted-foreground", conv.unreadCount > 0 && "font-semibold text-foreground")}>
                          {lastMsg
                            ? lastMsg.sender.id === viewerId
                              ? `You: ${lastMsg.content}`
                              : lastMsg.content
                            : "No messages yet"}
                        </p>
                        {conv.unreadCount > 0 && (
                          <span className="shrink-0 h-2 w-2 rounded-full bg-primary" />
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}

            {!loading && !error && conversations.length === 0 && (
              <div className="flex flex-col items-center py-16 px-6 text-center gap-3">
                <MessageCircle size={28} className="text-muted-foreground" strokeWidth={1.6} />
                <p className="font-semibold text-sm text-foreground">No conversations yet.</p>
                <button
                  type="button"
                  onClick={() => setNewDMOpen(true)}
                  className="mt-1 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:opacity-90"
                >
                  Start a conversation
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Chat panel */}
        <div className={cn("flex-1 min-w-0", !activeConvId ? "hidden md:flex items-center justify-center" : "flex flex-col")}>
          {activeConvId ? (
            <ChatPanel
              conversationId={activeConvId}
              viewer={viewer}
              participants={activeParticipants}
              onBack={() => {
                setActiveConvId(null);
                router.replace("/messages");
              }}
            />
          ) : (
            <div className="flex flex-col items-center gap-3 px-6 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-border bg-background text-muted-foreground">
                <Send size={24} strokeWidth={1.6} />
              </div>
              <p className="font-semibold text-base text-foreground">No conversations yet.</p>
              <p className="text-sm text-muted-foreground max-w-xs">
                Send a direct message to connect with someone.
              </p>
              <button
                type="button"
                onClick={() => setNewDMOpen(true)}
                className="mt-1 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90"
              >
                Start a conversation
              </button>
            </div>
          )}
        </div>
      </div>

      <NewDMSheet
        open={newDMOpen}
        viewerId={viewerId}
        onClose={() => setNewDMOpen(false)}
        onSelect={(user) => void createConv({ variables: { userId: user.id } })}
      />
    </>
  );
}

export default function MessagesPage() {
  return (
    <Suspense
      fallback={
        <div className="flex justify-center py-16">
          <Loader2 size={24} className="animate-spin text-muted-foreground" />
        </div>
      }
    >
      <MessagesContent />
    </Suspense>
  );
}
