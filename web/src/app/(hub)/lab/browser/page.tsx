import type { Metadata } from "next";
import Link from "next/link";
import OnnxDemo from "@/components/lab/OnnxDemo";
import PlaceNamesDemo from "@/components/lab/PlaceNamesDemo";
import { LabHeader, Panel } from "@/components/lab/ui";
import { PLACE_NAMES } from "@/config/browserModels";
import { itemHref } from "@/lib/itemRoutes";

export const metadata: Metadata = {
  title: "Models that run in your browser",
  description: "Small models running on your own device. Your text and images are never uploaded.",
  alternates: { canonical: "/lab/browser" },
};

const hf = (id: string) => (
  <a href={`https://huggingface.co/${id}`} target="_blank" rel="noreferrer" className="text-brand-hover hover:underline">
    {id} ↗
  </a>
);

export default function BrowserPage() {
  return (
    <div className="space-y-8">
      <LabHeader title="Models in your browser">These run on your own device. What you type or open here is never uploaded, and once a model has loaded there&apos;s no server doing the work.</LabHeader>

      <Panel title="Invent a town name" aside="Our models, 162 KB each">
        <p className="mb-4 max-w-3xl text-sm leading-relaxed text-soft">
          The same letters go to two of our models. One learned town names from everywhere except India; the other is that model fine-tuned on Indian towns.{" "}
          <Link href={itemHref("model", "gradient-garage/placenames-india")} className="text-brand-hover hover:underline">
            How it was trained
          </Link>
        </p>
        <PlaceNamesDemo ids={Object.keys(PLACE_NAMES)} />
      </Panel>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Which sentences mean the same?" aside="Open model, 23 MB">
          <p className="mb-4 text-sm leading-relaxed text-soft">Scores how close each line is in meaning to the first sentence. Not our model: {hf("Xenova/all-MiniLM-L6-v2")}, trained mostly on English.</p>
          <OnnxDemo
            model="Xenova/all-MiniLM-L6-v2"
            task="sentence-similarity"
            size="23 MB"
            samples={["The model overfit after two epochs.", "Training for longer made it worse.", "The GPU ran out of memory.", "Mumbai is on the coast."]}
          />
        </Panel>
        <Panel title="What's in this picture?" aside="Open model, 23 MB">
          <p className="mb-4 text-sm leading-relaxed text-soft">Names what it sees, from 1,000 ImageNet categories. Not our model: {hf("Xenova/mobilevit-small")}, converted from Apple&apos;s MobileViT.</p>
          <OnnxDemo model="Xenova/mobilevit-small" task="image-classification" size="23 MB" />
        </Panel>
      </div>
      <p className="max-w-3xl text-sm leading-relaxed text-muted">
        The two open models download from Hugging Face, and the code that runs them from jsDelivr, only when you press the button. Those sites see your IP address, as with any download. They run in an isolated frame that can&apos;t read this site.
      </p>
    </div>
  );
}
