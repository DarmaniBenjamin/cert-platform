import { AuthCard } from "@/components/student/auth-card";
import { ForgotPasswordForm } from "@/components/student/password-forms";
import { captchaFor } from "@/lib/recaptcha";

export const instant = false;
export const metadata = { title: "Reset your password · PassPath" };

export default async function ForgotPasswordPage() {
  return (
    <AuthCard title="Forgot your password?" intro="Enter the email you signed up with and we'll send you a link to choose a new password.">
      <ForgotPasswordForm captcha={await captchaFor("forgot")} />
    </AuthCard>
  );
}
