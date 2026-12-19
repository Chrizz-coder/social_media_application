"use client";

import { useQuery } from "@apollo/client/react";
import { useSession } from "next-auth/react";
import { GET_POST_ANALYTICS, GET_USER_POSTS } from "@/lib/gql/queries";
import { EmptyState } from "@/components/ui/EmptyState";
import { useState } from "react";
import { Loader2, TrendingUp, Eye, Users, Bookmark, Heart, MessageCircle, ChevronDown, BarChart2 } from "lucide-react";
import {
  ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip,
} from "recharts";

function StatCard({ label, value, icon: Icon, color }: { label: string; value: number | string; icon: any; color: string }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-5 flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{label}</span>
        <Icon size={16} style={{ color }} />
      </div>
      <span className="text-2xl font-bold text-foreground tabular-nums">{value}</span>
    </div>
  );
}

function ChartCard({ title, data }: { title: string; data: any[]; dataKey: string }) {
  const chartData = data.map((d) => ({
    ...d,
    date: new Date(d.date).toLocaleDateString("en-US", { month: "short", day: "numeric" }),
  }));
  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <h3 className="text-sm font-semibold mb-4 text-foreground">{title}</h3>
      <ResponsiveContainer width="100%" height={180}>
        <LineChart data={chartData} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
          <XAxis dataKey="date" tick={{ fontSize: 11, fill: "var(--color-text-secondary)" }} />
          <YAxis tick={{ fontSize: 11, fill: "var(--color-text-secondary)" }} />
          <Tooltip
            contentStyle={{
              background: "var(--color-surface-elevated)",
              border: "1px solid var(--color-border)",
              borderRadius: 12,
              fontSize: 12,
            }}
            labelStyle={{ color: "var(--color-text-primary)", fontWeight: 600 }}
          />
          <Line type="monotone" dataKey="count" stroke="var(--color-brand)" strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export default function AnalyticsPage() {
  const { data: session, status } = useSession();
  const viewer = session?.user as { username?: string; role?: string } | undefined;
  const username = viewer?.username;

  const [selectedPostId, setSelectedPostId] = useState<string | null>(null);

  const { data: postsData, loading: postsLoading } = useQuery<any>(GET_USER_POSTS, {
    variables: { username, limit: 20 },
    skip: !username,
  });
  const posts: any[] = postsData?.userPosts?.edges ?? [];

  const { data: analyticsData, loading: analyticsLoading } = useQuery<any>(GET_POST_ANALYTICS, {
    variables: { postId: selectedPostId },
    skip: !selectedPostId,
  });
  const analytics = analyticsData?.postAnalytics;

  const isCreator = ["creator", "admin"].includes(viewer?.role ?? "");

  if (status === "loading") {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 size={24} className="animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div>
      <header className="sticky top-0 z-10 border-b border-border bg-card/85 backdrop-blur-md px-4 py-3">
        <div className="flex items-center gap-3">
          <h1 className="text-lg font-bold tracking-tight text-foreground">Analytics</h1>
          {isCreator && (
            <span className="text-xs font-semibold rounded-full px-2.5 py-1 bg-accent text-accent-foreground">
              Creator
            </span>
          )}
        </div>
      </header>

      <div className="px-4 py-6 space-y-6">
        {!postsLoading && posts.length === 0 ? (
          <EmptyState
            icon={BarChart2}
            title="No posts to analyze yet"
            description="Share a post first to view impressions, reach, and engagement metrics."
            action={{ label: "Create a post", href: "/compose" }}
          />
        ) : (
          <>
            <div>
              <label htmlFor="analytics-post-select" className="block text-xs font-semibold mb-2 text-muted-foreground">
                Select a post
              </label>
              <div className="relative">
                <select
                  id="analytics-post-select"
                  value={selectedPostId ?? ""}
                  onChange={(e) => setSelectedPostId(e.target.value || null)}
                  className="w-full appearance-none rounded-xl border border-border bg-card px-4 py-3 pr-10 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                >
                  <option value="">Choose a post…</option>
                  {posts.map((p: any) => (
                    <option key={p.id} value={p.id}>
                      {p.content.slice(0, 60)}{p.content.length > 60 ? "…" : ""}
                    </option>
                  ))}
                </select>
                <ChevronDown size={16} className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-muted-foreground" />
              </div>
              {postsLoading && <p className="text-xs mt-1 text-muted-foreground">Loading your posts…</p>}
            </div>

            {analyticsLoading && (
              <div className="flex justify-center py-16">
                <Loader2 size={26} className="animate-spin text-muted-foreground" />
              </div>
            )}

            {analytics && !analyticsLoading && (
              <>
                <div className="rounded-2xl border border-border bg-card p-4">
                  <p className="text-sm font-semibold text-foreground">{analytics.post.content.slice(0, 120)}</p>
                  <p className="text-xs mt-1 text-muted-foreground">
                    {new Date(analytics.post.createdAt).toLocaleDateString("en-US", {
                      year: "numeric",
                      month: "long",
                      day: "numeric",
                    })}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                  <StatCard label="Impressions" value={analytics.impressions.toLocaleString()} icon={Eye} color="var(--color-interactive)" />
                  <StatCard label="Reach" value={analytics.reach.toLocaleString()} icon={Users} color="var(--color-brand)" />
                  <StatCard label="Saves" value={analytics.saves.toLocaleString()} icon={Bookmark} color="var(--color-text-primary)" />
                  <StatCard label="Engagement" value={`${analytics.engagementRate.toFixed(1)}%`} icon={TrendingUp} color="var(--color-interactive)" />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <StatCard label="Likes" value={analytics.likeCount.toLocaleString()} icon={Heart} color="var(--color-danger)" />
                  <StatCard label="Comments" value={analytics.commentCount.toLocaleString()} icon={MessageCircle} color="var(--color-text-secondary)" />
                </div>

                <div className="space-y-4">
                  <ChartCard title="Reach by day" data={analytics.reachByDay} dataKey="count" />
                  <ChartCard title="Likes by day" data={analytics.likesByDay} dataKey="count" />
                  <ChartCard title="Comments by day" data={analytics.commentsByDay} dataKey="count" />
                </div>
              </>
            )}

            {!selectedPostId && !analyticsLoading && (
              <div className="py-12 text-center text-sm text-muted-foreground">
                Select one of your posts above to view its metrics.
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
