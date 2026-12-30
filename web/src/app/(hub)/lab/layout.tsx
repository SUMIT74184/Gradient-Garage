import LabNav from "@/components/lab/LabNav";

export default function LabLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="space-y-8">
      <LabNav />
      {children}
    </div>
  );
}
