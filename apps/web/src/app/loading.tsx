import { Skeleton } from "@/components/ui/states";

export default function Loading() {
  return (
    <main id="main-content" className="mx-auto flex max-w-[640px] flex-col gap-4 px-4 py-8">
      <Skeleton className="h-8 w-40" />
      <Skeleton className="h-28 w-full" />
      <Skeleton className="h-28 w-full" />
    </main>
  );
}
