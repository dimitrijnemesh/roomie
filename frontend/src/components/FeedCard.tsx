"use client";

import { useState } from "react";
import { DEGREE_LABEL, findFaculty } from "@/lib/academics";
import type { FeedItem } from "@/lib/api";
import { CLEAN_OPTIONS, GUESTS_OPTIONS, HOUSING_OPTIONS, SLEEP_OPTIONS } from "@/lib/profile";

const label = <T,>(opts: readonly { value: T; label: string }[], v: T | undefined) => opts.find((o) => o.value === v)?.label;

/**
 * One student in the feed: photo carousel (tap the left / right half), name, study, habits, budget,
 * compatibility and the «Буст» badge. Swiping itself lives in the feed page.
 */
export function FeedCard({ item }: { item: FeedItem }) {
  const [index, setIndex] = useState(0);
  const photos = item.photos;
  const h = item.habits ?? {};
  const l = item.looking ?? {};

  const chips = [
    label(SLEEP_OPTIONS, h.sleep),
    h.clean !== undefined && `Чистота: ${CLEAN_OPTIONS.find((o) => o.value === h.clean)?.hint.toLowerCase()}`,
    h.smoking !== undefined && (h.smoking ? "Курю" : "Не курю"),
    h.guests && `Гості: ${label(GUESTS_OPTIONS, h.guests)?.toLowerCase()}`,
  ].filter((c): c is string => !!c);

  const faculty = findFaculty(item.university, item.faculty);

  return (
    <article className="flex h-full select-none flex-col overflow-hidden rounded-3xl bg-white shadow-float" aria-label={`Анкета: ${item.name}`}>
      <div className="relative min-h-0 flex-1 bg-mint-tint">
        {photos[index] && (
          // eslint-disable-next-line @next/next/no-img-element -- user uploads from the API host
          <img src={photos[index].url} alt={`Фото ${index + 1} з ${photos.length}: ${item.name}`} draggable={false} className="size-full object-cover" />
        )}

        {/* Which photo is shown */}
        {photos.length > 1 && (
          <div className="absolute inset-x-3 top-3 flex gap-1.5" aria-hidden>
            {photos.map((p, i) => (
              <span key={p.id} className={`h-1 flex-1 rounded-full ${i === index ? "bg-white" : "bg-white/40"}`} />
            ))}
          </div>
        )}

        {/* Tap the left / right half to change the photo */}
        {photos.length > 1 && (
          <>
            <button
              type="button"
              aria-label="Попереднє фото"
              disabled={index === 0}
              onClick={() => setIndex((i) => Math.max(0, i - 1))}
              className="absolute inset-y-0 left-0 w-1/2 cursor-pointer disabled:cursor-default"
            />
            <button
              type="button"
              aria-label="Наступне фото"
              disabled={index === photos.length - 1}
              onClick={() => setIndex((i) => Math.min(photos.length - 1, i + 1))}
              className="absolute inset-y-0 right-0 w-1/2 cursor-pointer disabled:cursor-default"
            />
          </>
        )}

        <div className="pointer-events-none absolute left-3 right-3 top-6 flex items-start justify-between gap-2">
          {item.boosted ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-ink px-3 py-1 text-xs font-bold text-mint-light">
              <svg className="size-3.5" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                <path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z" />
              </svg>
              Буст
            </span>
          ) : (
            <span />
          )}
          <span className="rounded-full bg-white/90 px-3 py-1 text-xs font-bold text-mint-dark">Сумісність {item.compatibility}%</span>
        </div>

        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink/85 to-transparent p-5 pt-16 text-white">
          <h2 className="font-display text-2xl font-bold">
            {item.name}
            {item.age !== null && `, ${item.age}`}
          </h2>
          {item.specialty && (
            <p className="text-on-dark-2">
              {item.specialty}
              {item.course && ` · ${item.course} курс`}
              {item.degree && `, ${DEGREE_LABEL[item.degree]}`}
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-2.5 p-4 sm:p-5">
        {item.faculty && <p className="truncate text-sm text-muted">{faculty?.short ?? item.faculty}</p>}
        {item.bio && <p className="line-clamp-2 text-sm text-body">{item.bio}</p>}
        {chips.length > 0 && (
          <ul className="flex flex-wrap gap-1.5">
            {chips.map((c) => (
              <li key={c} className="rounded-full bg-mint-tint px-2.5 py-0.5 text-xs text-ink sm:text-sm">
                {c}
              </li>
            ))}
          </ul>
        )}
        {(l.housing || l.budget) && (
          <p className="text-sm text-muted">
            {label(HOUSING_OPTIONS, l.housing)}
            {l.budget && ` · ${l.budget[0]}–${l.budget[1]} грн`}
            {l.district ? ` · ${l.district}` : ""}
          </p>
        )}
      </div>
    </article>
  );
}
