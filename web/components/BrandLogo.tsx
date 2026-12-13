"use client";

interface BrandLogoProps {
  size?: "sm" | "lg";
}

export function BrandLogo({ size = "sm" }: BrandLogoProps) {
  const dimensions =
    size === "lg" ? "h-16 w-56 rounded-2xl" : "h-11 w-40 rounded-xl";

  return (
    <div
      className={`relative overflow-hidden bg-black px-2 shadow-xs ring-1 ring-slate-800/40 dark:ring-slate-700 ${dimensions}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/logo.png?v=2"
        alt="SignBridge"
        className="h-full w-full object-cover object-center"
      />
    </div>
  );
}
