"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { formAction, readText, type FormState } from "@/lib/actions";
import * as bookings from "@/lib/bookings/manage";
import * as steps from "@/lib/bookings/steps";
import * as reports from "@/lib/reports";
import { writeReview as saveReview } from "@/lib/reviews";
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

export async function markAdvancePaid(id: string, _: FormState, form: FormData): Promise<FormState> {
  if (form.get("paid") !== "on") return { errors: { paid: "Tick this once you've sent the money." } };
  return step(id, (user) => steps.markAdvancePaid(user, id, readText(form, "reference")));
}

export const confirmAdvance = async (id: string) => step(id, (user) => steps.confirmAdvance(user, id));
export const reportAdvanceMissing = async (id: string) => step(id, (user) => steps.reportAdvanceMissing(user, id));
export const cancelAsGuest = async (id: string, expectedRefund: number) => step(id, (user) => steps.cancelAsGuest(user, id, expectedRefund));
export const cancelAsHost = async (id: string, _: FormState, form: FormData) =>
  step(id, (user) => steps.cancelAsHost(user, id, readText(form, "reason")));
export const markNoShow = async (id: string) => step(id, (user) => steps.markNoShow(user, id));
export const markRefundSent = async (id: string, _: FormState, form: FormData) =>
  step(id, (user) => steps.markRefundSent(user, id, readText(form, "reference")));
export const markRefundReceived = async (id: string) => step(id, (user) => steps.markRefundReceived(user, id));
export const reportRefundMissing = async (id: string) => step(id, (user) => steps.reportRefundMissing(user, id));

const adminDecisions = {
  confirm_advance: steps.adminConfirmAdvance,
  release_slot: steps.adminReleaseSlot,
  complete: steps.adminComplete,
  not_as_listed: steps.markNotAsListed,
  waive_refund: steps.waiveRefund,
};
export type AdminDecision = keyof typeof adminDecisions;

export async function decideAsAdmin(id: string, _: FormState, form: FormData): Promise<FormState> {
  const decision = readText(form, "decision");
  if (!Object.hasOwn(adminDecisions, decision)) return { errors: { decision: "Choose what to do." } };
  return step(id, (user) => adminDecisions[decision as AdminDecision](user, id, readText(form, "note")));
}

export const confirmItHappened = async (id: string) => step(id, (user) => steps.confirmItHappened(user, id));

export async function writeReview(id: string, _: FormState, form: FormData): Promise<FormState> {
  if (!form.has("rating")) return { errors: { rating: "Choose a rating." } };
  return step(id, (user) => saveReview(user, id, Number(form.get("rating")), readText(form, "body")));
}

export async function reportProblem(id: string, _: FormState, form: FormData): Promise<FormState> {
  if (!form.has("reason")) return { errors: { reason: "Choose what's wrong." } };
  return step(id, async (user) => void (await reports.reportBooking(user, id, readText(form, "reason"), readText(form, "details"))));
}

export const reportDamage = async (id: string, _: FormState, form: FormData) =>
  step(id, async (user) => void (await reports.reportDamage(user, id, readText(form, "details"))));
