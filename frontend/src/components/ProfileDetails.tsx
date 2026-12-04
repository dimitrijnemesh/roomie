"use client";

import { useEffect, useId, useRef } from "react";
import { DEGREE_LABEL } from "@/lib/academics";
import type { FeedItem } from "@/lib/api";
import { CLEAN_OPTIONS, GUESTS_OPTIONS, HOUSING_OPTIONS, ROOMMATE_OPTIONS, SLEEP_OPTIONS } from "@/lib/profile";
import { UNIVERSITY_BY_CODE } from "@/lib/universities";

const label = <T,>(opts: readonly { value: T; label: string }[], v: T | undefined) => opts.find((o) => o.value === v)?.label;

function Row({ name, value }: { name: string; value?: React.ReactNode }) {
  if (value === undefined || value === null || value === "") return null;
  return (
    <div className="flex justify-between gap-4 border-b border-line/60 py-2.5 last:border-0">
      <dt className="text-muted">{name}</dt>
      <dd className="text-right font-medium text-ink">{value}</dd>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="mb-1 text-xs font-bold uppercase tracking-[2px] text-mint-dark">{title}</h3>
      <dl className="text-sm">{children}</dl>
    </section>
  );
}

/**
 * The whole profile of a person from the feed: all photos, «Про себе», study, habits and what they
 * are looking for. «Ні» / «Так» here swipe the same way as on the card.
 */
export function ProfileDetails({
  item,
  onClose,
  onSwipe,
}: {
  item: FeedItem;
  onClose: () => void;
  onSwipe: (liked: boolean) => void;
}) {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const h = item.habits ?? {};
  const l = item.looking ?? {};
  const university = UNIVERSITY_BY_CODE.find((u) => u.code === item.university)?.name;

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
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92dvh] w-full max-w-md animate-rise flex-col overflow-hidden rounded-t-3xl bg-white shadow-float [animation-delay:0s] sm:rounded-3xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-line/60 px-5 py-3">
          <h2 id={titleId} className="font-display text-xl font-bold">
            {item.name}
            {item.age !== null && `, ${item.age}`}
          </h2>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Закрити анкету"
            className="flex size-10 items-center justify-center rounded-full text-muted hover:bg-mint-tint hover:text-ink"
          >
            <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden>
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>

        <div className="flex flex-col gap-6 overflow-y-auto p-5">
          {/* All photos, scroll sideways */}
          {/* shrink-0: inside the scrolling column a sideways-scrolling list would otherwise squash to 0 height */}
          <ul className="-mx-5 flex shrink-0 snap-x snap-mandatory gap-3 overflow-x-auto px-5 pb-1" aria-label="Фото">
            {item.photos.map((p, i) => (
              <li key={p.id} className="w-[78%] shrink-0 snap-center">
                {/* eslint-disable-next-line @next/next/no-img-element -- user uploads from the API host */}
                <img src={p.url} alt={`Фото ${i + 1} з ${item.photos.length}`} className="aspect-[4/5] w-full rounded-2xl bg-mint-tint object-cover" />
              </li>
            ))}
          </ul>

          <div className="flex flex-wrap gap-2">
            <span className="rounded-full bg-mint-tint px-3 py-1 text-sm font-bold text-mint-dark">Сумісність {item.compatibility}%</span>
            {item.boosted && <span className="rounded-full bg-ink px-3 py-1 text-sm font-bold text-mint-light">Буст</span>}
          </div>

          {item.bio && (
            <section>
              <h3 className="mb-1 text-xs font-bold uppercase tracking-[2px] text-mint-dark">Про себе</h3>
              <p className="whitespace-pre-line text-body">{item.bio}</p>
            </section>
          )}

          <Section title="Навчання">
            <Row name="Виш" value={university} />
            <Row name="Факультет" value={item.faculty} />
            <Row name="Спеціальність" value={item.specialty} />
            <Row name="Програма" value={item.specialization} />
            <Row name="Курс" value={item.course && `${item.course}${item.degree ? `, ${DEGREE_LABEL[item.degree]}` : ""}`} />
          </Section>

          <Section title="Звички">
            <Row name="Сон" value={label(SLEEP_OPTIONS, h.sleep)} />
            <Row name="Чистота" value={CLEAN_OPTIONS.find((o) => o.value === h.clean)?.hint} />
            <Row name="Куріння" value={h.smoking === undefined ? undefined : h.smoking ? "Курю" : "Не курю"} />
            <Row name="Гості" value={label(GUESTS_OPTIONS, h.guests)} />
          </Section>

          <Section title="Що шукає">
            <Row name="Сусіда" value={label(ROOMMATE_OPTIONS, l.roommateGender)} />
            <Row name="Житло" value={label(HOUSING_OPTIONS, l.housing)} />
            <Row name="Бюджет" value={l.budget && `${l.budget[0]}–${l.budget[1]} грн`} />
            <Row name="Район" value={l.district} />
          </Section>
        </div>

        <div className="flex gap-3 border-t border-line/60 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <button
            type="button"
            onClick={() => onSwipe(false)}
            className="flex-1 rounded-full border-2 border-line py-3 font-medium text-warning transition-colors hover:border-warning"
          >
            Ні
          </button>
          <button type="button" onClick={() => onSwipe(true)} className="flex-1 rounded-full bg-mint py-3 font-medium text-ink transition-colors hover:bg-[#35b98a]">
            Так
          </button>
        </div>
      </div>
    </div>
  );
}
