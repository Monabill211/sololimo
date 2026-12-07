import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Solo Limo System", short_name: "سولو ليمو", lang: "ar", dir: "rtl",
    start_url: "/", display: "standalone", background_color: "#0b1220", theme_color: "#c9a227",
    icons: [{ src: "/logo.png", sizes: "any", type: "image/png" }],
  };
}
