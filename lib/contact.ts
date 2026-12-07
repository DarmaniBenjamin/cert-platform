/** What a Contact-page message is about. Shared by the form, the API and the admin inbox. */
export const CONTACT_KINDS = [
  { id: "problem", label: "Report a problem", hint: "Something broken, wrong or confusing in a lesson, lab or page." },
  { id: "question", label: "Ask a question", hint: "About a course, a lab or how something works." },
  { id: "billing", label: "Billing or account", hint: "Your plan, a charge, or signing in." },
  { id: "other", label: "Something else", hint: "Ideas, feedback or anything else." },
] as const;

export type ContactKind = (typeof CONTACT_KINDS)[number]["id"];

export const contactKindLabel = (id: string) => CONTACT_KINDS.find((kind) => kind.id === id)?.label ?? "Message";

export const isContactKind = (value: unknown): value is ContactKind => CONTACT_KINDS.some((kind) => kind.id === value);
