"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ChoiceChips } from "@/components/ChoiceChips";
import { Button, FieldError, inputClass } from "@/components/ui";
import type { FeedFilters, Looking } from "@/lib/api";
import { COURSE_OPTIONS, HOUSING_OPTIONS, ROOMMATE_OPTIONS, validateBudget } from "@/lib/profile";
import { UNIVERSITY_BY_CODE } from "@/lib/universities";

const selectClass = `${inputClass()} appearance-none bg-[url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%230F7A5F' stroke-width='2.5'><path d='m6 9 6 6 6-6'/></svg>")] bg-[length:20px] bg-[right_14px_center] bg-no-repeat pr-11`;

/**
 * «Фільтри» panel for the feed. Empty «Кого шукаю», житло and бюджет mean «як в анкеті»,
 * so they start with the values from the user's own profile.
 */
export function FeedFiltersPanel({
  filters,
  looking,
  myUniversity,
  onApply,
  onClose,
}: {
  filters: FeedFilters;
  looking: Looking | null;
  myUniversity: string;
  onApply: (f: FeedFilters) => void;
  onClose: () => void;
}) {
  const titleId = useId();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [university, setUniversity] = useState(filters.university ?? "");
  const [roommate, setRoommate] = useState(filters.roommateGender ?? looking?.roommateGender);
  const [housing, setHousing] = useState(filters.housing ?? looking?.housing);
  const [from, setFrom] = useState(String(filters.budgetFrom ?? looking?.budget?.[0] ?? ""));
  const [to, setTo] = useState(String(filters.budgetTo ?? looking?.budget?.[1] ?? ""));
  const [course, setCourse] = useState(filters.course ? String(filters.course) : "");
  const [budgetErrors, setBudgetErrors] = useState<{ from?: string; to?: string }>({});

  // Focus the title for keyboard / screen reader users; Esc closes.
  useEffect(() => {
    titleRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  function apply(e: React.FormEvent) {
    e.preventDefault();
    // Budget is optional, but if it's filled in, both ends must be valid.
    const errs = from.trim() || to.trim() ? validateBudget(from, to) : {};
    setBudgetErrors(errs);
    if (errs.from || errs.to) return;

    onApply({
      university: university || undefined,
      roommateGender: roommate,
      housing,
      budgetFrom: from.trim() ? Number(from) : undefined,
      budgetTo: to.trim() ? Number(to) : undefined,
      course: course ? Number(course) : undefined,
    });
  }

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-ink/40 sm:items-center sm:p-4" onClick={onClose}>
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onSubmit={apply}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90dvh] w-full max-w-md animate-rise flex-col gap-5 overflow-y-auto rounded-t-3xl bg-white p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-float [animation-delay:0s] sm:rounded-3xl"
      >
        <div className="flex items-center justify-between">
          <h2 id={titleId} ref={titleRef} tabIndex={-1} className="font-display text-xl font-bold outline-none">
            Фільтри
          </h2>
          <button type="button" onClick={onClose} aria-label="Закрити фільтри" className="flex size-10 items-center justify-center rounded-full text-muted hover:bg-mint-tint hover:text-ink">
            <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden>
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="filter-university" className="text-sm font-medium text-body">
            Університет
          </label>
          <select id="filter-university" value={university} onChange={(e) => setUniversity(e.target.value)} className={selectClass}>
            <option value="">Усі виші Львова</option>
            {UNIVERSITY_BY_CODE.map((u) => (
              <option key={u.code} value={u.code}>
                {u.name}
                {u.code === myUniversity ? " (мій)" : ""}
              </option>
            ))}
          </select>
        </div>

        <ChoiceChips id="filter-roommate" label="Кого шукаю" options={ROOMMATE_OPTIONS} value={roommate} onChange={setRoommate} />
        <ChoiceChips id="filter-housing" label="Житло" options={HOUSING_OPTIONS} value={housing} onChange={setHousing} />

        <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1.5 text-sm font-medium text-body">Бюджет, грн на місяць</legend>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <input
                aria-label="Бюджет від"
                inputMode="numeric"
                placeholder="від"
                value={from}
                onChange={(e) => (setFrom(e.target.value), setBudgetErrors((b) => ({ ...b, from: undefined })))}
                aria-invalid={!!budgetErrors.from || undefined}
                aria-describedby={budgetErrors.from ? "filter-from-error" : undefined}
                className={inputClass(!!budgetErrors.from)}
              />
              <FieldError id="filter-from-error">{budgetErrors.from}</FieldError>
            </div>
            <div className="flex flex-col gap-1.5">
              <input
                aria-label="Бюджет до"
                inputMode="numeric"
                placeholder="до"
                value={to}
                onChange={(e) => (setTo(e.target.value), setBudgetErrors((b) => ({ ...b, to: undefined })))}
                aria-invalid={!!budgetErrors.to || undefined}
                aria-describedby={budgetErrors.to ? "filter-to-error" : undefined}
                className={inputClass(!!budgetErrors.to)}
              />
              <FieldError id="filter-to-error">{budgetErrors.to}</FieldError>
            </div>
          </div>
        </fieldset>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="filter-course" className="text-sm font-medium text-body">
            Курс
          </label>
          <select id="filter-course" value={course} onChange={(e) => setCourse(e.target.value)} className={selectClass}>
            <option value="">Будь-який</option>
            {COURSE_OPTIONS.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label} курс
              </option>
            ))}
          </select>
        </div>

        <p className="text-sm text-muted">«Кого шукаю», житло і бюджет спочатку такі, як у твоїй анкеті.</p>

        <div className="flex flex-col-reverse gap-3 sm:flex-row">
          <Button type="button" variant="outline" className="flex-1" onClick={() => onApply({})}>
            Скинути фільтри
          </Button>
          <Button type="submit" className="flex-1">
            Показати
          </Button>
        </div>
      </form>
    </div>
  );
}
