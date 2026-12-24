import { requireAdmin } from "@/lib/session";

// Each admin page and action checks again. This only keeps the section tidy.
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin("/admin/listings");
  return children;
}
