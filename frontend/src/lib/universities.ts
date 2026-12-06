// Lviv universities whose corporate emails can sign up.
// Backend must use the same list (see README §4 validation).
export const UNIVERSITIES = [
  { name: "Львівська політехніка", domain: "lpnu.ua" },
  { name: "Львівська політехніка (Outlook)", domain: "edu.lpnu.ua" },
  { name: "ЛНУ ім. Івана Франка", domain: "lnu.edu.ua" },
  { name: "ЛДУФК", domain: "ldufk.edu.ua" },
  { name: "ЛНМУ ім. Данила Галицького", domain: "meduniv.lviv.ua" },
] as const;

/** University codes as the backend stores them in `profile.university` (backend/src/config/universities.ts). */
export const UNIVERSITY_BY_CODE = [
  { code: "lpnu", name: "Львівська політехніка" },
  { code: "lnu", name: "ЛНУ ім. Івана Франка" },
  { code: "ldufk", name: "ЛДУФК" },
  { code: "lnmu", name: "ЛНМУ ім. Данила Галицького" },
] as const;

export const EMAIL_PLACEHOLDER = "ivan.petrenko@lnu.edu.ua";

export function isStudentEmail(email: string) {
  const domain = email.split("@")[1]?.toLowerCase();
  return UNIVERSITIES.some((u) => u.domain === domain);
}
