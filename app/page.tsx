import Link from "next/link";

export default function HomePage() {
  return (
    <main style={{ padding: "2rem", maxWidth: 600 }}>
      <h1>Framer CMS Ops</h1>
      <p>Internal tool to create/update CMS items and publish the Framer site.</p>
      <p>
        <Link href="/ops/new" style={{ color: "#0070f3" }}>
          Go to Create / Update item →
        </Link>
      </p>
    </main>
  );
}
