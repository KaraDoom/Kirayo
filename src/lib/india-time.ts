
const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
/** India has one time zone and no clock changes, so the offset is always +05:30. */
const OFFSET = 330 * MINUTE;

/** A calendar date and minutes after midnight in India, as a moment in time. */
export const indiaTime = (date: string, minutes: number) => new Date(Date.parse(`${date}T00:00:00Z`) - OFFSET + minutes * MINUTE);

export const indiaDate = (time: Date) => new Date(time.getTime() + OFFSET).toISOString().slice(0, 10);

export const minutesInIndia = (time: Date) => Math.floor((((time.getTime() + OFFSET) / MINUTE) % 1440 + 1440) % 1440);

export const addDays = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 24 * HOUR).toISOString().slice(0, 10);


