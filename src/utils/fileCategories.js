/** S3 anahtarından dosya uzantısı (küçük harf, noktasız). */
export function getExtensionFromKey(key) {
  const name = key.split("/").pop() || "";
  const dot = name.lastIndexOf(".");
  if (dot < 0 || dot === name.length - 1) return "";
  return name.slice(dot + 1).toLowerCase();
}

/**
 * Uzantıya göre kategori (Dosyalarım grupları için sıralı id).
 */
export function getCategoryForExtension(ext) {
  const e = (ext || "").toLowerCase();

  if (["jpg", "jpeg", "png", "gif", "webp", "svg", "bmp", "ico", "heic", "avif"].includes(e)) {
    return { id: "images", label: "Görseller", order: 0 };
  }
  if (e === "pdf") {
    return { id: "pdf", label: "PDF belgeleri", order: 1 };
  }
  if (["doc", "docx", "txt", "rtf", "odt", "md"].includes(e)) {
    return { id: "text", label: "Metin ve Office", order: 2 };
  }
  if (["mp4", "webm", "mov", "avi", "mkv"].includes(e)) {
    return { id: "video", label: "Videolar", order: 3 };
  }
  if (["mp3", "wav", "ogg", "m4a", "flac"].includes(e)) {
    return { id: "audio", label: "Ses", order: 4 };
  }
  if (["json", "xml", "csv", "yaml", "yml"].includes(e)) {
    return { id: "data", label: "Veri / yapılandırma", order: 5 };
  }
  if (["zip", "rar", "7z", "tar", "gz"].includes(e)) {
    return { id: "archive", label: "Arşivler", order: 6 };
  }
  if (e) {
    return { id: `ext_${e}`, label: `.${e} dosyaları`, order: 100 };
  }
  return { id: "other", label: "Uzantısız / diğer", order: 99 };
}

/** Aynı kategorideki dosyaları birleştirmek için sıralama anahtarı. */
export function compareCategories(a, b) {
  if (a.order !== b.order) return a.order - b.order;
  return a.label.localeCompare(b.label, "tr");
}
