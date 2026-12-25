import { addReportPhoto, assertCanAddReportPhoto } from "@/lib/reports";
import { receivePhoto } from "@/lib/uploads";

export async function POST(request: Request, { params }: RouteContext<"/api/reports/[id]/photos">) {
  const { id } = await params;
  return receivePhoto(request, (user) => assertCanAddReportPhoto(user, id), (user, photo) => addReportPhoto(user, id, photo));
}
