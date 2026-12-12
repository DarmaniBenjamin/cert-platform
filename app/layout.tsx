
import { Suspense } from "react";
import type { Metadata } from "next";
import { JetBrains_Mono, Space_Grotesk } from "next/font/google";
import { ThemeProvider } from "@/components/theme-provider";
import "./globals.css";

/* One techy sans for the whole site (text and headings), and a mono for commands and labs. */
const bodyFont = Space_Grotesk({
  variable: "--font-body",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const monoFont = JetBrains_Mono({
  variable: "--font-code",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

const description =
  "Learn networking and IT by doing it: start free from zero, then work up to the CCNA and beyond. Short lessons, real Cisco commands in your browser and timed practice exams.";

export const metadata: Metadata = {
  // Link previews need full addresses for their images: APP_URL is the site's public address (for example https://passpath.org).
  metadataBase: new URL(process.env.APP_URL || "https://passpath.org"),
  title: {
    default: "PassPath | IT Certification Training with Hands-On Labs",
    template: "%s | PassPath",
  },
  description,
  applicationName: "PassPath",
  // The card shown when a link is shared (WhatsApp, iMessage, Facebook, LinkedIn, X). The image is app/opengraph-image.tsx.
  openGraph: {
    type: "website",
    siteName: "PassPath",
    locale: "en_US",
    title: "PassPath | IT Certification Training with Hands-On Labs",
    description,
  },
  twitter: {
    card: "summary_large_image",
    title: "PassPath | IT Certification Training with Hands-On Labs",
    description,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${bodyFont.variable} ${monoFont.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-background text-foreground">
        <ThemeProvider>
          {/* Safety net for pages that read params or the database during render (cacheComponents). */}
          <Suspense>{children}</Suspense>
        </ThemeProvider>
      </body>
    </html>
  );
}
