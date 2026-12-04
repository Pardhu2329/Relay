import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import type { Metadata, Viewport } from "next";
import { Toaster } from "sonner";
import "./globals.css";

const siteUrl = process.env.APP_URL ?? "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Relay — Automation that shows its work",
    template: "%s · Relay",
  },
  description:
    "Relay is a visual workflow automation studio with a Postgres-backed execution engine, live run logs, retries, and encrypted credentials.",
  applicationName: "Relay",
  authors: [{ name: "Relay" }],
  keywords: ["workflow automation", "Next.js", "Postgres", "developer tools", "AI automation"],
  openGraph: {
    type: "website",
    title: "Relay — Automation that shows its work",
    description:
      "Visual workflows, a Postgres-backed queue, retries with backoff, and a live execution trail for every step.",
    siteName: "Relay",
    url: siteUrl,
  },
  twitter: {
    card: "summary_large_image",
    title: "Relay — Automation that shows its work",
    description:
      "A visual workflow studio with a Postgres-backed execution engine and live run logs.",
  },
};

export const viewport: Viewport = {
  themeColor: "#070809",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={`${GeistSans.variable} ${GeistMono.variable}`}
    >
      <body className="min-h-screen bg-canvas text-ink antialiased">
        {children}
        <Toaster
          theme="dark"
          position="bottom-right"
          closeButton
          toastOptions={{
            style: {
              background: "#121518",
              border: "1px solid #2b3136",
              color: "#f2f5f1",
              borderRadius: "12px",
              fontSize: "13px",
            },
          }}
        />
      </body>
    </html>
  );
}
