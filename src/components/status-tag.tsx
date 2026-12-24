import { bookingStatuses, type BookingStatus } from "@/lib/bookings/status";
import { statusLabels, type ListingStatus } from "@/lib/listings/schema";

const styles: Record<ListingStatus, string> = {
  draft: "tag-out",
  pending: "",
  changes_needed: "tag-warn",
  live: "tag-in",
  paused: "tag-warn",
  removed: "tag-out",
};

export const StatusTag = ({ status }: { status: ListingStatus }) => (
  <span className={`tag ${styles[status]}`}>{statusLabels[status]}</span>
);

const bookingStyles: Partial<Record<BookingStatus, string>> = {
  requested: "",
  accepted: "tag-warn",
  advance_marked: "",
  confirmed: "tag-in",
  completed: "tag-in",
};

export const BookingTag = ({ status }: { status: BookingStatus }) => (
  <span className={`tag ${bookingStyles[status] ?? "tag-out"}`}>{bookingStatuses[status]}</span>
);

export const DemoTag = () => <span className="tag tag-on">Demo</span>;

const userStatus = { active: ["Active", ""], paused: ["Paused", "tag-warn"], removed: ["Removed", "tag-out"] } as const;
export const UserTag = ({ status }: { status: keyof typeof userStatus }) => (
  <span className={`tag ${userStatus[status][1]}`}>{userStatus[status][0]}</span>
);
