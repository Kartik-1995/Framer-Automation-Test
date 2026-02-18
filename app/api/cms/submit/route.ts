/**
 * POST /api/cms/submit
 * Creates or updates a CMS item in Framer "test" collection, then publishes.
 * Accepts application/json or multipart/form-data (with headerImage as file upload).
 */
import { NextResponse } from "next/server";
import { put } from "@vercel/blob";
import { connect } from "framer-api";
import { cmsFormSchema, slugify, type CmsFormPayload } from "@/lib/schema";
import { TITLE_FIELD_NAME } from "@/lib/cmsSchema";
import { FRAMER_PROJECT_URL, FRAMER_COLLECTION_NAME } from "@/lib/framer";
import { checkRateLimit } from "@/lib/security";

const LOG = (step: string, ...args: unknown[]) => console.log("[cms/submit]", step, ...args);
const LOG_ERR = (step: string, ...args: unknown[]) => console.error("[cms/submit]", step, ...args);

/** Map Framer collection field name → form payload key. Used to build fieldData from live getFields(). */
const FRAMER_FIELD_NAME_TO_PAYLOAD_KEY: Record<string, keyof CmsFormPayload> = {
  Title: "title",
  Content: "content",
  Heading: "heading",
  Subheading: "subheading",
  Payrate: "payrate",
  "What you will be doing": "whatYouWillBeDoing",
  Qualifications: "qualifications",
  "Header image": "headerImage",
  "Signup URL": "signupUrl",
  "CTA label": "ctaLabel",
};

function getErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof (err as { message?: string })?.message === "string") return (err as { message: string }).message;
  return String(err);
}

export async function POST(request: Request) {
  try {
    return await handleSubmit(request);
  } catch (err) {
    const message = getErrorMessage(err);
    LOG_ERR("unexpected", message, err instanceof Error ? err.stack : "", err);
    return NextResponse.json(
      { error: message || "Internal server error" },
      { status: 500 }
    );
  }
}

