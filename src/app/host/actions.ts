"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { isArea } from "@/config/areas";
import { formAction, readText, type FormState } from "@/lib/actions";
import { parsePhone } from "@/lib/format";
import * as manage from "@/lib/listings/manage";
import { getManagedListing } from "@/lib/listings/queries";
import { fieldErrors, isListingType, parseListingForm, paymentSchema } from "@/lib/listings/schema";
import { requireUser } from "@/lib/session";

const newListing = z.object({
  type: z.custom<"podcast" | "kitchen">(isListingType, "Choose what you're listing."),
  title: z.string().min(5, "Give the space a name of at least 5 letters.").max(80, "Keep the name under 80 characters."),
  area: z.string().refine(isArea, "Choose an area."),
});

const editPath = (id: string) => `/host/listings/${id}`;

export async function createListing(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser("/host/new");
  const parsed = newListing.safeParse({ type: form.get("type"), title: readText(form, "title"), area: readText(form, "area") });
  const errors = parsed.success ? {} : fieldErrors(parsed.error);

  let forHost: { phone: string; name: string } | undefined;
  if (form.has("host_phone")) {
    const phone = parsePhone(readText(form, "host_phone"));
    const name = readText(form, "host_name");
    if (!phone) errors.host_phone = "Enter the host's 10-digit mobile number.";
    if (name.length < 2 || name.length > 80) errors.host_name = "Enter the host's name.";
    forHost = { phone: phone ?? "", name };
  }
  if (!parsed.success || Object.keys(errors).length > 0) return { errors };

  let id = "";
  const state = await formAction(async () => {
    id = await manage.createListing(user, parsed.data, forHost);
    return {};
  });
  if (state.error) return state;
  redirect(editPath(id));
}

export async function updateListing(id: string, _: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser(editPath(id));
  return formAction(async () => {
    const listing = await getManagedListing(id, user);
    if (!listing) return { error: "You don't have access to this." };
    const parsed = parseListingForm(listing.type, form);
    if (!parsed.ok) return { errors: parsed.errors };
    await manage.updateListing(user, id, parsed.data);
    revalidatePath(editPath(id));
    return { success: "Details saved." };
  });
}

export async function savePaymentDetails(id: string, _: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser(editPath(id));
  const parsed = paymentSchema.safeParse({ upi_id: readText(form, "upi_id"), upi_name: readText(form, "upi_name") });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  return formAction(async () => {
    await manage.savePaymentDetails(user, id, parsed.data);
    revalidatePath(editPath(id));
    return { success: "UPI details saved." };
  });
}

export async function changePhoto(id: string, photoId: string, change: "remove" | "cover"): Promise<FormState> {
  const user = await requireUser(editPath(id));
  return formAction(async () => {
    if (change === "remove") await manage.removePhoto(user, id, photoId);
    else await manage.makeCoverPhoto(user, id, photoId);
    revalidatePath(editPath(id));
    return {};
  });
}

export async function submitListing(id: string): Promise<FormState> {
  const user = await requireUser(editPath(id));
  return formAction(async () => {
    await manage.submitListing(user, id);
    revalidatePath(editPath(id));
    return {};
  });
}
