import { STORE_LABEL, type StoreId } from "@/lib/core/stores";

export function OfferTag({ className = "" }: { className?: string }) {
  return <span className={`text-[13px] font-semibold text-save ${className}`}>Angebot</span>;
}

export function StoreBadge({ store }: { store: StoreId }) {
  return (
    <span className="rounded-md bg-save-soft px-2 py-1 text-[12px] font-semibold text-save">{STORE_LABEL[store]}</span>
  );
}
