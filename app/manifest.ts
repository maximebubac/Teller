import type { MetadataRoute } from "next";

// Offline-Betrieb: public/sw.js (Registrierung in components/pwa.tsx).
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
    orientation: "portrait",
    categories: ["food", "lifestyle", "shopping"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    // „Teilen → Teller“ aus TikTok, Instagram oder dem Browser (Android/Chrome; iOS unterstützt
    // Share Targets für Web-Apps derzeit nicht – dort Link kopieren und in „Entdecken“ einfügen).
    share_target: {
      action: "/teilen",
      method: "GET",
      params: { title: "title", text: "text", url: "url" },
    },
  };
}
