"use client";

import { useEffect, useMemo } from "react";
import { useQuery, useMutation } from "@apollo/client/react";
import { useSession } from "next-auth/react";
import { NotificationItem } from "@/components/notifications/NotificationItem";
import { EmptyState } from "@/components/ui/EmptyState";
import { GET_NOTIFICATIONS } from "@/lib/gql/queries";
import { MARK_NOTIFICATIONS_READ } from "@/lib/gql/mutations";
import { ON_NOTIFICATION_RECEIVED } from "@/lib/gql/subscriptions";
import { classifyApolloError } from "@/lib/error-utils";
import { Bell, Loader2, CheckCheck, RefreshCw } from "lucide-react";

export default function NotificationsPage() {
  const { data: session } = useSession();
  const viewer = session?.user as { id?: string; _id?: string } | undefined;

  const { data, loading, error, fetchMore, subscribeToMore, refetch } = useQuery<any>(
    GET_NOTIFICATIONS,
    {
      variables: { limit: 20 },
      skip: !viewer,
    }
  );

  const [markRead, { loading: marking }] = useMutation(MARK_NOTIFICATIONS_READ, {
    refetchQueries: [{ query: GET_NOTIFICATIONS, variables: { limit: 20 } }],
  });

  useEffect(() => {
    if (!viewer) return;
    return subscribeToMore({
      document: ON_NOTIFICATION_RECEIVED,
      updateQuery(prev: any, { subscriptionData }: any) {
        const newNotif = subscriptionData.data?.notificationReceived;
        if (!newNotif) return prev;
        const existing = prev.notifications?.edges ?? [];
        if (existing.some((n: any) => n.id === newNotif.id)) return prev;
        return {
          ...prev,
          notifications: {
            ...prev.notifications,
            edges: [newNotif, ...existing],
            unreadCount: (prev.notifications?.unreadCount ?? 0) + 1,
          },
        };
      },
    });
  }, [viewer, subscribeToMore]);

  const pageInfo = data?.notifications?.pageInfo;
  const unreadCount = data?.notifications?.unreadCount ?? 0;

  const edges = useMemo(() => {
    const rawEdges: any[] = data?.notifications?.edges ?? [];
    const seen = new Set<string>();
    return rawEdges.filter((n) => {
      if (!n?.id || seen.has(n.id)) return false;
      seen.add(n.id);
      return true;
    });
  }, [data]);

  return (
    <div>
      <header className="sticky top-0 z-10 border-b border-border bg-card/85 backdrop-blur-md px-4 py-3">
        <div className="flex items-center justify-between">
          <h1 className="text-lg font-bold tracking-tight">Notifications</h1>
          {unreadCount > 0 && (
            <button
              type="button"
              disabled={marking}
              onClick={() => void markRead()}
              className="flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold text-primary hover:bg-accent transition-colors disabled:opacity-60"
            >
              <CheckCheck size={14} />
              Mark all read
            </button>
          )}
        </div>
      </header>

      {loading && edges.length === 0 && (
        <div className="flex justify-center py-12">
          <Loader2 size={24} className="animate-spin text-primary" />
        </div>
      )}

      {error && edges.length === 0 && (
        <EmptyState
          icon={RefreshCw}
          title="Couldn't load notifications"
          description={classifyApolloError(error).message}
          action={{ label: "Try again", onClick: () => void refetch() }}
        />
      )}

      {edges.map((n: any) => (
        <NotificationItem key={n.id} notification={n} />
      ))}

      {pageInfo?.hasNextPage && (
        <button
          type="button"
          onClick={() => void fetchMore({ variables: { limit: 20, cursor: pageInfo.endCursor } })}
          className="w-full py-4 text-sm text-primary hover:underline"
        >
          Load more
        </button>
      )}

      {!loading && !error && edges.length === 0 && (
        <EmptyState
          icon={Bell}
          title="You're all caught up."
          description="Follows, likes, and comments on your posts will appear here."
        />
      )}
    </div>
  );
}
