"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { formAction, readText, type FormState } from "@/lib/actions";
import * as bookings from "@/lib/bookings/manage";
import { requireUser } from "@/lib/session";

const path = (id: string) => `/bookings/${id}`;

/** Runs one step on a booking, then shows the page as it now is, even when the step was refused. */
async function step(id: string, run: (user: Awaited<ReturnType<typeof requireUser>>) => Promise<void>): Promise<FormState> {
  const user = await requireUser(path(id));
  const state = await formAction(async () => {
    await run(user);
    return {};
  });
  revalidatePath(path(id));
  return state;
}

export async function requestBooking(listingId: string, _: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser(`/spaces/${listingId}/book`);
  const errors: Record<string, string> = {};
  if (!readText(form, "date")) errors.date = "Choose a date.";
  else if (!readText(form, "start")) errors.start = "Choose a start time.";
  if (readText(form, "purpose").length < 3) errors.purpose = "Say what you'll use the space for.";
  if (Object.keys(errors).length > 0) return { errors };

  let id = "";
  const state = await formAction(async () => {
    id = await bookings.requestBooking(user, listingId, {
      date: readText(form, "date"),
      start: Number(readText(form, "start")),
      hours: Number(readText(form, "hours")),
      people: Number(readText(form, "people")),
      purpose: readText(form, "purpose"),
      extras: form.getAll("extras").map(Number),
      expectedTotal: Number(readText(form, "expected_total")),
    });
    return {};
  });
  if (state.error) {
    revalidatePath(`/spaces/${listingId}/book`);
    return state;
  }
  redirect(path(id));
}

export async function acceptBooking(id: string, _: FormState, form: FormData): Promise<FormState> {
  if (form.get("checked_free") !== "on") return { errors: { checked_free: "Tick that you've checked this slot is free." } };
  return step(id, (user) => bookings.acceptBooking(user, id, true));
}

export const declineBooking = async (id: string) => step(id, (user) => bookings.declineBooking(user, id));
export const withdrawRequest = async (id: string) => step(id, (user) => bookings.withdrawRequest(user, id));
