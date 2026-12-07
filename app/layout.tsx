
import { Suspense } from "react";
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { ThemeProvider } from "@/components/theme-provider";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "Packetwise | IT Certification Training",
    template: "%s | Packetwise",
  },
  description:
    "Prepare for IT certifications through structured lessons, interactive networking labs, practice questions and mock exams.",
  applicationName: "Packetwise",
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
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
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
