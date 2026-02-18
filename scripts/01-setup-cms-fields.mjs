/**
 * STEP 1: Create all required CMS fields in the Framer "test" collection.
 * Run this first, before using the ops form.
 *
 *   node scripts/01-setup-cms-fields.mjs
 *
 * Requires .env with FRAMER_API_KEY and optionally FRAMER_PROJECT_URL.
 */
import "dotenv/config";
import { connect } from "framer-api";

const PROJECT_URL =
  process.env.FRAMER_PROJECT_URL ||
  "https://framer.com/projects/Appleseed-copy--rN7yoWlem8QQYMoBwfgo-hMTOG";
const COLLECTION_NAME = "test";

/** All fields the ops form expects. Only missing ones are added. */
const REQUIRED_FIELDS = [
  { name: "Title", type: "string" },
  { name: "Slug", type: "string" },
  { name: "Heading", type: "string" },
  { name: "Subheading", type: "formattedText" },
  { name: "Payrate", type: "string" },
  { name: "Content", type: "formattedText" },
  { name: "What you will be doing", type: "formattedText" },
  { name: "Qualifications", type: "formattedText" },
  { name: "Header image", type: "image" },
  { name: "Signup URL", type: "link" },
  { name: "CTA label", type: "string" },
];

async function main() {
  const apiKey = process.env.FRAMER_API_KEY;
  if (!apiKey) {
    console.error("Missing FRAMER_API_KEY in .env");
    process.exit(1);
  }

  console.log("Step 1: Create CMS fields in Framer\n");
  console.log("Connecting to Framer...");
  const framer = await connect(PROJECT_URL, apiKey);

  try {
    const collections = await framer.getCollections();
    const collection = collections.find((c) => c.name === COLLECTION_NAME);
    if (!collection) {
      console.error(`Collection "${COLLECTION_NAME}" not found. Create it in Framer first.`);
      process.exit(1);
    }
    console.log(`Found collection "${COLLECTION_NAME}" (id: ${collection.id})\n`);

    const existingFields = await collection.getFields();
    const existingNames = new Set(existingFields.map((f) => f.name));
    console.log("Existing fields:", existingFields.length, existingFields.map((f) => f.name).join(", ") || "(none)");

    const toAdd = REQUIRED_FIELDS.filter((f) => !existingNames.has(f.name));
    if (toAdd.length === 0) {
      console.log("\nAll required fields already exist. Nothing to add.");
      return;
    }

    console.log("\nAdding", toAdd.length, "field(s):", toAdd.map((f) => `${f.name} (${f.type})`).join(", "));
    const added = await collection.addFields(toAdd);
    added.forEach((f, i) => {
      if (f) console.log("  +", f.name, "(" + f.type + ") id:", f.id);
      else console.log("  +", toAdd[i]?.name, "(failed)");
    });

    const finalFields = await collection.getFields();
    console.log("\nDone. Collection now has", finalFields.length, "fields:");
    console.log(JSON.stringify(finalFields.map((f) => ({ id: f.id, name: f.name, type: f.type })), null, 2));
  } finally {
    await framer.disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
