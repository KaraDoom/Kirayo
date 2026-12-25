"use server";

import { formAction, readText, type FormState } from "@/lib/actions";
import * as reports from "@/lib/reports";
import { requireUser } from "@/lib/session";

export async function reportListing(id: string, _: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser(`/spaces/${id}/report`);
  return formAction(async () => {
    await reports.reportListing(user, id, readText(form, "reason"), readText(form, "details"));
    return { success: "Report sent. Thank you, Kirayo will look into it." };
  });
}
