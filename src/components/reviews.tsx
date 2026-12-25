import { formatDate } from "@/lib/format";
import { indiaDate } from "@/lib/india-time";
import type { Review } from "@/lib/reviews";

export function Reviews({ reviews, action }: { reviews: Review[]; action?: (review: Review) => React.ReactNode }) {
  return (
    <ul className="ruled">
      {reviews.map((review) => (
        <li key={review.id} className="py-5">
          <p className="font-semibold">{review.rating} out of 5</p>
          <p className="mt-1 max-w-[65ch] whitespace-pre-line">{review.body}</p>
          <p className="mt-1 text-sm text-muted">{review.first_name}, {formatDate(indiaDate(review.created_at))}</p>
          {action?.(review)}
        </li>
      ))}
    </ul>
  );
}
