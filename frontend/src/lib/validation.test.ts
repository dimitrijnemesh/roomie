import { describe, expect, it } from "vitest";
import { UNIVERSITIES } from "./universities";
import {
  PASSWORD_RULES,
  normalizeEmail,
  suggestEmail,
  validateEmail,
  validateLoginPassword,
  validateName,
  validateNewPassword,
  validatePasswordRepeat,
} from "./validation";

const DOMAINS = UNIVERSITIES.map((u) => u.domain);

describe("validateEmail", () => {
  it("accepts a student email of a Lviv university", () => {
    expect(validateEmail("ivan.petrenko@lnu.edu.ua")).toBeUndefined();
  });

  it("ignores spaces and capital letters around the email", () => {
    expect(normalizeEmail("  Ivan.Petrenko@LPNU.UA ")).toBe("ivan.petrenko@lpnu.ua");
    expect(validateEmail("  Ivan.Petrenko@LPNU.UA ")).toBeUndefined();
  });

  it("asks for an email when the field is empty", () => {
    expect(validateEmail("   ")).toBe("Введи пошту");
  });

  it("rejects something that is not an email", () => {
    expect(validateEmail("ivan.petrenko")).toBe("Це не схоже на пошту — перевір, будь ласка");
    expect(validateEmail("ivan @lpnu.ua")).toBe("Це не схоже на пошту — перевір, будь ласка");
  });

  it("rejects an email longer than 254 characters", () => {
    expect(validateEmail(`${"a".repeat(250)}@lpnu.ua`)).toBe("Це не схоже на пошту — перевір, будь ласка");
  });

  it("rejects personal and non-Lviv emails", () => {
    expect(validateEmail("ivan@gmail.com")).toBe("Потрібна студентська пошта львівського університету");
    expect(validateEmail("ivan@knu.ua")).toBe("Потрібна студентська пошта львівського університету");
  });
});

describe("validateNewPassword", () => {
  it("accepts a password with a letter, a digit and a special character", () => {
    expect(validateNewPassword("roomie2026!")).toBeUndefined();
    expect(validateNewPassword("сусід2026#")).toBeUndefined(); // Cyrillic letters count as letters
  });

  it("asks for a password when it is empty", () => {
    expect(validateNewPassword("")).toBe("Придумай пароль");
  });

  it.each([
    ["too short", "ab1!"],
    ["no digit", "roomie!!"],
    ["no letter", "12345678!"],
    ["no special character", "roomie2026"],
  ])("rejects a password with %s", (_, password) => {
    expect(validateNewPassword(password)).toBe("Мінімум 8 символів: літера, цифра і спецсимвол");
  });

  it("rejects a password longer than 72 characters (bcrypt limit)", () => {
    expect(validateNewPassword(`a1!${"x".repeat(70)}`)).toBe("Максимум 72 символи");
  });

  it("checks each live rule separately for the checklist under the field", () => {
    const passed = (pwd: string) => PASSWORD_RULES.filter((r) => r.test(pwd)).map((r) => r.id);
    expect(passed("")).toEqual([]);
    expect(passed("abc")).toEqual(["letter"]);
    expect(passed("abc1!")).toEqual(["letter", "digit", "special"]);
    expect(passed("abcdefg1!")).toEqual(["length", "letter", "digit", "special"]);
  });
});

describe("validatePasswordRepeat", () => {
  it("passes when both passwords are equal", () => {
    expect(validatePasswordRepeat("roomie2026!", "roomie2026!")).toBeUndefined();
  });

  it("asks to repeat the password when the field is empty", () => {
    expect(validatePasswordRepeat("roomie2026!", "")).toBe("Повтори пароль");
  });

  it("reports passwords that do not match", () => {
    expect(validatePasswordRepeat("roomie2026!", "roomie2026?")).toBe("Паролі не збігаються");
  });
});

describe("validateName", () => {
  it.each(["Іван", "Ян", "Анна-Марія", "Мар’яна", "O'Neil", "Ivan Petrenko"])("accepts «%s»", (name) => {
    expect(validateName(name)).toBeUndefined();
  });

  it("asks for a name when it is empty", () => {
    expect(validateName("  ")).toBe("Як тебе звати?");
  });

  it.each([
    ["one letter", "Я"],
    ["digits", "Іван2"],
    ["symbols", "Іван!"],
    ["more than 40 letters", "а".repeat(41)],
  ])("rejects a name with %s", (_, name) => {
    expect(validateName(name)).toBe("Ім’я — від 2 до 40 літер");
  });
});

describe("validateLoginPassword", () => {
  it("only checks that the password is not empty (the server checks the rest)", () => {
    expect(validateLoginPassword("")).toBe("Введи пароль");
    expect(validateLoginPassword("x")).toBeUndefined();
  });
});

describe("suggestEmail", () => {
  it.each([
    ["ivan@lpnu.com", "ivan@lpnu.ua"],
    ["ivan@lnu.edu.au", "ivan@lnu.edu.ua"],
    ["ivan@lpu.ua", "ivan@lpnu.ua"],
    ["Ivan@LDUFK.edu.com", "ivan@ldufk.edu.ua"],
  ])("suggests the closest university domain for %s", (typed, expected) => {
    expect(suggestEmail(typed, DOMAINS)).toBe(expected);
  });

  it("suggests nothing when the domain is already correct", () => {
    expect(suggestEmail("ivan@lpnu.ua", DOMAINS)).toBeUndefined();
  });

  it("suggests nothing for a completely different domain", () => {
    expect(suggestEmail("ivan@gmail.com", DOMAINS)).toBeUndefined();
  });

  it("suggests nothing while the email is still being typed", () => {
    expect(suggestEmail("ivan", DOMAINS)).toBeUndefined();
    expect(suggestEmail("ivan@", DOMAINS)).toBeUndefined();
  });
});
