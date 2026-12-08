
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

export const metadata: Metadata = {
  title: {
    default: "PassPath | IT Certification Training",
    template: "%s | PassPath",
  },
  description:
    "Prepare for IT certifications through structured lessons, interactive networking labs, practice questions and mock exams.",
  applicationName: "PassPath",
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
