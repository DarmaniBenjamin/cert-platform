import { prisma } from "@/lib/prisma";
import { requireAdminPage } from "@/lib/admin-auth";
import { getEmailSettings, getSignupAlertTo } from "@/lib/settings";
import { AdminSettings } from "@/components/admin/admin-settings";
import { EmailSettings } from "@/components/admin/email-settings";
import { SignupAlerts } from "@/components/admin/signup-alerts";
import { CaptchaSettings } from "@/components/admin/captcha-settings";
import { CAPTCHA_FORMS, getCaptchaSettings } from "@/lib/recaptcha";

export const instant = false;

export default async function AdminSettingsPage() {
  const me = await requireAdminPage();
  const [admins, email, captcha, signupTo] = await Promise.all([
    prisma.admin.findMany({
      orderBy: { createdAt: "asc" },
      select: { id: true, name: true, email: true, createdAt: true },
    }),
    getEmailSettings(),
    getCaptchaSettings(),
    getSignupAlertTo(),
  ]);

  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-12 lg:px-10">
        <p className="kicker">Settings</p>
        <h1 className="mt-3 text-3xl font-bold tracking-tight">Settings</h1>
        <p className="mt-3 text-sm text-muted">Signed in as {me.name} ({me.email}).</p>

        {/* The password itself never leaves the server; the form only learns whether one is saved. */}
        <EmailSettings
          adminEmail={me.email}
          initial={{
            siteUrl: email.siteUrl,
            host: email.host,
            port: email.port,
            user: email.user,
            hasPassword: !!email.password,
            fromName: email.fromName,
            fromAddress: email.fromAddress,
          }}
        />

        <SignupAlerts initial={signupTo} adminEmail={me.email} mailOn={!!(email.host && email.fromAddress)} />

        {/* The secret key never leaves the server; the form only learns whether one is saved. */}
        <CaptchaSettings
          initial={{
            enabled: captcha.enabled,
            siteKey: captcha.siteKey,
            hasSecret: !!captcha.secretKey,
            forms: captcha.forms,
            formChoices: CAPTCHA_FORMS.map((form) => ({ id: form.id, label: form.label })),
          }}
        />

        <h2 className="mt-12 text-xl font-bold tracking-tight">Admin accounts</h2>
        <AdminSettings
          meId={me.id}
          initialAdmins={admins.map((admin) => ({ ...admin, createdAt: admin.createdAt.toISOString() }))}
        />
      </div>
    </main>
  );
}
