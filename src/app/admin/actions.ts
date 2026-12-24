"use server";

import { revalidatePath } from "next/cache";
import { formAction, readText, type FormState } from "@/lib/actions";
import { recordFee } from "@/lib/fees";
import * as review from "@/lib/listings/admin";
import * as reports from "@/lib/reports";
import * as reviews from "@/lib/reviews";
import { requireAdmin } from "@/lib/session";
import * as users from "@/lib/users";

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

export async function recordFeePaid(id: string, _: FormState, form: FormData): Promise<FormState> {
  const admin = await requireAdmin("/admin/fees");
  return formAction(async () => {
    await recordFee(admin, id, { status: "paid", paidOn: readText(form, "paid_on") });
    revalidatePath("/admin/fees");
    return {};
  });
}

export async function waiveFee(id: string, _: FormState, form: FormData): Promise<FormState> {
  const admin = await requireAdmin("/admin/fees");
  return formAction(async () => {
    await recordFee(admin, id, { status: "waived", note: readText(form, "note") });
    revalidatePath("/admin/fees");
    return {};
  });
}

export async function closeReport(id: string, _: FormState, form: FormData): Promise<FormState> {
  const admin = await requireAdmin("/admin/reports");
  return formAction(async () => {
    await reports.closeReport(admin, id, readText(form, "answer"));
    revalidatePath("/admin/reports");
    return {};
  });
}

export async function setReviewHidden(id: string, hidden: boolean): Promise<FormState> {
  const admin = await requireAdmin("/admin/reports");
  return formAction(async () => {
    await reviews.setReviewHidden(admin, id, hidden);
    revalidatePath("/admin/reports");
    return {};
  });
}

export async function actOnUser(id: string, _: FormState, form: FormData): Promise<FormState> {
  const admin = await requireAdmin(`/admin/users/${id}`);
  if (!form.has("action")) return { errors: { action: "Choose what to do." } };
  return formAction(async () => {
    await users.actOnUser(admin, id, readText(form, "action") as users.UserAction, readText(form, "note"));
    revalidatePath(`/admin/users/${id}`);
    return { success: "Saved." };
  });
}
