"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { PageLoading, useApp } from "@/components/AppShell";
import { ActionsMenu, ModerationDialog, type ModerationAction } from "@/components/Moderation";
import { ProfileCard } from "@/components/ProfileCard";
import { useRealtime } from "@/components/Realtime";
import { Alert, Button, ButtonLink, Spinner } from "@/components/ui";
import { ApiError, type Profile } from "@/lib/api";
import {
  MESSAGE_MAX,
  chatApi,
  dayLabel,
  getSocket,
  isNewDay,
  messageTime,
  sendMessage,
  usersApi,
  type Message,
} from "@/lib/chat";
import { matchesApi, type MatchListItem } from "@/lib/matches";

/** A message I typed that the server hasn't confirmed yet (or that failed to send). */
type Pending = { tempId: string; text: string; failed?: string };

/** Keeps the list sorted by time and without duplicates (a message can come both in the answer and as `message:new`). */
function merge(list: Message[], more: Message[]) {
  const byId = new Map(list.map((m) => [m.id, m]));
  for (const m of more) byId.set(m.id, { ...byId.get(m.id), ...m });
  return [...byId.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
}

/**
 * /app/matches/[id] — the chat with one match: history (older pages load when you scroll up),
 * new messages in real time over Socket.IO, «друкує…» and read ticks. If the socket is down,
 * messages go through REST. «⋯» — report, block or remove the match.
 */
export function Chat({ matchId }: { matchId: string }) {
  const app = useApp();
  const router = useRouter();
  const { refresh } = useRealtime();
  const me = app?.user.id;

  /** undefined — loading, null — no such match (or not mine) */
  const [match, setMatch] = useState<MatchListItem | null>();
  const [messages, setMessages] = useState<Message[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState<Pending[]>([]);
  const [typing, setTyping] = useState(false);
  const [online, setOnline] = useState(true);
  const [removed, setRemoved] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [action, setAction] = useState<ModerationAction | null>(null);

  const listRef = useRef<HTMLDivElement>(null);
  /** What the next render should do with the scroll: jump to the bottom, or keep the view after older messages were added on top. */
  const scrollIntent = useRef<"bottom" | { height: number; top: number } | null>(null);

  const markRead = useCallback(() => {
    // Refresh the matches list after reading, so «Метчі» badge and last message are up to date.
    if (document.visibilityState === "visible") chatApi.read(matchId).then(refresh, () => undefined);
  }, [matchId, refresh]);

  const load = useCallback(() => {
    Promise.all([matchesApi.list(), chatApi.history(matchId)]).then(
      ([list, page]) => {
        setError(undefined);
        setMatch(list.find((m) => m.id === matchId) ?? null);
        scrollIntent.current = "bottom";
        setMessages(page.items);
        setHasMore(page.hasMore);
        markRead();
      },
      (e) => {
        if (e instanceof ApiError && (e.status === 403 || e.status === 404)) setMatch(null);
        else setError(e instanceof ApiError ? e.message : "Не вдалося відкрити чат, спробуй ще раз");
      },
    );
  }, [matchId, markRead]);

  useEffect(() => {
    if (app) load();
  }, [app, load]);

  // Real time: new messages, read ticks, «друкує…», the match being removed.
  useEffect(() => {
    if (!me) return;
    const socket = getSocket();
    let typingTimer: ReturnType<typeof setTimeout> | undefined;

    const onNew = (m: Message) => {
      if (m.matchId !== matchId) return;
      const list = listRef.current;
      const nearBottom = !list || list.scrollHeight - list.scrollTop - list.clientHeight < 120;
      if (nearBottom || m.authorId === me) scrollIntent.current = "bottom";
      setMessages((prev) => merge(prev, [m]));
      if (m.authorId !== me) {
        setTyping(false);
        markRead();
      }
    };
    const onRead = (e: { matchId: string; readerId: string; readAt: string }) => {
      if (e.matchId !== matchId || e.readerId === me) return;
      setMessages((prev) => prev.map((m) => (m.authorId === me && !m.readAt && m.createdAt <= e.readAt ? { ...m, readAt: e.readAt } : m)));
    };
    const onTyping = (e: { matchId: string; userId: string; isTyping: boolean }) => {
      if (e.matchId !== matchId || e.userId === me) return;
      setTyping(e.isTyping);
      clearTimeout(typingTimer);
      // If «stopped typing» never comes (the other tab closed), hide it anyway.
      if (e.isTyping) typingTimer = setTimeout(() => setTyping(false), 6000);
    };
    const onRemoved = (e: { matchId: string }) => e.matchId === matchId && setRemoved(true);
    // After a reconnect: fetch the newest page so nothing sent meanwhile is missed.
    const onReady = () => {
      setOnline(true);
      chatApi.history(matchId).then((page) => setMessages((prev) => merge(prev, page.items)), () => undefined);
    };
    const onDown = () => setOnline(false);

    socket.on("message:new", onNew);
    socket.on("message:read", onRead);
    socket.on("typing", onTyping);
    socket.on("match:removed", onRemoved);
    socket.on("ready", onReady);
    socket.on("disconnect", onDown);
    socket.on("connect_error", onDown);
    const onVisible = () => document.visibilityState === "visible" && markRead();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(typingTimer);
      socket.off("message:new", onNew);
      socket.off("message:read", onRead);
      socket.off("typing", onTyping);
      socket.off("match:removed", onRemoved);
      socket.off("ready", onReady);
      socket.off("disconnect", onDown);
      socket.off("connect_error", onDown);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [me, matchId, markRead]);

  useLayoutEffect(() => {
    const list = listRef.current;
    const intent = scrollIntent.current;
    if (!list || !intent) return;
    if (intent === "bottom") list.scrollTop = list.scrollHeight;
    else list.scrollTop = intent.top + (list.scrollHeight - intent.height);
    scrollIntent.current = null;
  }, [messages, pending, match]);

  const loadOlder = useCallback(() => {
    if (!hasMore || loadingOlder || !messages[0]) return;
    setLoadingOlder(true);
    chatApi.history(matchId, messages[0].id).then(
      (page) => {
        const list = listRef.current;
        if (list) scrollIntent.current = { height: list.scrollHeight, top: list.scrollTop };
        setMessages((prev) => merge(prev, page.items));
        setHasMore(page.hasMore);
        setLoadingOlder(false);
      },
      () => setLoadingOlder(false),
    );
  }, [hasMore, loadingOlder, matchId, messages]);

  const send = useCallback(
    (text: string, retryOf?: string) => {
      const tempId = retryOf ?? `tmp-${Date.now()}-${Math.random()}`;
      scrollIntent.current = "bottom";
      setPending((prev) => (retryOf ? prev.map((p) => (p.tempId === tempId ? { ...p, failed: undefined } : p)) : [...prev, { tempId, text }]));
      sendMessage(matchId, text).then(
        (m) => {
          setPending((prev) => prev.filter((p) => p.tempId !== tempId));
          setMessages((prev) => merge(prev, [m]));
        },
        (e: Error) => setPending((prev) => prev.map((p) => (p.tempId === tempId ? { ...p, failed: e.message || "Не надіслано" } : p))),
      );
    },
    [matchId],
  );

  if (!app || (match === undefined && !error)) return <PageLoading />;

  if (error) {
    return (
      <main className="mx-auto w-full max-w-2xl px-4 py-12">
        <Alert
          action={
            <Button
              onClick={() => {
                setError(undefined);
                load();
              }}
              className="px-5 py-2"
            >
              Спробувати ще раз
            </Button>
          }
        >
          {error}
        </Alert>
      </main>
    );
  }

  if (!match) {
    return (
      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <div className="w-full max-w-md animate-rise rounded-3xl bg-white p-8 text-center shadow-float">
          <h1 className="font-display text-2xl font-bold">Чат не знайдено</h1>
          <p className="mt-3 text-body">Можливо, метч прибрали або посилання неправильне.</p>
          <ButtonLink href="/app/matches" className="mt-6">
            До метчів
          </ButtonLink>
        </div>
      </main>
    );
  }

  const person = match.user;

  return (
    <main className="mx-auto flex h-[calc(100dvh-140px)] w-full max-w-3xl flex-col sm:h-[calc(100dvh-72px)] sm:px-6 sm:py-4">
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-white sm:rounded-3xl sm:shadow-float">
        {/* Header: back, who I'm talking to (opens their profile) */}
        <header className="flex items-center gap-2 border-b border-line/60 px-2 py-2 sm:px-4">
          <Link
            href="/app/matches"
            aria-label="До списку метчів"
            className="flex size-10 shrink-0 items-center justify-center rounded-full text-muted hover:bg-mint-tint hover:text-ink"
          >
            <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M15 5l-7 7 7 7" />
            </svg>
          </Link>
          <button
            type="button"
            onClick={() => setProfileOpen(true)}
            className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl p-1 text-left hover:bg-mint-tint/60 focus-visible:outline-3 focus-visible:outline-mint-dark"
            aria-label={`Анкета: ${person.name}`}
          >
            <div className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-mint-tint font-display font-bold text-mint-dark">
              {person.photo ? (
                // eslint-disable-next-line @next/next/no-img-element -- user uploads from the API host
                <img src={person.photo} alt="" className="size-full object-cover" />
              ) : (
                person.name.charAt(0).toUpperCase()
              )}
            </div>
            <div className="min-w-0">
              <p className="truncate font-display font-bold text-ink">
                {person.name}
                {person.age !== null && <span className="font-sans font-normal text-muted">, {person.age}</span>}
              </p>
              <p className={`truncate text-sm ${typing ? "text-mint-dark" : "text-muted"}`} aria-live="polite">
                {typing ? "друкує…" : !online ? "Перепідключаюсь…" : "Відкрити анкету"}
              </p>
            </div>
          </button>
          {!removed && <ActionsMenu onPick={setAction} />}
        </header>

        {/* Messages */}
        <div
          ref={listRef}
          onScroll={(e) => e.currentTarget.scrollTop < 80 && loadOlder()}
          className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto bg-paper px-3 py-4 sm:px-5"
          role="log"
          aria-label={`Листування з ${person.name}`}
        >
          {hasMore && (
            <div className="flex justify-center py-2">
              {loadingOlder ? (
                <Spinner className="size-5 text-mint-dark" />
              ) : (
                <button type="button" onClick={loadOlder} className="text-sm font-medium text-mint-dark hover:underline">
                  Старіші повідомлення
                </button>
              )}
            </div>
          )}

          {messages.length === 0 && pending.length === 0 && (
            <div className="m-auto max-w-xs text-center">
              <p className="text-4xl" aria-hidden>
                👋
              </p>
              <p className="mt-3 font-display font-bold">Це метч!</p>
              <p className="mt-1 text-sm text-body">Напиши першим — наприклад, де шукаєш житло і з якого місяця.</p>
            </div>
          )}

          {messages.map((m, i) => (
            <Fragment key={m.id}>
              {(i === 0 || isNewDay(messages[i - 1].createdAt, m.createdAt)) && <DaySeparator iso={m.createdAt} />}
              <Bubble mine={m.authorId === me} text={m.text} time={messageTime(m.createdAt)} read={!!m.readAt} />
            </Fragment>
          ))}

          {pending.map((p) => (
            <Bubble
              key={p.tempId}
              mine
              text={p.text}
              pending={!p.failed}
              failed={p.failed}
              onRetry={() => send(p.text, p.tempId)}
              onDiscard={() => setPending((prev) => prev.filter((x) => x.tempId !== p.tempId))}
            />
          ))}
        </div>

        {removed ? (
          <div className="border-t border-line/60 p-4 text-center">
            <p className="text-body">Цей метч прибрано — листування більше недоступне.</p>
            <ButtonLink href="/app/matches" className="mt-3 px-5 py-2">
              До метчів
            </ButtonLink>
          </div>
        ) : (
          <Composer matchId={matchId} onSend={send} />
        )}
      </div>

      {profileOpen && (
        <ProfileSheet
          userId={person.id}
          name={person.name}
          onClose={() => setProfileOpen(false)}
          onAction={
            removed
              ? undefined
              : (a) => {
                  setProfileOpen(false);
                  setAction(a);
                }
          }
        />
      )}

      {action && (
        <ModerationDialog
          action={action}
          person={person}
          matchId={matchId}
          onClose={() => setAction(null)}
          onDone={() => {
            refresh();
            router.replace("/app/matches");
          }}
        />
      )}
    </main>
  );
}

function DaySeparator({ iso }: { iso: string }) {
  return (
    <div className="my-3 flex justify-center" role="separator">
      <span className="rounded-full bg-mint-tint px-3 py-1 text-xs font-medium text-mint-dark">{dayLabel(iso)}</span>
    </div>
  );
}

function Bubble({
  mine,
  text,
  time,
  read,
  pending,
  failed,
  onRetry,
  onDiscard,
}: {
  mine: boolean;
  text: string;
  time?: string;
  read?: boolean;
  pending?: boolean;
  failed?: string;
  onRetry?: () => void;
  onDiscard?: () => void;
}) {
  return (
    <div className={`flex flex-col ${mine ? "items-end" : "items-start"}`}>
      <div
        className={`max-w-[80%] whitespace-pre-wrap break-words rounded-3xl px-4 py-2 sm:max-w-[70%] ${
          mine ? "rounded-br-md bg-mint text-ink" : "rounded-bl-md border border-line/60 bg-white text-ink"
        } ${pending ? "opacity-60" : ""} ${failed ? "border-2 border-warning" : ""}`}
      >
        {text}
        {time && (
          <span className={`ml-2 inline-flex translate-y-0.5 items-center gap-0.5 text-[11px] ${mine ? "text-ink/60" : "text-muted"}`}>
            {time}
            {mine && <Ticks read={!!read} />}
          </span>
        )}
      </div>
      {pending && <span className="mt-0.5 text-xs text-muted">Надсилаю…</span>}
      {failed && (
        <span className="mt-0.5 flex gap-3 text-xs text-warning" role="alert">
          {failed}
          <button type="button" onClick={onRetry} className="font-medium underline">
            Повторити
          </button>
          <button type="button" onClick={onDiscard} className="font-medium underline">
            Видалити
          </button>
        </span>
      )}
    </div>
  );
}

/** ✓ — sent, ✓✓ — read. */
function Ticks({ read }: { read: boolean }) {
  return (
    <svg className={`h-3 w-4 ${read ? "text-mint-dark" : ""}`} viewBox="0 0 18 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" role="img" aria-label={read ? "Прочитано" : "Надіслано"}>
      <path d="M1 6.5 4.5 10 11 2" />
      {read && <path d="M7.5 9.5 8 10l6.5-8" />}
    </svg>
  );
}

/** The input: Enter sends, Shift+Enter makes a new line, «друкує…» goes to the other person while I type. */
function Composer({ matchId, onSend }: { matchId: string; onSend: (text: string) => void }) {
  const [text, setText] = useState("");
  const ref = useRef<HTMLTextAreaElement>(null);
  const typingSent = useRef(false);
  const stopTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const setTypingState = useCallback(
    (isTyping: boolean) => {
      if (typingSent.current === isTyping) return;
      typingSent.current = isTyping;
      const socket = getSocket();
      if (socket.connected) socket.emit("typing", { matchId, isTyping });
    },
    [matchId],
  );

  useEffect(
    () => () => {
      clearTimeout(stopTimer.current);
      setTypingState(false);
    },
    [setTypingState],
  );

  // The field grows with the text, up to about 5 lines.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  }, [text]);

  function submit() {
    const value = text.trim();
    if (!value) return;
    onSend(value);
    setText("");
    clearTimeout(stopTimer.current);
    setTypingState(false);
    ref.current?.focus();
  }

  return (
    <form
      className="flex items-end gap-2 border-t border-line/60 p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:p-3"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <div className="relative flex-1">
        <label htmlFor="chat-input" className="sr-only">
          Повідомлення
        </label>
        <textarea
          id="chat-input"
          ref={ref}
          rows={1}
          value={text}
          maxLength={MESSAGE_MAX}
          placeholder="Повідомлення…"
          onChange={(e) => {
            setText(e.target.value);
            setTypingState(e.target.value.length > 0);
            clearTimeout(stopTimer.current);
            stopTimer.current = setTimeout(() => setTypingState(false), 2500);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              submit();
            }
          }}
          className="block max-h-[140px] w-full resize-none rounded-[20px] border-2 border-line bg-white px-4 py-2.5 text-ink outline-none transition-colors placeholder:text-muted/70 focus:border-mint"
        />
        {text.length > MESSAGE_MAX - 200 && (
          <span className="absolute -top-5 right-2 text-xs text-muted" aria-live="polite">
            {text.length}/{MESSAGE_MAX}
          </span>
        )}
      </div>
      <button
        type="submit"
        disabled={!text.trim()}
        aria-label="Надіслати"
        className="flex size-11 shrink-0 items-center justify-center rounded-full bg-mint text-ink transition-colors hover:bg-[#35b98a] focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-mint-dark disabled:opacity-40"
      >
        <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M5 12h13M13 6l6 6-6 6" />
        </svg>
      </button>
    </form>
  );
}

/** The other person's profile on top of the chat (`GET /users/:id`). */
function ProfileSheet({
  userId,
  name,
  onClose,
  onAction,
}: {
  userId: string;
  name: string;
  onClose: () => void;
  onAction?: (a: ModerationAction) => void;
}) {
  const [profile, setProfile] = useState<Profile | null>();
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    usersApi.get(userId).then(setProfile, () => setProfile(null));
  }, [userId]);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-ink/40 sm:items-center sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Анкета: ${name}`}
        onClick={(e) => e.stopPropagation()}
        className="relative flex max-h-[92dvh] w-full max-w-sm animate-rise flex-col overflow-y-auto rounded-t-3xl [animation-delay:0s] sm:rounded-3xl"
      >
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          aria-label="Закрити анкету"
          className="absolute right-3 top-3 z-10 flex size-10 items-center justify-center rounded-full bg-white/90 text-ink shadow-float hover:bg-white"
        >
          <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden>
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
        {profile === undefined ? (
          <div className="flex h-64 items-center justify-center rounded-3xl bg-white text-mint-dark">
            <Spinner className="size-8" />
          </div>
        ) : profile === null ? (
          <div className="rounded-3xl bg-white p-8 text-center text-body">Анкета недоступна.</div>
        ) : (
          <ProfileCard profile={profile} className="max-w-none" />
        )}
        {onAction && profile && (
          <div className="mt-2 flex gap-2 rounded-3xl bg-white p-3">
            <button type="button" onClick={() => onAction("report")} className="flex-1 rounded-full border-2 border-line py-2.5 font-medium text-ink hover:border-mint">
              Поскаржитись
            </button>
            <button type="button" onClick={() => onAction("block")} className="flex-1 rounded-full border-2 border-line py-2.5 font-medium text-warning hover:border-warning">
              Заблокувати
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
