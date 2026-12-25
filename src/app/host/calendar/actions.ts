"use server";

import { revalidatePath } from "next/cache";
import { formAction, readText, type FormState } from "@/lib/actions";
import * as bookings from "@/lib/bookings/manage";
import { requireUser } from "@/lib/session";

export async function blockTime(listingId: string, _: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser("/host/calendar");
  return formAction(async () => {
    await bookings.blockTime(user, listingId, readText(form, "date"), Number(readText(form, "from")), Number(readText(form, "to")), readText(form, "note"));
    revalidatePath("/host/calendar");
    return { success: "Time blocked." };
  });
}

export async function unblockTime(listingId: string, holdId: string): Promise<FormState> {
  const user = await requireUser("/host/calendar");
  return formAction(async () => {
    await bookings.unblockTime(user, listingId, holdId);
    revalidatePath("/host/calendar");
    return {};
  });
}
