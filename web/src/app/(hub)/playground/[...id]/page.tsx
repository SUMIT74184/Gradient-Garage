import ItemRoute, { itemMetadata } from "@/components/ItemRoute";

export function generateMetadata({ params }: PageProps<"/playground/[...id]">) {
  return itemMetadata("demo", params);
}

export default function Page({ params }: PageProps<"/playground/[...id]">) {
  return <ItemRoute type="demo" params={params} />;
}
