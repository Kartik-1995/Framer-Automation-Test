import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Framer CMS Ops",
  description: "Internal ops: create/update Framer CMS items and publish.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", margin: 0 }}>
        {children}
      </body>
    </html>
  );
}
