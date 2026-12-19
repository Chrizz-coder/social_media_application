"use client";

import { useState, useEffect } from "react";
import { useLazyQuery, useQuery } from "@apollo/client/react";
import { GET_SUGGESTED_USERS, SEARCH } from "@/lib/gql/queries";
import { PostCard } from "@/components/post/PostCard";
import { UserCard } from "@/components/user/UserCard";
import { SearchIcon, Loader2 } from "lucide-react";
import { useSession } from "next-auth/react";

export default function SearchPage() {
  const { data: session } = useSession();
  const viewer = session?.user as { id?: string; _id?: string } | undefined;
  const viewerId = viewer?.id ?? viewer?._id;
  const [q, setQ] = useState("");

  const [search, { data, loading }] = useLazyQuery<any>(SEARCH);
  const { data: suggestedData, loading: loadingSuggested } = useQuery<any>(
    GET_SUGGESTED_USERS,
    { variables: { limit: 10 }, skip: Boolean(q.trim()) }
  );

  useEffect(() => {
    if (!q.trim()) return;
    const t = setTimeout(() => void search({ variables: { query: q.trim(), limit: 10 } }), 350);
    return () => clearTimeout(t);
  }, [q, search]);

  const users = data?.search?.users ?? [];
  const posts = data?.search?.posts ?? [];
  const suggested = suggestedData?.suggestedUsers ?? [];
  const hasQuery = Boolean(q.trim());
  const hasResults = users.length > 0 || posts.length > 0;

  return (
    <div>
      <header className="sticky top-0 z-10 border-b border-border bg-card/85 backdrop-blur-md px-4 py-3">
        <h1 className="text-lg font-bold tracking-tight">Search</h1>
      </header>

      {/* Search input */}
      <div className="border-b border-border px-4 py-3">
        <div className="flex items-center gap-3 rounded-xl border border-input bg-card px-3.5 py-2.5 focus-within:border-primary focus-within:ring-1 focus-within:ring-ring transition-all">
          <SearchIcon size={16} className="text-muted-foreground shrink-0" />
          <input
            autoFocus
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search people or posts…"
            className="flex-1 bg-transparent text-sm placeholder:text-muted-foreground focus:outline-none"
          />
          {loading && <Loader2 size={14} className="animate-spin text-primary shrink-0" />}
        </div>
      </div>

      {hasQuery && !loading && !hasResults && (
        <div className="py-12 text-center text-sm text-muted-foreground">
          No results for &ldquo;{q}&rdquo;.
        </div>
      )}

      {hasQuery && users.length > 0 && (
        <section>
          <p className="px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            People
          </p>
          {users.map((u: any) => (
            <UserCard key={u.id} user={u} viewerId={viewerId} />
          ))}
        </section>
      )}

      {hasQuery && posts.length > 0 && (
        <section>
          <p className="px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground border-t border-border">
            Posts
          </p>
          {posts.map((p: any) => (
            <PostCard key={p.id} post={p} viewerId={viewerId} />
          ))}
        </section>
      )}

      {!hasQuery && (
        <section>
          <p className="px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground border-b border-border">
            People to discover
          </p>
          {loadingSuggested ? (
            <div className="flex justify-center py-12">
              <Loader2 size={22} className="animate-spin text-muted-foreground" />
            </div>
          ) : suggested.length === 0 ? (
            <div className="py-14 text-center text-sm text-muted-foreground">
              Start typing to search people and posts.
            </div>
          ) : (
            suggested.map((u: any) => (
              <UserCard
                key={u.id}
                user={{ ...u, followerCount: u.followerCount ?? 0 }}
                viewerId={viewerId}
              />
            ))
          )}
        </section>
      )}
    </div>
  );
}
