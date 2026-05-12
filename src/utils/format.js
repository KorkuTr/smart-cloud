/** Dosya boyutunu okunabilir metne çevirir. */
export function formatBytes(bytes) {
  if (bytes == null || Number.isNaN(bytes)) return "—";
  const n = Number(bytes);
  if (n === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.min(Math.floor(Math.log(n) / Math.log(k)), sizes.length - 1);
  return `${parseFloat((n / k ** i).toFixed(i === 0 ? 0 : 2))} ${sizes[i]}`;
}
