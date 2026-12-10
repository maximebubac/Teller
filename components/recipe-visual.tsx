import { Play } from "lucide-react";
import type { Recipe } from "@/lib/core/types";
import { RecipeArt } from "./recipe-art";
import { RemoteImage } from "./remote-image";

/**
 * Bildflächen für Rezepte. Fremde Bilder werden nur verlinkt, nie kopiert; fehlt eines
 * (oder lädt es nicht), zeichnet Teller eine eigene Teller-Illustration aus den Zutaten.
 */

/** Bild des Rezepts: Foto der Quelle, sonst Illustration */
export function RecipeImage({ recipe, className = "" }: { recipe: Recipe; className?: string }) {
  return (
    <RemoteImage
      src={recipe.imageUrl}
      alt=""
      className={`object-cover ${className}`}
      fallback={<RecipeArt recipe={recipe} className={`block ${className}`} />}
    />
  );
}

/** Vorschau eines Videos: Vorschaubild des Anbieters (falls vorhanden) bzw. Illustration, mit Play-Symbol. */
export function VideoThumb({ recipe, className = "" }: { recipe: Recipe; className?: string }) {
  return (
    <div className={`relative flex items-center justify-center overflow-hidden bg-line ${className}`}>
      <RemoteImage
        src={recipe.imageUrl}
        alt=""
        className="absolute inset-0 h-full w-full object-cover opacity-80"
        fallback={<RecipeArt recipe={recipe} className="absolute inset-0 h-full w-full opacity-70" />}
      />
      <Play size={30} strokeWidth={0} fill="currentColor" className="relative text-ink/85 drop-shadow" aria-hidden="true" />
    </div>
  );
}
