import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { adminGuard, getAdmin } from "@/lib/admin-auth";
import { recordAudit } from "@/lib/admin/audit";
import { getStripeConfig, keyMode, saveStripeConfig, StripeError, stripeRequest } from "@/lib/billing/stripe";

/**
 * Save the Stripe keys from Admin → Billing → Stripe connection:
 * { secretKey?: "sk_test_…" | "sk_live_…", webhookSecret?: "whsec_…" }
 * A field left empty keeps what is saved. The keys are never sent back to the browser.
 */
export async function PUT(request: Request) {
  const denied = await adminGuard();
  if (denied) return denied;
  const admin = (await getAdmin())!;

  const body = await request.json().catch(() => null);
  const secretKey = typeof body?.secretKey === "string" ? body.secretKey.trim() : "";
  const webhookSecret = typeof body?.webhookSecret === "string" ? body.webhookSecret.trim() : "";
  if (!secretKey && !webhookSecret) return NextResponse.json({ error: "Paste a key to save." }, { status: 400 });

  if (secretKey) {
    if (!/^(sk|rk)_(test|live)_[A-Za-z0-9]{8,}$/.test(secretKey)) {
      return NextResponse.json({ error: "That isn't a Stripe secret key. It starts with sk_test_ or sk_live_ (pk_ is the public key, which isn't needed here)." }, { status: 400 });
    }
    try {
      await stripeRequest("GET", "/account", undefined, secretKey);
    } catch (error) {
      // 401 means Stripe refused the key. Other errors (for example a restricted key without permission to read the account) still mean the key exists.
      if (!(error instanceof StripeError) || error.status === 401 || error.status === 0) {
        return NextResponse.json({ error: error instanceof StripeError && error.status === 401 ? "Stripe didn't accept that key. Copy it again from Stripe → Developers → API keys." : "Couldn't reach Stripe to check the key. Try again." }, { status: 400 });
      }
    }
  }
  if (webhookSecret && !/^whsec_[A-Za-z0-9+/=_-]{8,}$/.test(webhookSecret)) {
    return NextResponse.json({ error: "That isn't a webhook signing secret. It starts with whsec_ and is shown on the webhook endpoint's page in Stripe." }, { status: 400 });
  }

  const before = keyMode((await getStripeConfig()).secretKey);
  await saveStripeConfig({ ...(secretKey ? { secretKey } : {}), ...(webhookSecret ? { webhookSecret } : {}) });
  const after = secretKey ? keyMode(secretKey) : before;
  await recordAudit(prisma, admin, {
    action: "settings.stripe",
    targetType: "settings",
    targetId: "stripe",
    summary: `Stripe ${[secretKey && `${after} secret key`, webhookSecret && "webhook signing secret"].filter(Boolean).join(" and ")} saved.`,
  });

  const switched = before && after && before !== after;
  return NextResponse.json({
    message: switched
      ? `Saved. You switched from ${before} keys to ${after} keys: plans created with the old keys don't exist in the new Stripe account, and the webhook signing secret must be the one from the matching ${after}-mode webhook.`
      : "Saved.",
  });
}
