/**
 * Framer Server API helpers.
 * connect(projectUrl, apiKey) and collection operations.
 * FRAMER_API_KEY must stay server-side (env only); never expose to the browser.
 */
import { connect } from "framer-api";

export const FRAMER_PROJECT_URL =
  process.env.FRAMER_PROJECT_URL ||
  "https://framer.com/projects/Appleseed-copy--rN7yoWlem8QQYMoBwfgo-hMTOG";
export const FRAMER_COLLECTION_NAME = "test";

export async function getFramerConnection() {
  const apiKey = process.env.FRAMER_API_KEY;
  if (!apiKey) throw new Error("FRAMER_API_KEY is not set");
  return connect(FRAMER_PROJECT_URL, apiKey);
}
