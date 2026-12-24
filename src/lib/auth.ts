import "server-only";
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { settings } from "../config/settings.ts";
import { db, transaction } from "./db.ts";
import { env } from "./env.ts";
import { UserError } from "./errors.ts";
import { smsProvider } from "./sms/index.ts";

const rules = settings.signIn;

export type User = {
  id: string;
  phone: string;
  name: string | null;
  email: string | null;
  is_admin: boolean;
};

const keyed = (value: string) => createHmac("sha256", env().APP_SECRET).update(value).digest("hex");
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export const needsTestPassword = () => env().SMS_PROVIDER === "private-test";

function assertTestPassword(given: string) {
  // Hashed first, so the comparison takes the same time whatever was typed.
  const matches = timingSafeEqual(Buffer.from(keyed(`test:${given}`)), Buffer.from(keyed(`test:${env().TEST_PASSWORD}`)));
  if (!matches) throw new UserError("That test password isn't right.");
}

/** Sends a sign-in code. Returns the code only in the two test modes. */
export async function requestCode(phone: string, ipAddress: string, testPassword = ""): Promise<{ codeOnScreen: string | null }> {
  if (needsTestPassword()) assertTestPassword(testPassword);
  const provider = smsProvider();
  const ipHash = keyed(`ip:${ipAddress}`);
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");

  const id = await transaction(async (client) => {
    // Two requests at the same moment must not both slip under the limits.
    await client.query("select pg_advisory_xact_lock(hashtext('otp-address:' || $1))", [ipHash]);
    await client.query("select pg_advisory_xact_lock(hashtext('otp-phone:' || $1))", [phone]);
    const { rows } = await client.query<{ for_phone: number; for_address: number; too_soon: boolean }>(
      `select count(*) filter (where phone = $1)::int as for_phone,
              count(*) filter (where ip_hash = $2)::int as for_address,
              coalesce(bool_or(phone = $1 and created_at > now() - make_interval(secs => $3)), false) as too_soon
         from otp_codes
        where (phone = $1 or ip_hash = $2) and created_at > now() - interval '1 hour'`,
      [phone, ipHash, rules.resendSeconds],
    );
    const recent = rows[0]!;
    if (recent.too_soon) throw new UserError(`Wait ${rules.resendSeconds} seconds before asking for another code.`);
    if (recent.for_phone >= rules.codesPerPhonePerHour || recent.for_address >= rules.codesPerAddressPerHour) {
      throw new UserError("Too many codes requested. Try again in an hour.");
    }
    const inserted = await client.query<{ id: string }>(
      `insert into otp_codes (phone, ip_hash, code_hash, expires_at)
       values ($1, $2, $3, now() + make_interval(mins => $4)) returning id`,
      [phone, ipHash, keyed(`code:${phone}:${code}`), rules.codeMinutes],
    );
    return inserted.rows[0]!.id;
  });

  try {
    await provider.sendCode(phone, code);
  } catch (error) {
    console.error("Sending a sign-in code failed", error);
    // The row stays, so failures count towards the limits. It can't be used.
    await db().query("update otp_codes set used_at = now() where id = $1", [id]);
    throw new UserError("We couldn't send the code. Try again in a minute.");
  }
  return { codeOnScreen: provider.showsCodeOnScreen ? code : null };
}

/** Checks a code and signs the person in, creating their account the first time. */
export async function verifyCode(phone: string, code: string): Promise<{ token: string; user: User }> {
  const outcome = await transaction(async (client) => {
    const { rows } = await client.query<{ id: string; code_hash: string; attempts: number; expired: boolean }>(
      `select id, code_hash, attempts, expires_at <= now() as expired
         from otp_codes where phone = $1 and used_at is null
        order by created_at desc limit 1 for update`,
      [phone],
    );
    const latest = rows[0];
    if (!latest || latest.expired || latest.attempts >= rules.codeAttempts) return "expired" as const;

    const given = Buffer.from(keyed(`code:${phone}:${code}`));
    if (!timingSafeEqual(given, Buffer.from(latest.code_hash))) {
      await client.query("update otp_codes set attempts = attempts + 1 where id = $1", [latest.id]);
      return "wrong" as const;
    }
    await client.query("update otp_codes set used_at = now() where phone = $1 and used_at is null", [phone]);

    const upserted = await client.query<User & { status: string }>(
      `insert into users (phone, phone_verified_at) values ($1, now())
       on conflict (phone) do update set phone_verified_at = coalesce(users.phone_verified_at, now())
       returning id, phone, name, email, is_admin, status`,
      [phone],
    );
    const { status, ...user } = upserted.rows[0]!;
    if (status !== "active") return "blocked" as const;

    if (phone === env().ADMIN_PHONE && !user.is_admin) {
      const promoted = await client.query(
        "update users set is_admin = true where id = $1 and not exists (select 1 from users where is_admin)",
        [user.id],
      );
      user.is_admin = promoted.rowCount === 1;
    }

    const token = randomBytes(32).toString("base64url");
    await client.query(
      "insert into sessions (token_hash, user_id, expires_at) values ($1, $2, now() + make_interval(days => $3))",
      [hashToken(token), user.id, rules.sessionDays],
    );
    return { token, user };
  });

  // Decided inside the transaction, raised outside it, so wrong attempts are saved.
  if (outcome === "expired") throw new UserError("That code has expired. Ask for a new one.");
  if (outcome === "wrong") throw new UserError("That code isn't right. Check it and try again.");
  if (outcome === "blocked") throw new UserError("This account is paused. Contact Kirayo.");
  return outcome;
}

export async function userForToken(token: string): Promise<User | null> {
  const { rows } = await db().query<User>(
    `select u.id, u.phone, u.name, u.email, u.is_admin
       from sessions s join users u on u.id = s.user_id
      where s.token_hash = $1 and s.expires_at > now() and u.status = 'active'`,
    [hashToken(token)],
  );
  return rows[0] ?? null;
}

export async function endSession(token: string): Promise<void> {
  await db().query("delete from sessions where token_hash = $1", [hashToken(token)]);
}

export async function saveProfile(userId: string, name: string, email: string): Promise<void> {
  await db().query("update users set name = $2, email = $3 where id = $1", [userId, name, email]);
}
