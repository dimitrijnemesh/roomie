"use client";

import { motion, useReducedMotion } from "framer-motion";
import Link from "next/link";
import { useEffect, useId, useRef } from "react";
import { buttonClass } from "@/components/ui";
import type { Match } from "@/lib/api";

function Avatar({ url, name, from }: { url?: string; name: string; from: "left" | "right" }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      initial={reduce ? false : { x: from === "left" ? -80 : 80, opacity: 0, rotate: from === "left" ? -12 : 12 }}
      animate={{ x: 0, opacity: 1, rotate: from === "left" ? -6 : 6 }}
      transition={{ type: "spring", stiffness: 260, damping: 18, delay: 0.1 }}
      className="size-28 overflow-hidden rounded-3xl border-4 border-white bg-mint-tint shadow-float sm:size-32"
    >
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element -- user uploads from the API host
        <img src={url} alt="" className="size-full object-cover" />
      ) : (
        <span className="flex size-full items-center justify-center font-display text-4xl font-bold text-mint-dark">{name[0]}</span>
      )}
    </motion.div>
  );
}

/**
 * «Це метч!» — shown right after a mutual «Так»: both photos fly in, then «Написати» (to the chat)
 * or «Свайпати далі» (back to the feed). Esc or a click outside also closes it.
 */
export function MatchModal({
  match,
  me,
  onClose,
}: {
  match: Match;
  me: { name: string; photo?: string };
  onClose: () => void;
}) {
  const titleId = useId();
  const primaryRef = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    primaryRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/80 p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
        className="flex w-full max-w-sm animate-pop flex-col items-center gap-6 rounded-3xl bg-ink p-8 text-center text-on-dark shadow-float"
      >
        <div className="flex items-center -space-x-4">
          <Avatar url={me.photo} name={me.name} from="left" />
          <Avatar url={match.user.photo ?? undefined} name={match.user.name} from="right" />
        </div>
        <div>
          <h2 id={titleId} className="font-display text-4xl font-extrabold text-mint">
            Це метч!
          </h2>
          <p className="mt-2 text-on-dark-2">Ти і {match.user.name} сподобались одне одному. Напиши першим!</p>
        </div>
        <div className="flex w-full flex-col gap-3">
          {/* TODO(KAN-71): link to /app/matches/{match.id} when the chat page exists */}
          <Link ref={primaryRef} href="/app/matches" className={buttonClass("primary", "w-full py-3.5")}>
            Написати
          </Link>
          <button type="button" onClick={onClose} className="rounded-full py-3 font-medium text-on-dark-2 transition-colors hover:text-white">
            Свайпати далі
          </button>
        </div>
      </div>
    </div>
  );
}
