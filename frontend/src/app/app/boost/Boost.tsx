"use client";

import { useEffect, useState } from "react";
import { PageLoading, useApp } from "@/components/AppShell";
import { Alert, Button, Eyebrow, Spinner } from "@/components/ui";
import { ApiError, boostApi } from "@/lib/api";
import { formatBoostUntil } from "@/lib/boost";

const BENEFITS = [
  { title: "Першим у стрічці", text: "Твою анкету інші студенти побачать раніше за решту." },
  { title: "Значок «Буст»", text: "На твоїй картці з’явиться помітна позначка." },
  { title: "7 днів", text: "Буст діє тиждень. Можна продовжити — дні додадуться." },
];

function Bolt({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z" />
    </svg>
  );
}

/**
 * `/app/boost`: what «Буст» gives, its price and «Увімкнути на тиждень». The payment is a test one
 * in the MVP (no money is taken); the new end date also shows up in the profile menu.
 */
export function Boost() {
  const app = useApp();
  const [buying, setBuying] = useState(false);
  const [error, setError] = useState<string>();
  const [justBought, setJustBought] = useState(false);

  // Fresh status every time the page opens: it may have run out since the app was loaded.
  const setBoost = app?.setBoost;
  useEffect(() => {
    if (setBoost) boostApi.status().then(setBoost, () => undefined);
  }, [setBoost]);

  if (!app) return <PageLoading />;
  const { boost } = app;

  async function buy() {
    setBuying(true);
    setError(undefined);
    try {
      app!.setBoost(await boostApi.buy());
      setJustBought(true);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Не вдалося увімкнути Буст, спробуй ще раз");
    } finally {
      setBuying(false);
    }
  }

  const active = !!boost?.active && !!boost.until;

  return (
    <main className="flex flex-1 justify-center px-4 py-8 sm:py-12">
      <div className="flex w-full max-w-md animate-rise flex-col gap-6">
        <div>
          <Eyebrow>Буст</Eyebrow>
          <h1 className="mt-2 font-display text-2xl font-bold sm:text-3xl">Підніми свою анкету</h1>
          <p className="mt-2 text-body">Тебе побачать більше студентів — і швидше знайдеться сусід.</p>
        </div>

        {/* Status */}
        {active ? (
          <div role="status" className="flex items-center gap-3 rounded-3xl bg-ink p-5 text-on-dark">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-mint text-ink">
              <Bolt className="size-6" />
            </span>
            <div>
              <p className="font-display font-bold">{justBought ? "Буст увімкнено!" : "Буст діє"}</p>
              <p className="text-on-dark-2">до {formatBoostUntil(boost!.until!)}</p>
            </div>
          </div>
        ) : (
          boost?.until && <p className="text-sm text-muted">Попередній Буст закінчився {formatBoostUntil(boost.until)}.</p>
        )}

        <ul className="flex flex-col gap-3">
          {BENEFITS.map((b) => (
            <li key={b.title} className="flex gap-3 rounded-3xl bg-mint-tint p-4">
              <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl bg-white text-mint-dark">
                <Bolt className="size-4" />
              </span>
              <div>
                <p className="font-display font-semibold">{b.title}</p>
                <p className="text-sm text-body">{b.text}</p>
              </div>
            </li>
          ))}
        </ul>

        <div className="flex flex-col gap-3 rounded-3xl bg-white p-5 shadow-float">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-body">Тиждень Бусту</span>
            {/* Price comes from the backend (BOOST_PRICE_UAH); until it's set, a placeholder as in the README */}
            <span className="font-display text-2xl font-bold">{boost?.price != null ? `${boost.price} грн` : "[__ грн]"}</span>
          </div>
          {error && <Alert>{error}</Alert>}
          <Button onClick={buy} disabled={buying || !boost} className="w-full py-3.5 text-lg">
            {buying ? <Spinner /> : <Bolt className="size-5" />}
            {active ? "Продовжити на тиждень" : "Увімкнути на тиждень"}
          </Button>
          <p className="text-center text-xs text-muted">Тестова оплата: зараз гроші не списуються.</p>
        </div>
      </div>
    </main>
  );
}
