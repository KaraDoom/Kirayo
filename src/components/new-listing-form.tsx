import { createListing } from "@/app/host/actions";
import { listingTypes } from "@/lib/listings/schema";
import { AreaOptions } from "./area-options";
import { ChoiceField, Form, SelectField, SubmitButton, TextField } from "./form";

export function NewListingForm({ forHost }: { forHost?: boolean }) {
  return (
    <Form action={createListing}>
      <div className="grid gap-6">
        {forHost && (
          <>
            <TextField name="host_name" label="Host's name" />
            <TextField
              name="host_phone" label="Host's mobile number" type="tel" inputMode="tel"
              hint="The listing belongs to this number. The host sees it when they sign in."
            />
          </>
        )}
        <ChoiceField name="type" label="What is it?" hint="This can't be changed later." options={listingTypes} />
        <TextField name="title" label="Name of the space" hint="Guests see this first. Leave out phone numbers and the address." maxLength={80} />
        <SelectField name="area" label="Area" defaultValue="">
          <option value="">Choose an area</option>
          <AreaOptions />
        </SelectField>
      </div>
      <div className="mt-8">
        <SubmitButton busy="Creating…">Create draft</SubmitButton>
      </div>
    </Form>
  );
}
