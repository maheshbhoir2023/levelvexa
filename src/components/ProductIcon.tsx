/** Original line-art illustrations for store categories. */
export type ProductKind = "headphones" | "keyboard" | "mouse" | "chair" | "controller";

const art: Record<ProductKind, React.ReactNode> = {
  headphones: (
    <>
      <path d="M20 62V50a30 30 0 0 1 60 0v12" />
      <rect x="14" y="58" width="16" height="26" rx="6" />
      <rect x="70" y="58" width="16" height="26" rx="6" />
      <path d="M30 82c0 6 6 8 14 8" />
    </>
  ),
  keyboard: (
    <>
      <rect x="8" y="32" width="84" height="38" rx="6" />
      {[0, 1, 2].map((r) =>
        [0, 1, 2, 3, 4, 5, 6, 7].map((c) => <rect key={`${r}${c}`} x={15 + c * 9.5} y={38 + r * 9} width="6" height="5" rx="1" />),
      )}
      <rect x="28" y="62" width="44" height="4" rx="1" />
    </>
  ),
  mouse: (
    <>
      <path d="M50 14c-16 0-24 12-24 28v18c0 16 10 26 24 26s24-10 24-26V42c0-16-8-28-24-28Z" />
      <path d="M50 14v24M26 40h48" />
      <rect x="47" y="22" width="6" height="10" rx="3" />
    </>
  ),
  chair: (
    <>
      <path d="M34 10h32l-2 46H36Z" />
      <path d="M30 56h40v10H30ZM50 66v14M34 88l16-8 16 8M24 44h10M66 44h10M24 44v14M76 44v14" />
      <circle cx="34" cy="90" r="3" />
      <circle cx="66" cy="90" r="3" />
    </>
  ),
  controller: (
    <>
      <path d="M28 34h44c10 0 16 8 18 20l3 16c1 8-6 12-12 6l-9-9H28l-9 9c-6 6-13 2-12-6l3-16c2-12 8-20 18-20Z" />
      <path d="M30 46v12M24 52h12" />
      <circle cx="68" cy="47" r="3" />
      <circle cx="76" cy="55" r="3" />
    </>
  ),
};

export default function ProductIcon({ kind, className = "" }: { kind: ProductKind; className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {art[kind]}
    </svg>
  );
}
