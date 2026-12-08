import { redirect } from "next/navigation";
import { getStudent } from "@/lib/student-auth";

export const instant = false;

/** Labs are for signed-in students: they open from the student area. Visitors are sent to log in. */
export default async function LabsPage() {
  redirect((await getStudent()) ? "/dashboard/labs" : "/login");
}
