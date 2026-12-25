import { ChoiceField, Form, SubmitButton, TextArea } from "@/components/form";
import { Reviews } from "@/components/reviews";
import type { BookingView } from "@/lib/bookings/queries";
import { getBookingReview } from "@/lib/reviews";
import { writeReview } from "../actions";

const ratings = { "1": "1", "2": "2", "3": "3", "4": "4", "5": "5" };

export async function BookingReview({ booking }: { booking: BookingView }) {
  const review = await getBookingReview(booking.id);
  if (review) {
    return (
      <section>
        <h2 className="mb-4 text-title">{booking.role === "guest" ? "Your review" : "The guest's review"}</h2>
        <Reviews reviews={[review]} />
      </section>
    );
  }
  if (booking.role !== "guest") return null;
  return (
    <section>
      <h2 className="text-title">Review the space</h2>
      <p className="mt-2 max-w-[60ch]">Anyone can read it, with your first name. You can&apos;t change it later.</p>
      <Form action={writeReview.bind(null, booking.id)} className="mt-5 grid gap-5">
        <ChoiceField name="rating" label="Rating" hint="1 is poor, 5 is great." options={ratings} />
        <TextArea name="body" label="What was it like?" maxLength={1000} className="max-w-xl" />
        <div><SubmitButton busy="Posting…">Post review</SubmitButton></div>
      </Form>
    </section>
  );
}
