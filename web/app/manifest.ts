import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "SignBridge — Two-Way BISINDO Communication",
    short_name: "SignBridge",
    description:
      "Accessible two-way conversation between a Deaf BISINDO signer and a hearing speaker.",
    start_url: "/",
    display: "standalone",
    background_color: "#070b12",
    theme_color: "#000000",
    icons: [
      {
        src: "/logo.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/logo.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
