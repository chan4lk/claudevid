import { existsSync } from "node:fs";

/** Whether this machine can run the tests that open Chrome. */
export const hasChrome =
  process.env.CLAUDEVID_CHROME !== undefined ||
  existsSync("/Applications/Google Chrome.app") ||
  existsSync("/opt/google/chrome/chrome");
