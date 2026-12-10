import type { EarningsSummaryDto } from "@servyn/shared";

function pence(minor: number): string {
  return `£${(minor / 100).toFixed(2)}`;
}

interface Props {
  summary: EarningsSummaryDto;
}

const TILES = [
  {
    key: "heldMinor" as const,
    label: "Pending release",
    description: "Held until service is confirmed complete",
  },
  {
    key: "releasedMinor" as const,
    label: "Total paid out",
    description: "Successfully transferred to your bank",
  },
  {
    key: "platformFeesMinor" as const,
    label: "Servyn fees",
    description: "Platform fees on completed bookings",
  },
  {
    key: "refundedMinor" as const,
    label: "Refunded",
    description: "Returned to customers",
  },
];

export function EarningsSummaryTiles({ summary }: Props) {
  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      {TILES.map((tile) => (
        <div
          key={tile.key}
          className="rounded-lg border border-line bg-surface p-5 shadow-soft"
        >
          <p className="text-[12px] uppercase tracking-wide text-mut">{tile.label}</p>
          <p className="mt-1.5 font-serif text-[1.6rem] font-semibold leading-none text-leaf-800">
            {pence(summary[tile.key])}
          </p>
          <p className="mt-1.5 text-[11.5px] text-mut">{tile.description}</p>
        </div>
      ))}
    </div>
  );
}
