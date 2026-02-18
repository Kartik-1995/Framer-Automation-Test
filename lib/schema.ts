/**
 * CMS form schema (zod) and mapping from form payload to Framer fieldData.
 */
import { z } from "zod";
import { TEST_COLLECTION_FIELDS, type FramerFieldType } from "./cmsSchema";

// ----- Form payload (what the UI sends) -----
const stringField = z.string().trim();
const optionalString = stringField.optional().or(z.literal(""));
const optionalUrl = z.string().url().optional().or(z.literal(""));

export const cmsFormSchema = z.object({
  // Title is the unique key (find existing / create by this)
  title: stringField.min(1, "Title is required"),
  publish: z.boolean().optional().default(true), // when false, skip publish (faster; publish from Framer later)
  content: optionalString,
  heading: optionalString,
  subheading: optionalString,
  payrate: optionalString,
  whatYouWillBeDoing: optionalString,
  qualifications: optionalString,
  headerImage: optionalString, // URL (set by API after file upload)
  signupUrl: optionalUrl,
  ctaLabel: optionalString,
});

export type CmsFormPayload = z.infer<typeof cmsFormSchema>;

// Form key -> Framer field ID (must match TEST_COLLECTION_FIELDS)
const FORM_KEY_TO_FRAMER_ID: Record<string, string> = {
  title: "LiKJefV19",
  content: "jIfqFo5s9",
  heading: "n0wDjE1Ga",
  subheading: "v91w2ZIfo",
  payrate: "VAMkJMAfe",
  whatYouWillBeDoing: "gEsEPn6bK",
  qualifications: "X28G5hDkq",
  headerImage: "Sh085wwo0",
  signupUrl: "YxMCIoaej",
  ctaLabel: "N_8ESb_Mu",
};

/** Framer fieldData entry: { type, value } */
export interface FramerFieldEntry {
  type: FramerFieldType;
  value: string | number | boolean | null;
}

/**
 * Map form payload to Framer addItems fieldData (keyed by field ID).
 * Slug is sent as the item's top-level `slug`, not in fieldData (avoids "Field not found"
 * if the collection has no Slug field or uses a different field ID).
 */
export function formPayloadToFieldData(
  payload: CmsFormPayload
): Record<string, FramerFieldEntry> {
  const fieldData: Record<string, FramerFieldEntry> = {};

  const entries: Array<[keyof CmsFormPayload, string | undefined]> = [
    ["title", payload.title],
    ["content", payload.content],
    ["heading", payload.heading],
    ["subheading", payload.subheading],
    ["payrate", payload.payrate],
    ["whatYouWillBeDoing", payload.whatYouWillBeDoing],
    ["qualifications", payload.qualifications],
    ["headerImage", payload.headerImage],
    ["signupUrl", payload.signupUrl],
    ["ctaLabel", payload.ctaLabel],
  ];

  for (const [formKey, value] of entries) {
    const fieldId = FORM_KEY_TO_FRAMER_ID[formKey];
    if (!fieldId) continue;

    const fieldDef = TEST_COLLECTION_FIELDS.find((f) => f.id === fieldId);
    const type = (fieldDef?.type ?? "string") as FramerFieldType;

    if (value === undefined || value === "") {
      if (type === "string" || type === "formattedText" || type === "link")
        fieldData[fieldId] = { type, value: "" };
      else if (type === "image") fieldData[fieldId] = { type, value: null };
      else fieldData[fieldId] = { type, value: "" };
    } else {
      if (type === "image" || type === "link")
        fieldData[fieldId] = { type, value: value };
      else fieldData[fieldId] = { type, value: value };
    }
  }

  return fieldData;
}

/**
 * Generate a URL-friendly slug from a title (e.g. for default slug).
 */
export function slugify(title: string): string {
  return title
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "") || "item";
}

/** Form field config for UI (label, key, input type). */
export const FORM_FIELDS: Array<{
  key: keyof CmsFormPayload;
  label: string;
  type: "text" | "textarea" | "url" | "file";
}> = [
  { key: "title", label: "Title", type: "text" },
  { key: "heading", label: "Heading", type: "text" },
  { key: "subheading", label: "Subheading", type: "textarea" },
  { key: "payrate", label: "Payrate", type: "text" },
  { key: "content", label: "Content", type: "textarea" },
  { key: "whatYouWillBeDoing", label: "What you will be doing", type: "textarea" },
  { key: "qualifications", label: "Qualifications", type: "textarea" },
  { key: "headerImage", label: "Header image", type: "file" },
  { key: "signupUrl", label: "Signup URL", type: "url" },
  { key: "ctaLabel", label: "CTA label", type: "text" },
];
