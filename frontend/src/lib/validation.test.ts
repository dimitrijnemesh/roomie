import { describe, expect, it } from "vitest";
import { validateEmail } from "./validation";

describe("validateEmail", () => {
  it("accepts a student email of a Lviv university", () => {
    expect(validateEmail("ivan.petrenko@lnu.edu.ua")).toBeUndefined();
  });
});
