/**
 * What the popup asks the content script of the tab it is on, and what it says of the answer. A
 * tab opened before Stand-In was installed or updated has no script to answer, and a chat site that
 * changes its layout may have no message box Stand-In can find: either way nothing is checked
 * there, and the person has to know.
 */

/** The popup's question to a chat's tab. */
export const CHAT_CHECK_QUESTION = "stand-in: is there a message box?";

/** The answer of a tab Stand-In runs on. */
export interface ChatCheckAnswer {
  /** Whether the page has a message box Stand-In can check. */
  readonly hasMessageBox: boolean;
}

/** What the popup shows when a tab is not being checked. */
export interface ChatWarning {
  readonly text: string;
  /** Whether loading the page again would help. */
  readonly offersReload: boolean;
}

/** The popup's warning for a tab's answer, or for none; null when all is well. */
export function chatWarningFor(answer: ChatCheckAnswer | undefined): ChatWarning | null {
  if (answer === undefined) {
    return {
      text: "Stand-In has not started on this tab. Reload it to begin.",
      offersReload: true,
    };
  }
  if (!answer.hasMessageBox) {
    return { text: "No message box found here, so nothing is checked.", offersReload: false };
  }
  return null;
}
