import ItemRoute, { itemMetadata } from "@/components/ItemRoute";

export function generateMetadata({ params }: PageProps<"/corpus/[...id]">) {
  return itemMetadata("dataset", params);
}

export default function Page({ params }: PageProps<"/corpus/[...id]">) {
  return <ItemRoute type="dataset" params={params} />;
}
