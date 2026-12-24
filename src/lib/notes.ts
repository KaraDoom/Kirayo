import { UserError } from "./errors.ts";
import { aadhaarProblem } from "./listings/schema.ts";

/** Checks free text that someone else will read. `ask` starts the error, as in "Say why". */
export function cleanNote(note: string, ask: string, longest = 500): string {
  const text = note.trim();
  if (text.length < 3 || text.length > longest) throw new UserError(`${ask}, in 3 to ${longest.toLocaleString("en-IN")} characters.`);
  const problem = aadhaarProblem(text);
  if (problem) throw new UserError(problem);
  return text;
}

export const isId = (id: string) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id);
