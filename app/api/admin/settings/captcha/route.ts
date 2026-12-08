import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { adminGuard, getAdmin } from "@/lib/admin-auth";
import { recordAudit } from "@/lib/admin/audit";
import { clientAddress } from "@/lib/request-security";
import { CAPTCHA_FORMS, captchaKeyLooksRight, checkToken, getCaptchaSettings, saveCaptchaSettings, type CaptchaForm } from "@/lib/recaptcha";

/**
 * Save reCAPTCHA from Admin → Settings: { enabled, siteKey, secretKey?, forms, testToken? }.
 * Leave secretKey out (or empty) to keep the saved one. Turning it on needs
 * testToken: the box ticked once on the settings page with these keys, so
 * keys that don't work on this site can never lock people out.
 */
export async function PUT(request: Request) {
  const denied = await adminGuard();
  if (denied) return denied;
  const admin = (await getAdmin())!;

  const body = await request.json().catch(() => null);
  const enabled = body?.enabled === true;
  const siteKey = typeof body?.siteKey === "string" ? body.siteKey.trim() : "";
  const newSecret = typeof body?.secretKey === "string" && body.secretKey.trim() ? body.secretKey.trim() : undefined;
  const known = new Set<string>(CAPTCHA_FORMS.map((form) => form.id));
  const forms = Array.isArray(body?.forms) ? ([...new Set(body.forms)].filter((id) => typeof id === "string" && known.has(id)) as CaptchaForm[]) : [];

  if (siteKey && !captchaKeyLooksRight(siteKey)) return NextResponse.json({ error: "Site key: paste the whole key from Google (about 40 letters and numbers)." }, { status: 400 });
  if (newSecret && !captchaKeyLooksRight(newSecret)) return NextResponse.json({ error: "Secret key: paste the whole key from Google (about 40 letters and numbers)." }, { status: 400 });
  if (newSecret && newSecret === siteKey) return NextResponse.json({ error: "The secret key is the second key Google shows, not the same as the site key." }, { status: 400 });

  const saved = await getCaptchaSettings();
  const secretKey = newSecret ?? saved.secretKey;

  if (enabled) {
    if (!siteKey || !secretKey) return NextResponse.json({ error: "Add both keys from Google before turning it on." }, { status: 400 });
    if (!forms.length) return NextResponse.json({ error: "Choose at least one form to protect." }, { status: 400 });
    const token = typeof body?.testToken === "string" ? body.testToken : "";
    if (!token) return NextResponse.json({ error: "Tick the test box below the keys first, so we know they work on this site." }, { status: 400 });
    const result = await checkToken(secretKey, token, clientAddress(request.headers));
    if (result === "unreachable") return NextResponse.json({ error: "Couldn't reach Google to check the keys. Try again in a minute." }, { status: 502 });
    if (result === "bad") {
      return NextResponse.json(
        { error: "Google didn't accept the test. Check that the secret key belongs to the same site as the site key, then tick the box again." },
        { status: 400 }
      );
    }
  }

  await saveCaptchaSettings({ enabled, siteKey, secretKey: newSecret, forms });
  const labels = CAPTCHA_FORMS.filter((form) => forms.includes(form.id)).map((form) => form.label.toLowerCase());
  await recordAudit(prisma, admin, {
    action: "settings.captcha",
    targetType: "settings",
    targetId: "captcha",
    summary: enabled ? `reCAPTCHA on for: ${labels.join(", ")}${newSecret ? " (new keys)" : ""}.` : `reCAPTCHA off${newSecret ? "; new keys saved" : ""}.`,
  });
  return NextResponse.json({
    message: enabled ? `Saved. The “I'm not a robot” box is on for: ${labels.join(", ")}.` : "Saved. reCAPTCHA is off.",
    hasSecret: !!secretKey,
  });
}
