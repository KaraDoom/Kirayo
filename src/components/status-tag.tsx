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

export const DemoTag = () => <span className="tag tag-on">Demo</span>;
