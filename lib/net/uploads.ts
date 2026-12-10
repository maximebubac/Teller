import { IMAGE_TYPES, MAX_IMAGE_BYTES, MAX_PDF_BYTES, type FlyerFile, type ImageType } from "@/lib/ai/flyer-extraction";

/** Bilder und PDFs aus einem Formular lesen und prüfen (Grenzen der Claude-API). */
export async function readUploads(form: FormData, max: number): Promise<{ files: FlyerFile[] } | { error: string; status: number }> {
  const uploads = form.getAll("files").filter((f): f is File => typeof f !== "string" && f.size > 0);
  if (uploads.length > max) return { error: `Höchstens ${max} Dateien auf einmal.`, status: 413 };
  const files: FlyerFile[] = [];
  for (const file of uploads) {
    if (file.type === "application/pdf") {
      if (file.size > MAX_PDF_BYTES) return { error: "Das PDF ist größer als 20 MB.", status: 413 };
      files.push({ kind: "pdf", data: Buffer.from(await file.arrayBuffer()) });
    } else if ((IMAGE_TYPES as readonly string[]).includes(file.type)) {
      if (file.size > MAX_IMAGE_BYTES) return { error: `„${file.name}“ ist größer als 5 MB.`, status: 413 };
      files.push({ kind: "image", mediaType: file.type as ImageType, data: Buffer.from(await file.arrayBuffer()) });
    } else {
      return { error: `„${file.name}“: nur Bilder (JPG, PNG, WebP) oder PDF.`, status: 415 };
    }
  }
  return { files };
}
