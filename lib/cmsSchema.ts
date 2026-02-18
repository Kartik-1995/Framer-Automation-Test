/**
 * CMS collection "test" field definitions and Framer field IDs.
 * Keep in sync with Framer; re-run scripts/fetch-test-collection-schema.mjs to verify.
 */
export const TEST_COLLECTION_ID = "hzC09PPb2";

export type FramerFieldType =
  | "string"
  | "formattedText"
  | "link"
  | "image"
  | "number"
  | "boolean"
  | "date"
  | "enum"
  | "collectionReference"
  | "multiCollectionReference";

export interface CmsFieldDef {
  id: string;
  name: string;
  type: FramerFieldType;
  required?: boolean;
}

/**
 * Fields in the "test" collection (IDs from Framer).
 * Unique key for create/update is Title (find existing by this field).
 */
export const TEST_COLLECTION_FIELDS: CmsFieldDef[] = [
  { id: "LiKJefV19", name: "Title", type: "string", required: false },
  { id: "jIfqFo5s9", name: "Content", type: "formattedText", required: false },
  { id: "n0wDjE1Ga", name: "Heading", type: "string", required: false },
  { id: "v91w2ZIfo", name: "Subheading", type: "formattedText", required: false },
  { id: "VAMkJMAfe", name: "Payrate", type: "string", required: false },
  { id: "gEsEPn6bK", name: "What you will be doing", type: "formattedText", required: false },
  { id: "X28G5hDkq", name: "Qualifications", type: "formattedText", required: false },
  { id: "Sh085wwo0", name: "Header image", type: "image", required: false },
  { id: "YxMCIoaej", name: "Signup URL", type: "link", required: false },
  { id: "N_8ESb_Mu", name: "CTA label", type: "string", required: false },
  { id: "GSMsfCm1W", name: "Slug", type: "string", required: false },
];

/** Display name of the field used as unique key (find existing item by this). */
export const TITLE_FIELD_NAME = "Title";

/** Map display name to field def for form generation. */
export function getFieldById(id: string): CmsFieldDef | undefined {
  return TEST_COLLECTION_FIELDS.find((f) => f.id === id);
}

/** Get field by display name (e.g. "LP URL"). */
export function getFieldByName(name: string): CmsFieldDef | undefined {
  return TEST_COLLECTION_FIELDS.find((f) => f.name === name);
}
