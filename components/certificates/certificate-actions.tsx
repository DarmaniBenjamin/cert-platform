"use client";

import { useState } from "react";

/** The owner's buttons under a certificate: LinkedIn, print / PDF and copying the link. */
export function CertificateActions({ addToProfile, share, url }: { addToProfile: string; share: string; url: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt("Copy this link:", url);
    }
  }

  const button = "rounded-md border border-border px-4 py-2.5 text-sm font-medium transition hover:border-emerald-500/50";
  return (
    <div className="flex flex-wrap gap-3">
      <a href={addToProfile} target="_blank" rel="noopener noreferrer" className="rounded-md bg-[#0a66c2] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#004182]">
        Add to LinkedIn profile
      </a>
      <a href={share} target="_blank" rel="noopener noreferrer" className={button}>
        Share a post on LinkedIn
      </a>
      <button type="button" onClick={() => window.print()} className={button}>
        Print or save as PDF
      </button>
      <button type="button" onClick={copy} className={button}>
        {copied ? "Link copied ✓" : "Copy link"}
      </button>
    </div>
  );
}
