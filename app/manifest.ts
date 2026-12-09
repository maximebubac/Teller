import type { MetadataRoute } from "next";

// TODO(Etappe 7): App-Icons (192/512, maskable), Service Worker, Share Target.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Teller",
    short_name: "Teller",
    description: "Abendessen für die Woche – nach Budget, Rezepten und Wochenangeboten.",
    lang: "de",
    start_url: "/plan",
    display: "standalone",
    background_color: "#0B0B0C",
    theme_color: "#0B0B0C",
  };
}
