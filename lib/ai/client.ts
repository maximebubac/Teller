import Anthropic from "@anthropic-ai/sdk";
import { hasAiKey, type Env } from "@/lib/sources/registry";

/**
 * Zugang zur Claude-API – ausschließlich auf dem Server.
 * Der Schlüssel kommt aus `.env.local` (ANTHROPIC_API_KEY) und wird nie an den Browser gegeben.
 */

if (typeof window !== "undefined") {
  throw new Error("lib/ai darf nur auf dem Server geladen werden.");
}

/** Modell lässt sich über ANTHROPIC_MODEL ändern. */
export const DEFAULT_MODEL = "claude-opus-5-5";

export function aiModel(env: Env = process.env): string {
  return env.ANTHROPIC_MODEL?.trim() || DEFAULT_MODEL;
}

let cached: Anthropic | null = null;

/** null, wenn kein Schlüssel hinterlegt ist – Aufrufer zeigen dann einen ehrlichen Hinweis. */
export function getAnthropic(env: Env = process.env): Anthropic | null {
  if (!hasAiKey(env)) return null;
  cached ??= new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, timeout: 60_000, maxRetries: 2 });
  return cached;
}

/** Fehler der KI-Schicht mit deutscher Meldung für die Oberfläche. */
export class AiError extends Error {
  constructor(
    readonly code: "kein-schluessel" | "abgelehnt" | "ungueltig" | "ueberlastet" | "netzwerk" | "api",
    message: string,
  ) {
    super(message);
    this.name = "AiError";
  }
}

/** Übersetzt SDK-Fehler in AiError (spezifisch zuerst). */
export function toAiError(error: unknown): AiError {
  if (error instanceof AiError) return error;
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
    return new AiError("kein-schluessel", "Der KI-Schlüssel wurde abgelehnt. Bitte ANTHROPIC_API_KEY prüfen.");
  }
  if (error instanceof Anthropic.RateLimitError) {
    return new AiError("ueberlastet", "Die KI ist gerade ausgelastet. Bitte in einer Minute erneut versuchen.");
  }
  if (error instanceof Anthropic.APIConnectionError) {
    return new AiError("netzwerk", "Die KI ist gerade nicht erreichbar.");
  }
  if (error instanceof Anthropic.APIError) {
    return new AiError("api", `Die KI hat mit einem Fehler geantwortet (${error.status ?? "unbekannt"}).`);
  }
  return new AiError("api", "Die KI-Auswertung ist fehlgeschlagen.");
}
