import { TextField } from "./form";

export function AccountFields({ name, email }: { name: string | null; email: string | null }) {
  return (
    <div className="grid gap-5">
      <TextField name="name" label="Your name" autoComplete="name" defaultValue={name ?? ""} />
      <TextField
        name="email" label="Email address" hint="We'll send an email at every booking step." type="email"
        autoComplete="email" autoCapitalize="none" defaultValue={email ?? ""}
      />
    </div>
  );
}
