"use client";

import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "framer-motion";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { PageLoading, useApp } from "@/components/AppShell";
import { FeedCard } from "@/components/FeedCard";
import { FeedFiltersPanel } from "@/components/FeedFilters";
import { CardSkeleton, EmptyState } from "@/components/FeedStates";
import { MatchModal } from "@/components/MatchModal";
import { ProfileDetails } from "@/components/ProfileDetails";
import { Alert, Button } from "@/components/ui";
import { ApiError, feedApi, type FeedFilters, type FeedItem, type Match } from "@/lib/api";
import { cleanFilters, countFilters, loadFilters, saveFilters } from "@/lib/feedFilters";
import { FEED_MOCK, mockFeed, mockSwipe } from "@/lib/feedMock";

const BATCH = 10; // cards per `GET /feed`
const REFILL_AT = 3; // load the next batch when this many cards are left
const SWIPE_DISTANCE = 120; // px: drag further than this and let go = swipe
const SWIPE_SPEED = 600; // px/s: a quick flick counts even if it is short

const loadFeed = (limit: number, filters: FeedFilters) => (FEED_MOCK ? mockFeed(limit, filters) : feedApi.list(limit, filters));
const sendSwipe = (id: string, liked: boolean) => (FEED_MOCK ? mockSwipe(id, liked) : feedApi.swipe(id, liked));

/** Typing in a field or using a menu must not swipe. */
function isTyping(target: EventTarget | null) {
  if (!(target instanceof Element)) return false; // e.g. the window itself
  return !!target.closest("input, textarea, select, [contenteditable], [role='menu'], [role='dialog']");
}

/**
 * The feed `/app`: one card at a time. Swipe with a finger or the mouse, the «Ні» / «Так» buttons
 * or the ← → keys. Cards come in batches; the next batch is loaded before the current one runs out.
 */
