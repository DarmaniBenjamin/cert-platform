"use client";

import { useState, type FormEvent } from "react";

type AdminRow = { id: string; name: string; email: string; createdAt: string };

const input = "mt-2 w-full rounded-xl border border-border bg-background px-4 py-3 text-sm outline-none transition focus:border-emerald-500";
const button = "rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition hover:opacity-90 disabled:opacity-50";

function Notice({ error, message }: { error: string; message: string }) {
  if (error) return <p role="alert" className="rounded-xl bg-red-500/10 p-3 text-sm text-red-500">{error}</p>;
  if (message) return <p className="rounded-xl bg-emerald-500/10 p-3 text-sm text-emerald-600 dark:text-emerald-400">{message}</p>;
  return null;
}

async function send(url: string, method: string, body?: unknown) {
  const response = await fetch(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Something went wrong.");
  return data;
}

export function AdminSettings({ meId, initialAdmins }: { meId: string; initialAdmins: AdminRow[] }) {
  const [admins, setAdmins] = useState(initialAdmins);

  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [repeat, setRepeat] = useState("");
  const [pw, setPw] = useState({ busy: false, error: "", message: "" });

  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [add, setAdd] = useState({ busy: false, error: "", message: "" });

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (next !== repeat) return setPw({ busy: false, error: "The new passwords do not match.", message: "" });
    setPw({ busy: true, error: "", message: "" });
    try {
      await send("/api/admin/account/password", "POST", { current, next });
      setCurrent("");
      setNext("");
      setRepeat("");
      setPw({ busy: false, error: "", message: "Password changed. Your other sessions were signed out." });
    } catch (err) {
      setPw({ busy: false, error: err instanceof Error ? err.message : "Unable to change password.", message: "" });
    }
  }

  async function addAdmin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAdd({ busy: true, error: "", message: "" });
    try {
      const data = await send("/api/admin/admins", "POST", form);
      setAdmins((list) => [...list, data.admin]);
      setForm({ name: "", email: "", password: "" });
      setAdd({ busy: false, error: "", message: `${data.admin.name} can now sign in at /admin-login.` });
    } catch (err) {
      setAdd({ busy: false, error: err instanceof Error ? err.message : "Unable to add admin.", message: "" });
    }
  }

  async function remove(admin: AdminRow) {
    if (!window.confirm(`Remove admin access for ${admin.name} (${admin.email})?`)) return;
    setAdd({ busy: false, error: "", message: "" });
    try {
      await send(`/api/admin/admins?id=${encodeURIComponent(admin.id)}`, "DELETE");
      setAdmins((list) => list.filter((item) => item.id !== admin.id));
      setAdd({ busy: false, error: "", message: `${admin.name} no longer has admin access.` });
    } catch (err) {
      setAdd({ busy: false, error: err instanceof Error ? err.message : "Unable to remove admin.", message: "" });
    }
  }

  return (
    <div className="mt-10 grid gap-8 lg:grid-cols-2">
      <section className="rounded-2xl border border-border bg-surface p-6">
        <h2 className="text-lg font-semibold">Admins</h2>
        <ul className="mt-4 divide-y divide-border">
          {admins.map((admin) => (
            <li key={admin.id} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="text-sm font-medium">
                  {admin.name} {admin.id === meId && <span className="text-xs text-muted">(you)</span>}
                </p>
                <p className="truncate text-xs text-muted">{admin.email}</p>
              </div>
              {admin.id !== meId && admins.length > 1 && (
                <button type="button" onClick={() => remove(admin)} className="rounded-lg border border-red-500/30 px-3 py-2 text-xs font-medium text-red-500 transition hover:bg-red-500/10">
                  Remove
                </button>
              )}
            </li>
          ))}
        </ul>

        <h3 className="mt-8 text-sm font-semibold">Add an admin</h3>
        <form onSubmit={addAdmin} className="mt-3 space-y-4">
          <label className="block text-sm font-medium">
            Name
            <input required className={input} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
          </label>
          <label className="block text-sm font-medium">
            Email
            <input required type="email" className={input} value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} />
          </label>
          <label className="block text-sm font-medium">
            Temporary password (12+ characters)
            <input required type="password" autoComplete="new-password" minLength={12} className={input} value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} />
          </label>
          <Notice error={add.error} message={add.message} />
          <button type="submit" disabled={add.busy} className={button}>
            {add.busy ? "Adding…" : "Add admin"}
          </button>
        </form>
      </section>

      <section className="h-fit rounded-2xl border border-border bg-surface p-6">
        <h2 className="text-lg font-semibold">Change your password</h2>
        <form onSubmit={changePassword} className="mt-4 space-y-4">
          <label className="block text-sm font-medium">
            Current password
            <input required type="password" autoComplete="current-password" className={input} value={current} onChange={(event) => setCurrent(event.target.value)} />
          </label>
          <label className="block text-sm font-medium">
            New password (12+ characters)
            <input required type="password" autoComplete="new-password" minLength={12} className={input} value={next} onChange={(event) => setNext(event.target.value)} />
          </label>
          <label className="block text-sm font-medium">
            Repeat new password
            <input required type="password" autoComplete="new-password" minLength={12} className={input} value={repeat} onChange={(event) => setRepeat(event.target.value)} />
          </label>
          <Notice error={pw.error} message={pw.message} />
          <button type="submit" disabled={pw.busy} className={button}>
            {pw.busy ? "Saving…" : "Change password"}
          </button>
        </form>
      </section>
    </div>
  );
}
