/** A problem the person can fix. Its message is shown to them as it is. */
export class UserError extends Error {}

/** The person may not see or do this. Pages answer it with "not found". */
export class NotAllowedError extends Error {
  constructor() {
    super("You don't have access to this.");
  }
}