async function handleSubmit(request: Request) {
  LOG("1/9", "Request received");

  if (!checkRateLimit(request)) {
    LOG_ERR("1/9", "Rate limit exceeded");
    return NextResponse.json(
      { error: "Too many requests. Try again later." },
      { status: 429 }
    );
  }

  const contentType = request.headers.get("content-type") ?? "";
  let body: Record<string, unknown>;

  if (contentType.includes("multipart/form-data")) {
    try {
      const formData = await request.formData();
      const get = (k: string) => {
        const v = formData.get(k);
        return v instanceof File ? undefined : (v as string | null) ?? undefined;
      };
      const publishVal = formData.get("publish");
      // Default to true unless explicitly "false" (so missing/weird values still publish)
      const publish = publishVal !== "false";

      body = {
        title: get("title") ?? "",
        publish,
        content: get("content") ?? "",
        heading: get("heading") ?? "",
        subheading: get("subheading") ?? "",
        payrate: get("payrate") ?? "",
        whatYouWillBeDoing: get("whatYouWillBeDoing") ?? "",
        qualifications: get("qualifications") ?? "",
        headerImage: "",
        signupUrl: get("signupUrl") ?? "",
        ctaLabel: get("ctaLabel") ?? "",
      };

      const file = formData.get("headerImage");
      if (file instanceof File && file.size > 0) {
        const blobToken = process.env.BLOB_READ_WRITE_TOKEN;
        if (!blobToken) {
          LOG_ERR("2/9", "BLOB_READ_WRITE_TOKEN not set");
          return NextResponse.json(
            {
              error:
                "Header image upload is not configured. Set BLOB_READ_WRITE_TOKEN in your environment. " +
                "In Vercel: Project → Storage → Blob → Create → copy the token. Locally: add it to .env.local.",
            },
            { status: 503 }
          );
        }
        LOG("2/9", "Uploading header image to Vercel Blob...");
        const blob = await put(`cms-header-${Date.now()}-${file.name}`, file, { access: "public", token: blobToken });
        body.headerImage = blob.url;
        LOG("2/9", "Header image URL:", blob.url);
      }
    } catch (e) {
      LOG_ERR("2/9", "FormData parse/upload failed", e);
      return NextResponse.json(
        { error: getErrorMessage(e) || "Invalid form or upload failed." },
        { status: 400 }
      );
    }
  } else {
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      LOG_ERR("2/9", "Invalid JSON body");
      return NextResponse.json(
        { error: "Invalid JSON body." },
        { status: 400 }
      );
    }
  }

  const parsed = cmsFormSchema.safeParse(body);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    const message = first ? `${first.path.join(".")}: ${first.message}` : "Validation failed.";
    LOG_ERR("2/9", "Validation failed:", message);
    return NextResponse.json(
      { error: message },
      { status: 400 }
    );
  }

  const payload = parsed.data;
  const titleNorm = payload.title.trim();
  LOG("2/9", "Validation ok, title:", titleNorm);

  const apiKey = process.env.FRAMER_API_KEY;
  if (!apiKey) {
    LOG_ERR("3/9", "FRAMER_API_KEY not set");
    return NextResponse.json(
      { error: "Server misconfiguration: FRAMER_API_KEY not set." },
      { status: 500 }
    );
  }

  try {
    LOG("3/9", "Connecting to Framer...", FRAMER_PROJECT_URL);
    const framer = await connect(FRAMER_PROJECT_URL, apiKey);
    LOG("3/9", "Connected");

    try {
      LOG("4/9", "Fetching collections...");
      const collections = await framer.getCollections();
      LOG("4/9", "Collections:", collections.map((c) => ({ id: c.id, name: c.name })));

      const collection = collections.find((c) => c.name === FRAMER_COLLECTION_NAME);
      if (!collection) {
        LOG_ERR("4/9", "Collection not found:", FRAMER_COLLECTION_NAME);
        return NextResponse.json(
          { error: `Collection "${FRAMER_COLLECTION_NAME}" not found.` },
          { status: 500 }
        );
      }
      LOG("4/9", "Using collection id:", collection.id);

      LOG("4b/9", "Fetching collection fields...");
      const fields = await collection.getFields();
      const titleField = fields.find((f) => f.name === TITLE_FIELD_NAME);
      if (!titleField) {
        LOG_ERR("4b/9", "Title field not found");
        return NextResponse.json(
          { error: `Field "${TITLE_FIELD_NAME}" not found in collection.` },
          { status: 500 }
        );
      }
      const titleFieldId = titleField.id;

      // Build fieldData from live collection fields by name (no hardcoded IDs)
      const fieldData: Record<string, { type: string; value: string | null }> = {};
      for (const field of fields) {
        const payloadKey = FRAMER_FIELD_NAME_TO_PAYLOAD_KEY[field.name];
        if (payloadKey === undefined) continue;
        const raw = payload[payloadKey];
        const strVal = raw === undefined || raw === "" ? "" : String(raw);
        const isEmpty = strVal === "";
        const value =
          (field.type === "image" || field.type === "link") && isEmpty
            ? null
            : strVal;
        fieldData[field.id] = { type: field.type, value };
      }
      LOG("4b/9", "fieldData keys:", Object.keys(fieldData).length);

      const normalizeTitle = (s: string) => String(s).trim().toLowerCase() || "";

      LOG("5/9", "Fetching existing items...");
      const items = await collection.getItems();
      const itemsWithData = items as Array<{ id: string; slug: string; fieldData?: Record<string, unknown> }>;

      // Find existing by Title (support both .value and raw value in fieldData)
      const existing = itemsWithData.find((item) => {
        const fd = item.fieldData as Record<string, { value?: unknown }> | undefined;
        const raw = fd?.[titleFieldId];
        const storedVal = raw != null && typeof raw === "object" && "value" in raw
          ? String((raw as { value?: unknown }).value ?? "").trim()
          : String(raw ?? "").trim();
        return storedVal && normalizeTitle(storedVal) === normalizeTitle(titleNorm);
      });
      LOG("5/9", "Items count:", items.length, "existing by title:", existing ? existing.id : "none");

      const slug = existing ? existing.slug : slugify(titleNorm);
      LOG("5/9", "Using slug:", slug);

      const itemInput = existing
        ? { id: existing.id, slug, fieldData }
        : { slug, fieldData };
      LOG("6/9", existing ? "Updating item" : "Creating new item", "slug:", slug, "fieldData keys:", Object.keys(fieldData));

      let addedItems: Array<{ id: string }> | undefined;
      try {
        // SDK types say void but addItems returns created/updated items with id
        addedItems = (await collection.addItems([
          itemInput as Parameters<typeof collection.addItems>[0][0],
        ])) as unknown as Array<{ id: string }> | undefined;
      } catch (addErr) {
        const addMsg = getErrorMessage(addErr);
        LOG_ERR("6/9", "addItems failed:", addMsg, addErr);
        return NextResponse.json(
          {
            error: `Failed to create or update item in Framer: ${addMsg}. Check that field names and types match your "test" collection.`,
          },
          { status: 502 }
        );
      }
      LOG("6/9", "addItems completed");

      const itemId =
        existing?.id ?? (Array.isArray(addedItems) && addedItems[0] ? addedItems[0].id : null);
      if (itemId) LOG("6/9", "itemId:", itemId);

      const shouldPublish = payload.publish !== false;
      let published = false;
      let publishError: string | null = null;

      if (shouldPublish) {
        try {
          LOG("7/9", "Publishing...");
          const publishResult = await framer.publish();
          const deploymentId = publishResult?.deployment?.id;
          LOG("7/9", "Publish result, deploymentId:", deploymentId ?? "none");

          if (deploymentId) {
            LOG("8/9", "Deploying to production...");
            await framer.deploy(deploymentId);
            LOG("8/9", "Deploy completed");
            published = true;
          } else {
            publishError = "Publish returned no deployment id. You can publish from Framer when ready.";
            LOG_ERR("7/9", publishError);
          }
        } catch (publishErr) {
          const msg = publishErr instanceof Error ? publishErr.message : String(publishErr);
          publishError = msg;
          LOG_ERR("7/9", "Publish or deploy failed (item was still saved):", msg, publishErr);
        }
      } else {
        LOG("7/9", "Skipping publish (publish: false)");
      }

      LOG("9/9", "Done. itemId:", itemId, "slug:", slug);

      return NextResponse.json({
        ok: true,
        itemId,
        slug,
        title: titleNorm,
        published,
        ...(publishError && { publishError }),
      });
    } finally {
      await framer.disconnect();
      LOG("9/9", "Disconnected from Framer");
    }
  } catch (err) {
    const rawMessage = getErrorMessage(err);
    const isExpired =
      /session\s*expired|expired|unauthorized|auth|token|invalid\s*(api\s*)?key/i.test(rawMessage);
    LOG_ERR("error", rawMessage, err instanceof Error ? err.stack : "", "full err:", err);

    const message = isExpired
      ? `Framer session or API key issue: ${rawMessage}. Check FRAMER_API_KEY in .env and that it’s valid in Framer project settings.`
      : rawMessage;

    return NextResponse.json(
      { error: message },
      { status: isExpired ? 401 : 500 }
    );
  }
}
