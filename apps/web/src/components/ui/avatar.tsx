import Image from "next/image";

export interface AvatarProps {
  src: string | null | undefined;
  name: string;
  size?: 32 | 40 | 96;
}

const SIZE_MAP = {
  32: "h-8 w-8 text-xs",
  40: "h-10 w-10 text-sm",
  96: "h-24 w-24 text-2xl",
} as const;

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return "?";
  }
  const first = parts[0]?.[0] ?? "";
  const second = parts.length > 1 ? (parts[1]?.[0] ?? "") : "";
  return `${first}${second}`.toUpperCase();
}

export function Avatar({ src, name, size = 40 }: AvatarProps) {
  const sizeClass = SIZE_MAP[size];

  if (src) {
    return (
      <Image
        src={src}
        alt={`${name}'s avatar`}
        width={size}
        height={size}
        unoptimized
        className={`${sizeClass} shrink-0 rounded-full border border-border object-cover`}
      />
    );
  }

  return (
    <span
      aria-label={`${name}'s avatar`}
      className={`${sizeClass} inline-flex shrink-0 items-center justify-center rounded-full border border-border bg-bg font-heading font-semibold text-text`}
    >
      {getInitials(name)}
    </span>
  );
}
