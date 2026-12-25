import { settings } from "../config/settings.ts";
import { minutesInIndia } from "./india-time.ts";

const rupees = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
export const formatInr = (amount: number) => `₹${rupees.format(amount)}`;

export const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;

/** Minutes after midnight as "9:30 am". 1440 is midnight at the end of the day. */
export function formatMinutes(minutes: number): string {
  if (minutes === 1440) return "midnight";
  const hour = Math.floor(minutes / 60);
  const minute = minutes % 60;
  return `${hour % 12 || 12}${minute ? `:${String(minute).padStart(2, "0")}` : ""} ${hour < 12 ? "am" : "pm"}`;
}

const dayFormat = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
/** A calendar date ("YYYY-MM-DD") as "24 December 2026". */
export const formatDate = (date: string) => dayFormat.format(new Date(`${date}T00:00:00Z`));

const timeFormat = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: settings.timeZone,
});
/** A moment in time, shown in India. */
export const formatTime = (time: Date) => timeFormat.format(time);

/** Today's calendar date in India. */
export const todayInIndia = (now = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: settings.timeZone }).format(now);

export function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

/** 0 is Sunday. */
export const weekdayOf = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();

export function formatPhone(phone: string): string {
  return phone.replace(/^\+91(\d{5})(\d{5})$/, "+91 $1 $2");
}

/** Accepts the ways people type an Indian mobile number. Returns +91XXXXXXXXXX or null. */
export function parsePhone(input: string): string | null {
  const digits = input.replace(/[\s().-]/g, "").replace(/^(\+91|0091|91(?=\d{10}$)|0)/, "");
  return /^[6-9]\d{9}$/.test(digits) ? `+91${digits}` : null;
}

const slotDay = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: settings.timeZone });
/** A booked slot as "Tue 29 Dec 2026, 12 pm to 2 pm". */
export function formatSlot(from: Date, to: Date): string {
  const end = minutesInIndia(to);
  return `${slotDay.format(from).replaceAll(",", "")}, ${formatMinutes(minutesInIndia(from))} to ${formatMinutes(end === 0 ? 1440 : end)}`;
}

export const countOf = (total: number, one: string, many: string) => `${total} ${total === 1 ? one : many}`;
