"use client";

import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { cmsFormSchema, type CmsFormPayload, FORM_FIELDS } from "@/lib/schema";

const INITIAL: CmsFormPayload = {
  publish: true,
  title: "",
  content: "",
  heading: "",
  subheading: "",
  payrate: "",
  whatYouWillBeDoing: "",
  qualifications: "",
  headerImage: "",
  signupUrl: "",
  ctaLabel: "",
};

type SubmitState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "success"; itemId: string; slug: string; published: boolean; publishError?: string }
  | { status: "error"; message: string };

export default function OpsNewPage() {
  const [form, setForm] = useState<CmsFormPayload>(INITIAL);
  const [headerImageFile, setHeaderImageFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<Partial<Record<keyof CmsFormPayload, string>>>({});
  const [submitState, setSubmitState] = useState<SubmitState>({ status: "idle" });
  const confirmationRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (submitState.status === "success" && confirmationRef.current) {
      confirmationRef.current.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [submitState.status]);

  const update = (key: keyof CmsFormPayload, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});

    console.log("[ops/form] Submit: validating...");
    const parsed = cmsFormSchema.safeParse(form);
    if (!parsed.success) {
      console.log("[ops/form] Validation failed:", parsed.error.issues);
      const fieldErrors: Partial<Record<keyof CmsFormPayload, string>> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof CmsFormPayload;
        if (!fieldErrors[key]) fieldErrors[key] = issue.message;
      }
      setErrors(fieldErrors);
      return;
    }

    console.log("[ops/form] Validation ok, title:", parsed.data.title, "→ sending POST /api/cms/submit");
    setSubmitState({ status: "loading" });

    try {
      let res: Response;
      if (headerImageFile) {
        const formData = new FormData();
        formData.append("title", parsed.data.title);
        formData.append("publish", String(parsed.data.publish));
        formData.append("content", parsed.data.content ?? "");
        formData.append("heading", parsed.data.heading ?? "");
        formData.append("subheading", parsed.data.subheading ?? "");
        formData.append("payrate", parsed.data.payrate ?? "");
        formData.append("whatYouWillBeDoing", parsed.data.whatYouWillBeDoing ?? "");
        formData.append("qualifications", parsed.data.qualifications ?? "");
        formData.append("signupUrl", parsed.data.signupUrl ?? "");
        formData.append("ctaLabel", parsed.data.ctaLabel ?? "");
        formData.append("headerImage", headerImageFile);
        res = await fetch("/api/cms/submit", { method: "POST", body: formData });
      } else {
        res = await fetch("/api/cms/submit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(parsed.data),
        });
      }

      let data: { error?: string; message?: string; ok?: boolean; itemId?: string; slug?: string; published?: boolean; publishError?: string } = {};
      try {
        data = await res.json();
      } catch {
        data = {
          error: res.status === 500
            ? "Server error (500). Check the terminal where npm run dev is running for [cms/submit] logs."
            : `Request failed (${res.status}). Response was not JSON – check server logs.`,
        };
      }
      console.log("[ops/form] Response:", res.status, res.ok, data);

      if (!res.ok) {
        const msg = data.error || data.message || `Request failed (${res.status})`;
        const hint = res.status === 500 && !data.error
          ? " Check the terminal running npm run dev for [cms/submit] error details."
          : "";
        console.log("[ops/form] Error:", msg);
        setSubmitState({
          status: "error",
          message: msg + hint,
        });
        return;
      }

      if (data.ok && (data.itemId || data.slug)) {
        console.log("[ops/form] Success:", data.itemId, data.slug, "published:", data.published, "publishError:", data.publishError);
        setSubmitState({
          status: "success",
          itemId: data.itemId ?? "",
          slug: data.slug ?? "",
          published: data.published ?? false,
          publishError: data.publishError ?? undefined,
        });
      } else {
        console.log("[ops/form] Unexpected response:", data);
        setSubmitState({
          status: "error",
          message: data.error || "Unknown response from server.",
        });
      }
    } catch (err) {
      console.error("[ops/form] Request failed:", err);
      setSubmitState({
        status: "error",
        message: err instanceof Error ? err.message : "Network error.",
      });
    }
  };

  return (
    <main style={{ padding: "2rem", maxWidth: 640 }}>
      <p style={{ marginBottom: "1rem" }}>
        <Link href="/" style={{ color: "#0070f3" }}>
          ← Home
        </Link>
      </p>
      <h1>Create / Update CMS Item</h1>
      <p style={{ color: "#666", marginBottom: "1.5rem" }}>
        Collection: <strong>test</strong>. Submit creates or updates by <strong>Title</strong>, then publishes.
      </p>

      <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
        {FORM_FIELDS.map(({ key, label, type }) => (
          <div key={key}>
            <label style={{ display: "block", marginBottom: 4, fontWeight: 600 }}>
              {label}
            </label>
            {type === "textarea" ? (
              <textarea
                value={form[key] ?? ""}
                onChange={(e) => update(key, e.target.value)}
                rows={3}
                style={{ width: "100%", padding: 8, boxSizing: "border-box" }}
              />
            ) : type === "file" ? (
              <input
                type="file"
                accept="image/*"
                onChange={(e) => setHeaderImageFile(e.target.files?.[0] ?? null)}
                style={{ width: "100%", padding: 8, boxSizing: "border-box" }}
              />
            ) : (
              <input
                type={type === "url" ? "url" : "text"}
                value={form[key] ?? ""}
                onChange={(e) => update(key, e.target.value)}
                placeholder={type === "url" ? "https://..." : ""}
                style={{ width: "100%", padding: 8, boxSizing: "border-box" }}
              />
            )}
            {errors[key] && (
              <p style={{ margin: "4px 0 0", fontSize: 14, color: "#c00" }}>{errors[key]}</p>
            )}
          </div>
        ))}

        <label style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 4 }}>
          <input
            type="checkbox"
            checked={form.publish !== false}
            onChange={(e) => setForm((prev) => ({ ...prev, publish: e.target.checked }))}
          />
          <span>Publish site after save</span>
          <span style={{ fontSize: 12, color: "#666" }}>(uncheck for faster save only)</span>
        </label>

        <button
          type="submit"
          disabled={submitState.status === "loading"}
          style={{
            padding: "10px 16px",
            fontWeight: 600,
            cursor: submitState.status === "loading" ? "not-allowed" : "pointer",
          }}
        >
          {submitState.status === "loading" ? "Submitting…" : "Submit"}
        </button>
      </form>

      {submitState.status === "success" && (
        <div
          ref={confirmationRef}
          role="status"
          aria-live="polite"
          style={{
            marginTop: "1.5rem",
            padding: "1.25rem 1.5rem",
            background: "#e8f5e9",
            border: "2px solid #2e7d32",
            borderRadius: 8,
            boxShadow: "0 2px 8px rgba(46, 125, 50, 0.15)",
          }}
        >
          <p style={{ margin: 0, fontSize: "1.125rem", fontWeight: 700, color: "#1b5e20" }}>
            Confirmed
          </p>
          <p style={{ margin: "0.5rem 0 0", color: "#2e7d32" }}>
            {submitState.published ? "Framer has been updated and published." : "Item saved in Framer."}
          </p>
          {submitState.publishError && (
            <p style={{ margin: "0.5rem 0 0", fontSize: 14, color: "#b45309", background: "#fff8e6", padding: 8, borderRadius: 4 }}>
              Publish did not complete: {submitState.publishError}
            </p>
          )}
          <dl style={{ margin: "1rem 0 0", display: "grid", gap: "0.25rem", fontSize: 14 }}>
            <div>
              <dt style={{ fontWeight: 600, color: "#333" }}>Item ID</dt>
              <dd style={{ margin: 0 }}><code>{submitState.itemId || "—"}</code></dd>
            </div>
            <div>
              <dt style={{ fontWeight: 600, color: "#333" }}>Slug</dt>
              <dd style={{ margin: 0 }}><code>{submitState.slug}</code></dd>
            </div>
          </dl>
        </div>
      )}

      {submitState.status === "error" && (
        <div
          style={{
            marginTop: "1.5rem",
            padding: "1rem",
            background: "#ffe6e6",
            border: "1px solid #c00",
            borderRadius: 8,
          }}
        >
          <strong>Error</strong>
          <p>{submitState.message}</p>
          {submitState.message.toLowerCase().includes("session") || submitState.message.toLowerCase().includes("expired") ? (
            <p style={{ marginTop: 8, fontSize: 14, color: "#555" }}>
              Try: check <code>.env</code> for <code>FRAMER_API_KEY</code>, create or refresh the key in Framer (Project Settings → Server API), then restart the dev server.
            </p>
          ) : null}
        </div>
      )}
    </main>
  );
}
