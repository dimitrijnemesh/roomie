"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Alert, Button } from "@/components/ui";
import { ApiError } from "@/lib/api";
import { REPORT_REASONS, moderationApi, type ReportReason } from "@/lib/moderation";

export type ModerationAction = "report" | "block" | "unmatch";

const ACTIONS: { value: ModerationAction; label: string; danger?: boolean }[] = [
  { value: "report", label: "Поскаржитись" },
  { value: "block", label: "Заблокувати", danger: true },
  { value: "unmatch", label: "Прибрати метч", danger: true },
];

/** «⋯» in the chat header. Closes on Esc, outside click and after a choice. */
export function ActionsMenu({ onPick }: { onPick: (a: ModerationAction) => void }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    rootRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    const onDown = (e: MouseEvent) => !rootRef.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label="Дії з метчем"
        onClick={() => setOpen((o) => !o)}
        className="flex size-10 items-center justify-center rounded-full text-muted hover:bg-mint-tint hover:text-ink focus-visible:outline-3 focus-visible:outline-mint-dark"
      >
        <svg className="size-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
          <circle cx="5" cy="12" r="2" />
          <circle cx="12" cy="12" r="2" />
          <circle cx="19" cy="12" r="2" />
        </svg>
      </button>
      {open && (
        <div id={menuId} role="menu" aria-label="Дії з метчем" className="absolute right-0 top-full z-20 mt-2 w-56 animate-fade-in rounded-2xl border border-line/60 bg-white p-2 shadow-float">
          {ACTIONS.map((a) => (
            <button
              key={a.value}
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onPick(a.value);
              }}
              className={`flex w-full rounded-xl px-3 py-2.5 text-left outline-none hover:bg-mint-tint focus-visible:bg-mint-tint ${a.danger ? "text-warning" : "text-ink"}`}
            >
              {a.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * The dialog for one action: a report with a reason, or a confirmation for blocking / removing the match.
 * `onDone` runs after a block or removal succeeded — the chat is gone then.
 */
export function ModerationDialog({
  action,
  person,
  matchId,
  onClose,
  onDone,
}: {
  action: ModerationAction;
  person: { id: string; name: string };
  matchId: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const titleId = useId();
  const [reason, setReason] = useState<ReportReason>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [reported, setReported] = useState(false);
  const firstRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    firstRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !busy && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, busy]);

  function run(job: () => Promise<unknown>, after: () => void) {
    setBusy(true);
    setError(undefined);
    job().then(
      () => {
        setBusy(false);
        after();
      },
      (e) => {
        setBusy(false);
        // The other person removed (or blocked) first — the match is already gone, which is what we wanted.
        if (e instanceof ApiError && e.code === "MATCH_NOT_FOUND") return after();
        setError(e instanceof ApiError ? e.message : "Щось пішло не так, спробуй ще раз");
      },
    );
  }

  // Names aren't put inside the phrases: Ukrainian names change their ending («на Олену»), the API gives only one form.
  const copy = {
    report: { title: "Поскаржитись", text: `${person.name} — що не так? Скарга анонімна: людина не дізнається, хто її надіслав.` },
    block: {
      title: "Заблокувати?",
      text: `${person.name} більше не зможе тобі писати: метч і листування зникнуть для обох, і ви не побачите одне одного в стрічці.`,
    },
    unmatch: { title: "Прибрати метч?", text: "Метч і все листування зникнуть для обох. Скасувати це не можна." },
  }[action];

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 sm:items-center sm:p-4" onClick={() => !busy && onClose()}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm animate-rise rounded-t-3xl bg-white p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-float [animation-delay:0s] sm:rounded-3xl"
      >
        {reported ? (
          <div className="text-center" role="status">
            <p className="text-4xl" aria-hidden>
              🙏
            </p>
            <h2 id={titleId} className="mt-3 font-display text-xl font-bold">
              Дякуємо, ми перевіримо
            </h2>
            <p className="mt-2 text-body">Якщо не хочеш більше спілкуватися — можеш ще й заблокувати.</p>
            <div className="mt-6 flex flex-col gap-2">
              <Button ref={firstRef} onClick={onClose}>
                Готово
              </Button>
            </div>
          </div>
        ) : (
          <>
            <h2 id={titleId} className="font-display text-xl font-bold">
              {copy.title}
            </h2>
            <p className="mt-2 text-body">{copy.text}</p>

            {action === "report" && (
              <fieldset className="mt-4 flex flex-col gap-2">
                <legend className="sr-only">Причина скарги</legend>
                {REPORT_REASONS.map((r) => (
                  <label
                    key={r.value}
                    className={`flex cursor-pointer items-center gap-3 rounded-2xl border-2 px-4 py-3 transition-colors ${
                      reason === r.value ? "border-mint bg-mint-tint" : "border-line hover:border-mint"
                    }`}
                  >
                    <input type="radio" name="reason" value={r.value} checked={reason === r.value} onChange={() => setReason(r.value)} className="accent-mint-dark" />
                    {r.label}
                  </label>
                ))}
              </fieldset>
            )}

            {error && (
              <div className="mt-4">
                <Alert>{error}</Alert>
              </div>
            )}

            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row">
              <Button ref={firstRef} variant="outline" className="flex-1" onClick={onClose} disabled={busy}>
                Скасувати
              </Button>
              {action === "report" ? (
                <Button className="flex-1" loading={busy} disabled={!reason} onClick={() => reason && run(() => moderationApi.report(person.id, reason), () => setReported(true))}>
                  Надіслати
                </Button>
              ) : (
                <Button
                  variant="danger"
                  className="flex-1"
                  loading={busy}
                  onClick={() => run(() => (action === "block" ? moderationApi.block(person.id) : moderationApi.removeMatch(matchId)), onDone)}
                >
                  {action === "block" ? "Заблокувати" : "Прибрати"}
                </Button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
