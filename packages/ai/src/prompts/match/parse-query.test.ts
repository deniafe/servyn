import { describe, expect, it } from "vitest";
import { parseQueryPrompt, sanitizeQueryForLlm } from "./parse-query";

describe("parseQueryPrompt", () => {
  it("formats user request as plain data matching snapshot", () => {
    expect(
      parseQueryPrompt("knotless braids under £80 in Hulme, Saturday morning"),
    ).toMatchInlineSnapshot(
      `"User request: knotless braids under £80 in Hulme, Saturday morning"`,
    );
  });
});

describe("sanitizeQueryForLlm", () => {
  it("strips emails, UK phone numbers, and card-like digit sequences", () => {
    const input =
      "Braids in Hulme, email me at ada@example.com or call 07700 900123, card 4111 1111 1111 1111";
    const sanitized = sanitizeQueryForLlm(input);
    expect(sanitized).not.toContain("ada@example.com");
    expect(sanitized).not.toContain("07700 900123");
    expect(sanitized).not.toContain("4111 1111 1111 1111");
    expect(sanitized).toContain("Braids in Hulme");
  });
});
