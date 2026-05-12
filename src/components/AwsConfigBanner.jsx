import { isAwsConfigured } from "../config/env";

/**
 * AWS ortam değişkenleri eksikse kullanıcıya görünür uyarı.
 */
export default function AwsConfigBanner() {
  if (isAwsConfigured()) return null;

  return (
    <div
      className="mb-6 rounded-xl border border-amber-500/40 bg-amber-950/40 px-4 py-3 text-sm text-amber-100"
      role="alert"
    >
      <p className="font-semibold text-amber-200">AWS yapılandırması eksik</p>
      <p className="mt-1 text-amber-100/90">
        Proje kökünde <code className="rounded bg-slate-900/80 px-1.5 py-0.5 text-xs">.env</code>{" "}
        dosyasında <code className="rounded bg-slate-900/80 px-1.5 py-0.5 text-xs">VITE_AWS_*</code>{" "}
        değişkenlerini doldurun ve geliştirme sunucusunu yeniden başlatın.
      </p>
    </div>
  );
}
