import { AuthCard } from "@/components/student/auth-card";
import { ForgotPasswordForm } from "@/components/student/password-forms";

export const metadata = { title: "Reset your password · Packetwise" };

export default function ForgotPasswordPage() {
  return (
    <AuthCard title="Forgot your password?" intro="Enter the email you signed up with and we'll send you a link to choose a new password.">
      <ForgotPasswordForm />
    </AuthCard>
  );
}
