/**
 * Add new fields to the Framer "test" collection via Server API.
 * Run: node scripts/add-test-collection-fields.mjs
 */
import "dotenv/config";
import { connect } from "framer-api";

const PROJECT_URL =
  process.env.FRAMER_PROJECT_URL ||
  "https://framer.com/projects/Appleseed-copy--rN7yoWlem8QQYMoBwfgo-hMTOG";
const TEST_COLLECTION_ID = "hzC09PPb2";

const NEW_FIELDS = [
  { type: "string", name: "Heading" },
  { type: "formattedText", name: "Subheading" },
  { type: "string", name: "Payrate" },
  { type: "formattedText", name: "What you will be doing" },
  { type: "formattedText", name: "Qualifications" },
  { type: "image", name: "Header image" },
];

async function main() {
  const apiKey = process.env.FRAMER_API_KEY;
  if (!apiKey) {
    console.error("Missing FRAMER_API_KEY in .env");
    process.exit(1);
  }

  console.log("Connecting to Framer...");
  const framer = await connect(PROJECT_URL, apiKey);

  try {
    const collection = await framer.getCollection(TEST_COLLECTION_ID);
    if (!collection) {
      console.error("Collection 'test' not found.");
      process.exit(1);
    }
    console.log("Adding fields to collection:", collection.name);

    const added = await collection.addFields(NEW_FIELDS);
    console.log("\nAdded", added.length, "fields:");
    added.forEach((f) => {
      if (f) console.log("  -", f.name, "(" + f.type + ") id:", f.id);
      else console.log("  - (null)");
    });

    const allFields = await collection.getFields();
    console.log("\nAll fields in 'test' now:", allFields.length);
    console.log(JSON.stringify(allFields.map((f) => ({ id: f.id, name: f.name, type: f.type })), null, 2));
  } finally {
    await framer.disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