export function Feed() {
  const app = useApp();
  const ready = !!app;
  const [queue, setQueue] = useState<FeedItem[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [hasMore, setHasMore] = useState(true);
  const [error, setError] = useState<string>();
  const [match, setMatch] = useState<Match | null>(null);
  const [filters, setFilters] = useState<FeedFilters>(loadFilters);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [details, setDetails] = useState<FeedItem | null>(null); // the full profile that is open
  const [offline, setOffline] = useState(false); // the last load failed because there is no connection

  const loading = useRef(false);
  const version = useRef(0); // +1 when filters change: answers to older requests are thrown away
  const busy = useRef(false); // a card is flying away — ignore new swipes until it's gone
  const swiped = useRef(new Set<string>()); // never show a swiped person again, even if a batch returns them
  const dragged = useRef(false);

  // Position of the top card while dragging; rotation and «ТАК» / «НІ» stamps follow it.
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-300, 300], [-12, 12]);
  const yesOpacity = useTransform(x, [30, SWIPE_DISTANCE], [0, 1]);
  const noOpacity = useTransform(x, [-SWIPE_DISTANCE, -30], [1, 0]);
  const nextScale = useTransform(x, [-SWIPE_DISTANCE, 0, SWIPE_DISTANCE], [1, 0.95, 1]);
  const reduceMotion = useReducedMotion();

  const loadMore = useCallback(async () => {
    if (loading.current) return;
    loading.current = true;
    const v = version.current;
    try {
      const { items } = await loadFeed(BATCH, filters);
      if (v !== version.current) return; // filters changed while loading — this batch is for the old ones
      setQueue((q) => {
        const inQueue = new Set(q.map((i) => i.id));
        return [...q, ...items.filter((i) => !inQueue.has(i.id) && !swiped.current.has(i.id))];
      });
      setHasMore(items.length === BATCH);
      setStatus("ready");
      setError(undefined);
      setOffline(false);
    } catch (e) {
      if (v !== version.current) return;
      setError(e instanceof ApiError ? e.message : "Не вдалося завантажити анкети");
      setOffline(e instanceof ApiError && e.status === 0);
      setStatus((s) => (s === "loading" ? "error" : s));
    } finally {
      if (v === version.current) loading.current = false;
    }
  }, [filters]);

  /** New filters: save them, clear the cards and load the feed again (the effect below does it). */
  function applyFilters(next: FeedFilters) {
    const clean = cleanFilters(next, app?.profile.looking ?? null);
    saveFilters(clean);
    version.current++;
    loading.current = false;
    setFiltersOpen(false);
    setQueue([]);
    setHasMore(true);
    setMatch(null);
    setError(undefined);
    setStatus("loading");
    setFilters(clean);
  }

  /** «Спробувати ще раз» / «Перевірити ще раз»: show the skeleton and load again. */
  function retry() {
    setError(undefined);
    setStatus("loading");
    void loadMore();
  }

  // First batch once the user is loaded, and again after the filters change.
  useEffect(() => {
    if (ready) void loadMore();
  }, [ready, loadMore]);

  // Next batch before the cards run out.
  useEffect(() => {
    if (status === "ready" && hasMore && queue.length <= REFILL_AT) void loadMore();
  }, [status, hasMore, queue.length, loadMore]);

  // A new card is on top: put it back in the middle before the browser paints it.
  const topId = queue[0]?.id;
  useLayoutEffect(() => {
    x.set(0);
  }, [topId, x]);

  const swipe = useCallback(
    async (liked: boolean) => {
      const top = queue[0];
      if (!top || busy.current) return;
      busy.current = true;

      // Fly the card off the screen, then show the next one.
      const away = (liked ? 1 : -1) * (window.innerWidth + 200);
      await animate(x, away, { duration: reduceMotion ? 0.12 : 0.3, ease: "easeIn" });
      swiped.current.add(top.id);
      setQueue((q) => q.filter((i) => i.id !== top.id));
      setMatch(null);
      busy.current = false;

      try {
        const res = await sendSwipe(top.id, liked);
        if (res.match) setMatch(res.match); // opens the «Це метч!» window
      } catch (e) {
        if (e instanceof ApiError && e.status === 409) return; // already swiped — nothing to undo
        // Not saved: bring the card back so the swipe can be repeated.
        swiped.current.delete(top.id);
        setQueue((q) => [top, ...q]);
        setError(e instanceof ApiError ? e.message : "Не вдалося зберегти вибір, спробуй ще раз");
      }
    },
    [queue, x, reduceMotion],
  );

  // ← = «Ні», → = «Так»
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || isTyping(e.target)) return;
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        void swipe(e.key === "ArrowRight");
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [swipe]);

  if (!app) return <PageLoading />;

  const [top, next] = queue;
  const activeFilters = countFilters(filters);

  return (
    // overflow-x-clip: a card flying off the screen must not add a horizontal scrollbar
    <main className="flex flex-1 flex-col items-center gap-4 overflow-x-clip px-4 py-4 sm:py-8">
      <div className="flex w-full max-w-sm items-center gap-3">
        {FEED_MOCK ? (
          <p className="flex-1 rounded-2xl bg-mint-tint px-3 py-2 text-xs text-body">Тестові анкети: стрічка ще не підключена до бекенду</p>
        ) : (
          <span className="flex-1" />
        )}
        <button
          type="button"
          onClick={() => setFiltersOpen(true)}
          aria-haspopup="dialog"
          className="inline-flex shrink-0 items-center gap-2 rounded-full border-2 border-line bg-white px-4 py-2 text-sm font-medium text-ink transition-colors hover:border-mint focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-mint-dark"
        >
          <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
            <path d="M4 6h16M7 12h10M10 18h4" />
          </svg>
          Фільтри
          {activeFilters > 0 && (
            <>
              <span className="flex size-5 items-center justify-center rounded-full bg-mint text-xs font-bold" aria-hidden>
                {activeFilters}
              </span>
              <span className="sr-only">, увімкнено: {activeFilters}</span>
            </>
          )}
        </button>
      </div>

      {filtersOpen && (
        <FeedFiltersPanel
          filters={filters}
          looking={app.profile.looking}
          myUniversity={app.profile.university}
          onApply={applyFilters}
          onClose={() => setFiltersOpen(false)}
        />
      )}

      {match && (
        <MatchModal
          match={match}
          me={{ name: app.profile.name, photo: app.profile.photos[0]?.url }}
          onClose={() => setMatch(null)}
        />
      )}

      {details && (
        <ProfileDetails
          item={details}
          onClose={() => setDetails(null)}
          onSwipe={(liked) => {
            setDetails(null);
            void swipe(liked);
          }}
        />
      )}

      {/* A failed swipe while cards are still shown; an empty feed explains the error itself */}
      {error && top && (
        <div className="w-full max-w-sm">
          <Alert>{error}</Alert>
        </div>
      )}

      {/* Card stack */}
      <div className="relative h-[calc(100dvh-280px)] max-h-[620px] min-h-[420px] w-full max-w-sm sm:h-[calc(100dvh-250px)]">

        {next && (
          // `inert`: the card underneath can't be clicked or focused, it's only a preview
          <motion.div className="absolute inset-0" style={{ scale: nextScale }} inert>
            <FeedCard key={next.id} item={next} />
          </motion.div>
        )}

        {top ? (
          <motion.div
            key={top.id}
            className="absolute inset-0 cursor-grab touch-pan-y active:cursor-grabbing"
            style={{ x, rotate }}
            drag="x"
            dragMomentum={false}
            onPointerDown={() => (dragged.current = false)}
            onDragStart={() => (dragged.current = true)}
            onDragEnd={(_, info) => {
              const { offset, velocity } = info;
              if (offset.x > SWIPE_DISTANCE || velocity.x > SWIPE_SPEED) void swipe(true);
              else if (offset.x < -SWIPE_DISTANCE || velocity.x < -SWIPE_SPEED) void swipe(false);
              else animate(x, 0, { type: "spring", stiffness: 400, damping: 30 });
            }}
            // A drag ends with a click — don't let it change the photo.
            onClickCapture={(e) => {
              if (dragged.current) {
                e.stopPropagation();
                e.preventDefault();
              }
            }}
          >
            <FeedCard item={top} onOpen={() => setDetails(top)} />
            <motion.span
              style={{ opacity: yesOpacity }}
              className="pointer-events-none absolute left-6 top-16 -rotate-12 rounded-xl border-4 border-mint px-3 py-1 font-display text-3xl font-extrabold text-mint"
              aria-hidden
            >
              ТАК
            </motion.span>
            <motion.span
              style={{ opacity: noOpacity }}
              className="pointer-events-none absolute right-6 top-16 rotate-12 rounded-xl border-4 border-warning px-3 py-1 font-display text-3xl font-extrabold text-warning"
              aria-hidden
            >
              НІ
            </motion.span>
          </motion.div>
        ) : status === "loading" ? (
          <CardSkeleton />
        ) : error ? (
          <EmptyState
            icon={offline ? "offline" : "error"}
            title={offline ? "Немає зв’язку" : "Не вдалося завантажити анкети"}
            text={offline ? "Перевір інтернет — анкети підвантажаться, щойно зв’язок повернеться." : error}
          >
            <Button onClick={retry}>Спробувати ще раз</Button>
          </EmptyState>
        ) : activeFilters ? (
          <EmptyState icon="search" title="Нікого не знайшли" text="За цими фільтрами анкет немає — спробуй їх змінити.">
            <Button onClick={() => setFiltersOpen(true)}>Змінити фільтри</Button>
            <Button variant="outline" onClick={() => applyFilters({})}>
              Скинути фільтри
            </Button>
          </EmptyState>
        ) : (
          <EmptyState icon="done" title="Анкети закінчились" text="Зазирни пізніше — нові студенти з’являються щодня. Або зміни фільтри.">
            <Button variant="outline" onClick={retry}>
              Перевірити ще раз
            </Button>
            <Button variant="outline" onClick={() => setFiltersOpen(true)}>
              Змінити фільтри
            </Button>
          </EmptyState>
        )}
      </div>

      {top && (
        <div className="flex items-center gap-6">
          <button
            type="button"
            onClick={() => void swipe(false)}
            aria-label={`Ні, пропустити ${top.name}`}
            className="flex size-16 items-center justify-center rounded-full border-2 border-line bg-white text-warning shadow-float transition-transform hover:scale-105 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-mint-dark"
          >
            <svg className="size-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden>
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
          <p className="hidden text-sm text-muted sm:block" aria-hidden>
            ← Ні · Так →
          </p>
          <button
            type="button"
            onClick={() => void swipe(true)}
            aria-label={`Так, сподобався(-лась) ${top.name}`}
            className="flex size-16 items-center justify-center rounded-full bg-mint text-ink shadow-float transition-transform hover:scale-105 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-mint-dark"
          >
            <svg className="size-7" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
              <path d="M12 21s-7.5-4.6-9.3-9.6A5.1 5.1 0 0 1 12 6.6a5.1 5.1 0 0 1 9.3 4.8C19.5 16.4 12 21 12 21Z" />
            </svg>
          </button>
        </div>
      )}
    </main>
  );
}
