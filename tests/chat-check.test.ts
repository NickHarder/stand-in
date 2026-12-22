/** What the popup says of a tab that is not being checked. */
import { describe, expect, it } from "vitest";

import { chatWarningFor } from "../src/core/chat-check.ts";

describe("the popup's warning", () => {
  it("is none where the tab answers that it has a message box", () => {
    expect(chatWarningFor({ hasMessageBox: true })).toBeNull();
  });

  it("offers to reload a tab that does not answer", () => {
    expect(chatWarningFor(undefined)?.offersReload).toBe(true);
  });

  it("says that nothing is checked where there is no message box", () => {
    const warning = chatWarningFor({ hasMessageBox: false });
    expect(warning?.text).toContain("nothing is checked");
    expect(warning?.offersReload).toBe(false);
  });
});
