import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "ePrezent | Portal Universitar",
    short_name: "ePrezent",
    lang: "ro",
    start_url: "/orar",
    display: "standalone",
    background_color: "#f1f3f9",
    theme_color: "#4f46e5",
    icons: [192, 512].map(size => ({
      src: `/icon-${size}.png`, sizes: `${size}x${size}`, type: "image/png",
    })),
  };
}
