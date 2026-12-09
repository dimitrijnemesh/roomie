"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { PageLoading, useApp } from "@/components/AppShell";
import { useRealtime } from "@/components/Realtime";
import { Alert, Button, ButtonLink } from "@/components/ui";
import { ApiError } from "@/lib/api";
import { matchesApi, shortTime, type MatchListItem } from "@/lib/matches";

/** /app/matches — people who liked me back, newest activity first. A row opens the chat. */
export function Matches() {
  const app = useApp();
  const [items, setItems] = useState<MatchListItem[] | null>(null);
  const [error, setError] = useState<string>();
  // New messages and matches arrive over the socket — the shared live list replaces the one loaded here.
  const live = useRealtime().matches;
  const list = live ?? items;

  const load = useCallback(
    () =>
      matchesApi.list().then(
        (list) => {
          setItems(list);
          setError(undefined);
        },
        (e) => setError(e instanceof ApiError ? e.message : "Не вдалося завантажити метчі, спробуй ще раз"),
      ),
    [],
  );

  useEffect(() => {
    if (!app) return;
    load();
    // Someone may have matched with me in another tab — refresh when I come back.
    const onVisible = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [app, load]);

  if (!app) return <PageLoading />;

  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-8 sm:px-6 sm:py-12">
      <div className="animate-rise">
        <p className="text-xs font-bold uppercase tracking-[2px] text-mint-dark">Взаємні лайки</p>
        <h1 className="mt-2 font-display text-2xl font-bold sm:text-3xl">Метчі</h1>
      </div>

      <div className="mt-8">
        {error && !list ? (
          <Alert action={<Button onClick={load} className="px-5 py-2">Спробувати ще раз</Button>}>{error}</Alert>
        ) : !list ? (
          <ListSkeleton />
        ) : list.length === 0 ? (
          <Empty />
        ) : (
          <ul className="flex animate-rise flex-col gap-2" aria-label="Мої метчі">
            {list.map((m) => (
              <li key={m.id}>
                <MatchRow match={m} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}

function MatchRow({ match }: { match: MatchListItem }) {
  const { user, lastMessage, unread } = match;
  const preview = lastMessage ? `${lastMessage.mine ? "Ти: " : ""}${lastMessage.text}` : "Новий метч — напиши першим 👋";

  return (
    <Link
      href={`/app/matches/${match.id}`}
      className="flex items-center gap-4 rounded-3xl bg-white p-3 pr-4 shadow-float transition-colors hover:bg-mint-tint/60 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-mint-dark sm:p-4"
    >
      <Avatar name={user.name} photo={user.photo} />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-3">
          <p className="truncate font-display font-bold text-ink">
            {user.name}
            {user.age !== null && <span className="font-sans font-normal text-muted">, {user.age}</span>}
          </p>
          <time dateTime={match.lastActivityAt} className="shrink-0 text-xs text-muted">
            {shortTime(match.lastActivityAt)}
          </time>
        </div>
        <div className="mt-0.5 flex items-center justify-between gap-3">
          <p className={`truncate text-sm ${unread ? "font-medium text-ink" : lastMessage ? "text-body" : "text-mint-dark"}`}>{preview}</p>
          {unread > 0 && (
            <span
              className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-mint px-1.5 text-xs font-bold text-ink"
              aria-label={`${unread} непрочитаних`}
            >
              {unread > 99 ? "99+" : unread}
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}

function Avatar({ name, photo }: { name: string; photo: string | null }) {
  return (
    <div className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-mint-tint font-display text-xl font-bold text-mint-dark">
      {photo ? (
        // eslint-disable-next-line @next/next/no-img-element -- user uploads from the API host
        <img src={photo} alt="" className="size-full object-cover" />
      ) : (
        name.charAt(0).toUpperCase()
      )}
    </div>
  );
}

function ListSkeleton() {
  return (
    <ul className="flex flex-col gap-2" role="status" aria-label="Завантаження">
      {[0, 1, 2].map((i) => (
        <li key={i} className="flex items-center gap-4 rounded-3xl bg-white p-4 shadow-float">
          <div className="size-14 animate-pulse rounded-2xl bg-mint-tint" />
          <div className="flex-1 space-y-2">
            <div className="h-4 w-1/3 animate-pulse rounded-full bg-mint-tint" />
            <div className="h-3 w-2/3 animate-pulse rounded-full bg-mint-tint/70" />
          </div>
        </li>
      ))}
    </ul>
  );
}

function Empty() {
  return (
    <div className="animate-rise rounded-3xl bg-white p-8 text-center shadow-float">
      <p className="text-4xl" aria-hidden>
        🤝
      </p>
      <h2 className="mt-3 font-display text-xl font-bold">Метчів ще немає</h2>
      <p className="mt-2 text-body">Коли хтось, кому ти сказав «Так», відповість тим самим, ця людина з’явиться тут.</p>
      <ButtonLink href="/app" className="mt-6">
        До стрічки
      </ButtonLink>
    </div>
  );
}
