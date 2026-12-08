import ItemRoute, { itemMetadata } from "@/components/ItemRoute";

export function generateMetadata({ params }: PageProps<"/checkpoints/[...id]">) {
  return itemMetadata("model", params);
}

export default function Page({ params }: PageProps<"/checkpoints/[...id]">) {
  return <ItemRoute type="model" params={params} />;
}
