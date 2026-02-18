/**
 * One-off script: connect to Framer, find collection "test", and print its field schema.
 * Run: node scripts/fetch-test-collection-schema.mjs
 * Requires .env with FRAMER_API_KEY and optionally FRAMER_PROJECT_URL.
 */
import "dotenv/config";
import { connect } from "framer-api";

const PROJECT_URL =
  process.env.FRAMER_PROJECT_URL ||
  "https://framer.com/projects/Appleseed-copy--rN7yoWlem8QQYMoBwfgo-hMTOG";

async function main() {
  const apiKey = process.env.FRAMER_API_KEY;
  if (!apiKey) {
    console.error("Missing FRAMER_API_KEY in .env");
    process.exit(1);
  }

  console.log("Connecting to Framer...");
  const framer = await connect(PROJECT_URL, apiKey);

  try {
    const collections = await framer.getCollections();
    console.log("\nCollections in project:", collections.map((c) => ({ id: c.id, name: c.name })));

    const testCollection = collections.find((c) => c.name === "test");
    if (!testCollection) {
      console.error('\nNo collection named "test" found.');
      process.exit(1);
    }

    const fields = await testCollection.getFields();
    console.log('\n--- Collection "test" fields ---');
    console.log(JSON.stringify(fields.map((f) => ({ id: f.id, name: f.name, type: f.type, required: f.required })), null, 2));
  } finally {
    await framer.disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
