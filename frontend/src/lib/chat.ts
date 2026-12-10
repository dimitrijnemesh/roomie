import { io, type Socket } from "socket.io-client";
import { API_URL, request, type Profile } from "./api";
import { clearToken, getToken } from "./session";

// ---------- Chat (backend: KAN-56 REST, KAN-57 WebSocket) ----------

export type Message = {
  id: string;
  matchId: string;
  authorId: string;
  text: string;
  /** ISO date */
  createdAt: string;
  /** ISO date when the other person read it; null — not read yet */
  readAt: string | null;
};

export type MessagePage = { items: Message[]; hasMore: boolean };

/** The longest message the input allows (the backend accepts up to 2000). */
export const MESSAGE_MAX = 1000;

export const chatApi = {
  /** 30 messages, oldest first. `before` = id of the oldest message I already have → the page before it. */
  history: (matchId: string, before?: string) =>
    request<MessagePage>(
      `/matches/${encodeURIComponent(matchId)}/messages${before ? `?before=${encodeURIComponent(before)}` : ""}`,
      { auth: true },
    ),
  /** Fallback when the socket is down: the message still reaches the other person as `message:new`. */
  send: (matchId: string, text: string) =>
    request<Message>(`/matches/${encodeURIComponent(matchId)}/messages`, { method: "POST", body: { text }, auth: true }),
  read: (matchId: string) => request<{ read: number }>(`/matches/${encodeURIComponent(matchId)}/read`, { method: "POST", auth: true }),
};

/** Another student's public profile (no email, no date of birth) — opened from the chat header. */
export const usersApi = {
  get: (id: string) => request<Profile>(`/users/${encodeURIComponent(id)}`, { auth: true }),
};

// ---------- Socket.IO ----------

/** What the server sends in an acknowledgement when an event fails — the same format as REST errors. */
export type WsError = { error: { code: string; message: string } };

export type ServerEvents = {
  ready: (e: { userId: string }) => void;
  "message:new": (m: Message) => void;
  "message:read": (e: { matchId: string; readerId: string; readAt: string }) => void;
  typing: (e: { matchId: string; userId: string; isTyping: boolean }) => void;
  "match:new": (e: { matchId: string }) => void;
  "match:removed": (e: { matchId: string }) => void;
};

export type ClientEvents = {
  "message:send": (body: { matchId: string; text: string }, ack: (res: Message | WsError) => void) => void;
  "message:read": (body: { matchId: string }, ack: (res: { read: number } | WsError) => void) => void;
  typing: (body: { matchId: string; isTyping: boolean }) => void;
};

export type ChatSocket = Socket<ServerEvents, ClientEvents>;

let socket: ChatSocket | null = null;

/**
 * One socket for the whole app (all pages share it). The token is read on every (re)connect,
 * so after a password change the next reconnect uses the new one.
 */
export function getSocket(): ChatSocket {
  if (!socket) {
    socket = io(API_URL, {
      auth: (cb) => cb({ token: getToken() }),
      transports: ["websocket", "polling"],
    });
    // A bad or old token: the server refuses, and retrying with the same token is pointless.
    socket.on("connect_error", (err) => {
      if (err.message === "UNAUTHORIZED") {
        socket?.disconnect();
        clearToken(); // the app then sends the user to /login
      }
    });
  }
  return socket;
}

/** On logout — the next user gets a fresh connection with their own token. */
export function closeSocket() {
  socket?.disconnect();
  socket = null;
}

export const isWsError = (r: unknown): r is WsError => typeof r === "object" && r !== null && "error" in r;

/**
 * Sends over the socket and waits for the server's answer; if the socket is down or doesn't
 * answer in 5 s, sends the same text through REST.
 */
export async function sendMessage(matchId: string, text: string): Promise<Message> {
  const s = getSocket();
  if (s.connected) {
    try {
      const res = await s.timeout(5000).emitWithAck("message:send", { matchId, text });
      if (isWsError(res)) throw Object.assign(new Error(res.error.message), { code: res.error.code });
      return res;
    } catch (e) {
      // A real error from the server (empty text, not my match…) — don't send it again through REST.
      if ((e as { code?: string }).code) throw e;
    }
  }
  return chatApi.send(matchId, text);
}

// ---------- Dates ----------

const dayFmt = new Intl.DateTimeFormat("uk-UA", { day: "numeric", month: "long" });
const dayYearFmt = new Intl.DateTimeFormat("uk-UA", { day: "numeric", month: "long", year: "numeric" });
const timeFmt = new Intl.DateTimeFormat("uk-UA", { hour: "2-digit", minute: "2-digit" });

/** «Сьогодні», «Вчора», «8 грудня», or with the year if it isn't this year — for the day separators. */
export function dayLabel(iso: string, now = new Date()) {
  const d = new Date(iso);
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(now) - day(d)) / 86_400_000);
  if (diff === 0) return "Сьогодні";
  if (diff === 1) return "Вчора";
  return d.getFullYear() === now.getFullYear() ? dayFmt.format(d) : dayYearFmt.format(d);
}

export const messageTime = (iso: string) => timeFmt.format(new Date(iso));

/** True when two dates fall on different calendar days — a separator goes between them. */
export const isNewDay = (a: string, b: string) => new Date(a).toDateString() !== new Date(b).toDateString();
