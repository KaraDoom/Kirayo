"use server";

import { revalidatePath } from "next/cache";
import { formAction, readText, type FormState } from "@/lib/actions";
import * as review from "@/lib/listings/admin";
import { requireAdmin } from "@/lib/session";

const path = (id: string) => `/admin/listings/${id}`;

export async function saveChecks(id: string, version: number, _: FormState, form: FormData): Promise<FormState> {
  const admin = await requireAdmin(path(id));
  const passed = Object.fromEntries(review.checkKeys.map((key) => [key, form.get(key) === "on"])) as Record<review.CheckKey, boolean>;
  return formAction(async () => {
    await review.saveChecks(admin, id, passed, readText(form, "visited_on") || null, version);
    revalidatePath(path(id));
    return { success: "Checks saved." };
  });
}

export async function approve(id: string, version: number): Promise<FormState> {
  const admin = await requireAdmin(path(id));
  return formAction(async () => {
    await review.approveListing(admin, id, version);
    revalidatePath(path(id));
    return {};
  });
}

export async function requestChanges(id: string, _: FormState, form: FormData): Promise<FormState> {
  const admin = await requireAdmin(path(id));
  return formAction(async () => {
    await review.requestChanges(admin, id, readText(form, "note"));
    revalidatePath(path(id));
    return {};
  });
}

export async function resume(id: string): Promise<FormState> {
  const admin = await requireAdmin(path(id));
  return formAction(async () => {
    await review.resumeListing(admin, id);
    revalidatePath(path(id));
    return {};
  });
}
