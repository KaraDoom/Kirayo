import "server-only";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { settings } from "../config/settings.ts";
import { endSession, userForToken, type User } from "./auth.ts";

const COOKIE = "kirayo_session";

export async function startSession(token: string) {
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: settings.signIn.sessionDays * 24 * 60 * 60,
  });
}

export async function clearSession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await endSession(token);
  jar.delete(COOKIE);
}

export const currentUser = cache(async (): Promise<User | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  return token ? userForToken(token) : null;
});

/** The signed-in person, with name and email filled in. Sends others to sign in. */
export async function requireUser(returnTo: string): Promise<User & { name: string; email: string }> {
  const user = await currentUser();
  const next = `next=${encodeURIComponent(returnTo)}`;
  if (!user) redirect(`/sign-in?${next}`);
  if (!user.name || !user.email) redirect(`/welcome?${next}`);
  return { ...user, name: user.name, email: user.email };
}

/** Admin screens answer everyone else with "not found". */
export async function requireAdmin(returnTo: string) {
  const user = await requireUser(returnTo);
  if (!user.is_admin) notFound();
  return user;
}
