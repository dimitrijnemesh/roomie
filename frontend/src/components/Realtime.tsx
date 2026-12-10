"use client";

import Link from "next/link";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { getSocket, type Message } from "@/lib/chat";
import { matchesApi, type MatchListItem } from "@/lib/matches";

type RealtimeState = {
  /** My matches with `lastMessage` and `unread`, kept fresh by socket events; null until loaded */
  matches: MatchListItem[] | null;
  /** Unread messages in all chats — the badge on «Метчі» and «(2) Roomie» in the tab title */
  unread: number;
  refresh: () => void;
};

const RealtimeContext = createContext<RealtimeState>({ matches: null, unread: 0, refresh: () => undefined });

/** Live matches and unread count for any page inside /app. */
export function useRealtime() {
  return useContext(RealtimeContext);
}

type Toast = { id: number; title: string; text: string; href: string; photo: string | null };

const TOAST_MS = 6000;

/**
 * Listens to the chat socket for the whole app: refreshes the matches list on every event and shows
 * a toast about a new match or message — unless I'm already in that chat. Does nothing until `me` is set.
 */
export function RealtimeProvider({ me, children }: { me: string | null; children: React.ReactNode }) {
  const [matches, setMatches] = useState<MatchListItem[] | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(0);

  const refresh = useCallback(
    () =>
      matchesApi.list().then(
        (list) => {
          setMatches(list);
          return list;
        },
        () => null,
      ),
    [],
  );

  const toast = useCallback((t: Omit<Toast, "id">) => {
    const id = ++nextId.current;
    setToasts((prev) => [...prev.slice(-2), { ...t, id }]);
    setTimeout(() => setToasts((prev) => prev.filter((x) => x.id !== id)), TOAST_MS);
  }, []);

  useEffect(() => {
    if (!me) return;
    const socket = getSocket();
    // Read the address at event time (usePathname here would block prerendering of every /app page).
    const chatOpen = (matchId: string) => window.location.pathname === `/app/matches/${matchId}` && document.visibilityState === "visible";

    const onMessage = (m: Message) => {
      // The open chat marks it read right away; its `message:read` refreshes the list, so the badge doesn't blink +1.
      if (m.authorId !== me && chatOpen(m.matchId)) return;
      refresh().then((list) => {
        if (m.authorId === me || chatOpen(m.matchId)) return;
        const match = list?.find((x) => x.id === m.matchId);
        toast({ title: match?.user.name ?? "Нове повідомлення", text: m.text, href: `/app/matches/${m.matchId}`, photo: match?.user.photo ?? null });
      });
    };
    const onMatch = ({ matchId }: { matchId: string }) => {
      refresh().then((list) => {
        const match = list?.find((x) => x.id === matchId);
        if (!match || chatOpen(matchId)) return;
        toast({ title: `Новий метч з ${match.user.name}!`, text: "Напиши першим 👋", href: `/app/matches/${matchId}`, photo: match.user.photo });
      });
    };
    // I read a chat (here or in another tab) — the unread count goes down.
    const onRead = (e: { readerId: string }) => e.readerId === me && refresh();
    const onChange = () => refresh();
    const onVisible = () => document.visibilityState === "visible" && refresh();

    refresh();
    socket.on("message:new", onMessage);
    socket.on("match:new", onMatch);
    socket.on("message:read", onRead);
    socket.on("match:removed", onChange);
    socket.on("ready", onChange);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      socket.off("message:new", onMessage);
      socket.off("match:new", onMatch);
      socket.off("message:read", onRead);
      socket.off("match:removed", onChange);
      socket.off("ready", onChange);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [me, refresh, toast]);

  const unread = me && matches ? matches.reduce((sum, m) => sum + m.unread, 0) : 0;

  // «(2) Чат — Roomie»: Next sets the page title on navigation, so re-apply the count whenever <title> changes.
  useEffect(() => {
    const apply = () => {
      const base = document.title.replace(/^\(\d+\+?\) /, "");
      const next = unread ? `(${unread > 99 ? "99+" : unread}) ${base}` : base;
      if (document.title !== next) document.title = next;
    };
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(document.head, { subtree: true, childList: true, characterData: true });
    return () => observer.disconnect();
  }, [unread]);

  return (
    <RealtimeContext.Provider value={{ matches: me ? matches : null, unread, refresh }}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-2 top-2 z-50 flex flex-col items-end gap-2 sm:inset-x-auto sm:right-4 sm:top-20">
        {toasts.map((t) => (
          <ToastCard key={t.id} toast={t} onClose={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))} />
        ))}
      </div>
    </RealtimeContext.Provider>
  );
}

function ToastCard({ toast, onClose }: { toast: Toast; onClose: () => void }) {
  return (
    <div role="status" className="pointer-events-auto flex w-full animate-fade-in items-center gap-1 rounded-2xl border border-line/60 bg-white p-2 shadow-float sm:w-80">
      <Link href={toast.href} onClick={onClose} className="flex min-w-0 flex-1 items-center gap-3 rounded-xl p-1 hover:bg-mint-tint/60">
        <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-mint-tint font-display font-bold text-mint-dark">
          {toast.photo ? (
            // eslint-disable-next-line @next/next/no-img-element -- user uploads from the API host
            <img src={toast.photo} alt="" className="size-full object-cover" />
          ) : (
            toast.title.replace(/^Новий метч з /, "").charAt(0).toUpperCase()
          )}
        </span>
        <span className="min-w-0">
          <span className="block truncate font-display text-sm font-bold text-ink">{toast.title}</span>
          <span className="line-clamp-2 text-sm text-body">{toast.text}</span>
        </span>
      </Link>
      <button type="button" onClick={onClose} aria-label="Закрити" className="flex size-8 shrink-0 items-center justify-center rounded-full text-muted hover:bg-mint-tint hover:text-ink">
        <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden>
          <path d="M6 6l12 12M18 6 6 18" />
        </svg>
      </button>
    </div>
  );
}
