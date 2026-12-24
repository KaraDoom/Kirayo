import { NotAllowedError } from "@/lib/errors";
import { addPhoto } from "@/lib/listings/manage";
import { getManagedListing } from "@/lib/listings/queries";
import { receivePhoto } from "@/lib/uploads";

export async function POST(request: Request, { params }: RouteContext<"/api/listings/[id]/photos">) {
  const { id } = await params;
  return receivePhoto(
    request,
    async (user) => {
      if (!(await getManagedListing(id, user))) throw new NotAllowedError();
    },
    (user, photo) => addPhoto(user, id, photo),
  );
}
