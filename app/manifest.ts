import type { MetadataRoute } from "next";

// TODO(Etappe 7): App-Icons (192/512, maskable) und Service Worker für den Offline-Betrieb.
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
    // „Teilen → Teller“ aus TikTok, Instagram oder dem Browser (Android/Chrome; iOS unterstützt
    // Share Targets für Web-Apps derzeit nicht – dort Link kopieren und in „Entdecken“ einfügen).
    share_target: {
      action: "/teilen",
      method: "GET",
      params: { title: "title", text: "text", url: "url" },
    },
  };
}
