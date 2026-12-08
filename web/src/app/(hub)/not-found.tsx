import NotFoundBody from "@/components/NotFoundBody";

/** notFound() inside the hub (an unknown checkpoint, profile or repo): the hub layout already draws the header and footer. */
export default function HubNotFound() {
  return (
    <div className="flex min-h-[60vh] items-center py-8">
      <NotFoundBody />
    </div>
  );
}
