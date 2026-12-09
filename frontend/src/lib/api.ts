import { clearToken, getToken } from "./session";

/** The API host; the chat socket connects to the same one. */
export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public field?: string,
  ) {
    super(message);
  }
}

/** JSON request to the API; throws `ApiError` with the server's error code. Shared by the feature API files (e.g. `matches.ts`). */
export async function request<T>(path: string, init: { method?: string; body?: unknown; auth?: boolean } = {}): Promise<T> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (init.auth) {
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method: init.method ?? "GET",
      headers,
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
  } catch {
    throw new ApiError(0, "NETWORK", "Немає зв’язку із сервером. Перевір інтернет і спробуй ще раз");
  }

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const e = data?.error;
    // The token is no longer valid (password changed elsewhere, account deleted, expired): log out here too.
    // AppShell / Onboarding watch the token and send the user to /login.
    if (init.auth && res.status === 401) clearToken();
    throw new ApiError(res.status, e?.code ?? "ERROR", e?.message ?? "Щось пішло не так, спробуй ще раз", e?.field);
  }
  return data as T;
}

export type User = { id: string; email: string; name: string; verified: boolean; onboarded: boolean };
export type AuthResult = { accessToken: string; user: User };

export const authApi = {
  register: (body: { email: string; password: string; name: string }) =>
    request<{ sent: true }>("/auth/register", { method: "POST", body }),
  verifyEmail: (body: { email: string; code: string }) =>
    request<AuthResult>("/auth/verify-email", { method: "POST", body }),
  resendCode: (email: string) => request<{ sent: true }>("/auth/resend-code", { method: "POST", body: { email } }),
  login: (body: { email: string; password: string }) => request<AuthResult>("/auth/login", { method: "POST", body }),
  me: () => request<User>("/auth/me", { auth: true }),
  /** Always `{ sent: true }` — even for an unknown email, so nobody can check who is registered. */
  forgotPassword: (email: string) => request<{ sent: true }>("/auth/forgot-password", { method: "POST", body: { email } }),
  /** New password by the code from the email; returns a new token (old ones stop working). */
  resetPassword: (body: { email: string; code: string; newPassword: string }) =>
    request<AuthResult>("/auth/reset-password", { method: "POST", body }),
  updateMe: (body: { name: string }) => request<User>("/auth/me", { method: "PATCH", body, auth: true }),
  /** Returns a new token — the old one (and every other device) stops working. */
  changePassword: (body: { currentPassword: string; newPassword: string }) =>
    request<AuthResult>("/auth/change-password", { method: "POST", body, auth: true }),
  deleteAccount: (password: string) =>
    request<{ deleted: true }>("/auth/me", { method: "DELETE", body: { password }, auth: true }),
};

// ---------- Profile / onboarding ----------

export type Gender = "male" | "female";
export type Habits = {
  sleep?: "early" | "late" | "flexible";
  clean?: number;
  smoking?: boolean;
  guests?: "never" | "rarely" | "often";
};
export type Looking = {
  roommateGender?: "male" | "female" | "any";
  housing?: "dorm" | "flat" | "any";
  budget?: [number, number];
  district?: string;
};
export type Photo = { id: string; url: string };
export type Profile = {
  id: string;
  name: string;
  university: string;
  gender: Gender | null;
  /** Own profile only, YYYY-MM-DD */
  birthDate?: string | null;
  /** Calculated from the date of birth */
  age: number | null;
  degree: "bachelor" | "master" | "phd" | null;
  faculty: string | null;
  specialty: string | null;
  specialization: string | null;
  course: number | null;
  bio: string | null;
  habits: Habits | null;
  looking: Looking | null;
  photos: Photo[];
  onboarded: boolean;
};
export type ProfileUpdate = Partial<Pick<Profile, "faculty" | "specialty" | "specialization" | "course" | "bio">> & {
  birthDate?: string;
  degree?: "bachelor" | "master" | "phd";
  gender?: Gender;
  habits?: Habits;
  looking?: Looking;
};

async function upload<T>(path: string, field: string, file: Blob, filename: string): Promise<T> {
  const body = new FormData();
  body.append(field, file, filename);
  const token = getToken();
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body,
    });
  } catch {
    throw new ApiError(0, "NETWORK", "Немає зв’язку із сервером. Перевір інтернет і спробуй ще раз");
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const e = data?.error;
    if (res.status === 401) clearToken();
    throw new ApiError(res.status, e?.code ?? "ERROR", e?.message ?? "Не вдалося завантажити фото", e?.field);
  }
  return data as T;
}

// ---------- Feed and swipes (backend: KAN-52, KAN-53) ----------

export type HabitKey = keyof Habits;

/** Another student's public profile in the feed: no email and no date of birth. */
export type FeedItem = Omit<Profile, "birthDate" | "onboarded"> & {
  /** 0–100: 25 for each of the 4 habits that match. Budget and housing are filters, not points. */
  compatibility: number;
  /** Which of my habits match this person's — the card highlights them */
  matchedHabits: HabitKey[];
  /** Has an active «Буст» — shown first in the feed */
  boosted: boolean;
};

export type FeedFilters = {
  university?: string;
  roommateGender?: "male" | "female" | "any";
  housing?: "dorm" | "flat" | "any";
  budgetFrom?: number;
  budgetTo?: number;
  course?: number;
};

/** The other person in a match (backend `MatchUserDto`): only the main photo, no email or date of birth. */
export type MatchUser = { id: string; name: string; age: number | null; university: string | null; photo: string | null };

export type Match = { id: string; user: MatchUser };

/** Builds `?limit=10&housing=flat…` and skips empty values. */
function query(params: Record<string, string | number | undefined>) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") q.set(k, String(v));
  return q.toString();
}

export const feedApi = {
  /** Next students to swipe. The backend already skips me and people I swiped; batches come best first. */
  list: (limit = 10, filters: FeedFilters = {}) =>
    request<{ items: FeedItem[] }>(`/feed?${query({ limit, ...filters })}`, { auth: true }),
  /** «Так» / «Ні». Returns the match when the like is mutual; 409 if this person was already swiped. */
  swipe: (targetId: string, liked: boolean) =>
    request<{ match: Match | null }>("/swipes", { method: "POST", body: { targetId, liked }, auth: true }),
};

// ---------- «Буст» (backend: KAN-54) ----------

/** `GET /boost` and `POST /boost`: is it on, until when (ISO date) and the week price (null — not set yet). */
export type BoostStatus = { active: boolean; until: string | null; price: number | null };

export const boostApi = {
  status: () => request<BoostStatus>("/boost", { auth: true }),
  /** Test payment in the MVP: no money is taken. A running Boost is extended from its current end. */
  buy: () => request<BoostStatus>("/boost", { method: "POST", body: { plan: "week" }, auth: true }),
};

export const profileApi = {
  get: () => request<Profile>("/profile/me", { auth: true }),
  update: (body: ProfileUpdate) => request<Profile>("/profile/me", { method: "PUT", body, auth: true }),
  addPhoto: (file: Blob) => upload<Photo[]>("/profile/me/photos", "photo", file, "photo.jpg"),
  deletePhoto: (id: string) => request<Photo[]>(`/profile/me/photos/${encodeURIComponent(id)}`, { method: "DELETE", auth: true }),
  reorderPhotos: (ids: string[]) => request<Photo[]>("/profile/me/photos/order", { method: "PUT", body: { ids }, auth: true }),
};
