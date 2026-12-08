import ItemRoute, { itemMetadata } from "@/components/ItemRoute";

export function generateMetadata({ params }: PageProps<"/toolkit/[...id]">) {
  return itemMetadata("library", params);
}

export default function Page({ params }: PageProps<"/toolkit/[...id]">) {
  return <ItemRoute type="library" params={params} />;
}
