import { useCallback, useEffect, useMemo, useState } from "react";
import { ListObjectsV2Command, GetObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { toast } from "react-toastify";
import { s3Client } from "../services/awsClients";
import { getBucketName, isAwsConfigured } from "../config/env";
import { formatBytes } from "../utils/format";
import AwsConfigBanner from "../components/AwsConfigBanner";
import { compareCategories, getCategoryForExtension, getExtensionFromKey } from "../utils/fileCategories";
import { auth } from "../firebase/firebase";
import { onAuthStateChanged } from "firebase/auth";

function FileCard({ file, onView, onDownload, onDelete }) {
  const ext = getExtensionFromKey(file.Key);
  const fileExtension = ext ? ext.toUpperCase() : "?";
  const fileName = file.Key.split("/").pop();
  const cat = getCategoryForExtension(ext);

  return (
    <div className="group relative flex flex-col justify-between overflow-hidden rounded-xl border border-slate-700 bg-slate-900 p-5 shadow-lg transition hover:border-indigo-500">
      <div className="absolute left-3 top-3 z-10 flex max-w-[85%] flex-col gap-1">
        <span className="inline-flex w-fit rounded-md bg-indigo-600 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white shadow-md">
          {fileExtension}
        </span>
        <span className="inline-flex w-fit rounded-md bg-slate-700/90 px-2 py-0.5 text-[10px] font-medium text-slate-300">
          {cat.label}
        </span>
      </div>

      <div onClick={() => onView(file.Key)} className="mb-6 mt-10 cursor-pointer">
        <div className="mb-1 truncate text-base font-medium text-slate-200 transition group-hover:text-indigo-400">{fileName}</div>
        <div className="text-sm text-slate-500">{formatBytes(file.Size)}</div>
      </div>

      <div className="flex gap-2 justify-between">
        <button
          type="button"
          onClick={() => onView(file.Key)}
          className="flex-1 rounded-lg bg-slate-800 py-2 text-xs transition hover:bg-slate-700"
        >
          Görüntüle
        </button>
        <button
          type="button"
          onClick={() => onDownload(file.Key)}
          className="flex-1 rounded-lg bg-blue-700 py-2 text-xs transition hover:bg-blue-600"
        >
          İndir
        </button>
        <button
          type="button"
          onClick={() => onDelete(file.Key)}
          className="rounded-lg bg-red-950/50 px-3.5 py-2 text-red-200 transition hover:bg-red-700"
          aria-label="Sil"
        >
          🗑️
        </button>
      </div>
    </div>
  );
}

function MyFiles() {
  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchFiles = useCallback(async () => {
    const user = auth.currentUser;
    if (!user) {
      setError("Lütfen giriş yapın.");
      setFiles([]);
      setLoading(false);
      return;
    }
    if (!isAwsConfigured()) {
      setError("AWS yapılandırması eksik.");
      setFiles([]);
      setLoading(false);
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const command = new ListObjectsV2Command({ Bucket: getBucketName(), Prefix: `${user.uid}/` });
      const response = await s3Client.send(command);
      setFiles(response.Contents || []);
    } catch (err) {
      console.error(err);
      setError(err.message || "Dosyalar alınamadı.");
      toast.error("Dosya listesi yüklenemedi.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user) {
        void fetchFiles();
      } else {
        setFiles([]);
        setLoading(false);
        setError("Lütfen giriş yapın.");
      }
    });
    return () => unsubscribe();
  }, [fetchFiles]);

  const grouped = useMemo(() => {
    const map = new Map();
    for (const file of files) {
      const ext = getExtensionFromKey(file.Key);
      const cat = getCategoryForExtension(ext);
      if (!map.has(cat.id)) {
        map.set(cat.id, { cat, items: [] });
      }
      map.get(cat.id).items.push(file);
    }
    const sections = Array.from(map.values());
    sections.sort((a, b) => compareCategories(a.cat, b.cat));
    for (const s of sections) {
      s.items.sort((x, y) => (x.Key || "").localeCompare(y.Key || "", "tr"));
    }
    return sections;
  }, [files]);

  const handleFileAction = async (key, action = "view") => {
    try {
      const command = new GetObjectCommand({ Bucket: getBucketName(), Key: key });
      const signedUrl = await getSignedUrl(s3Client, command, { expiresIn: 3600 });

      if (action === "view") {
        window.open(signedUrl, "_blank", "noopener,noreferrer");
      } else {
        const link = document.createElement("a");
        link.href = signedUrl;
        link.setAttribute("download", key.split("/").pop());
        document.body.appendChild(link);
        link.click();
        link.remove();
      }
    } catch (err) {
      console.error(err);
      toast.error("Bağlantı oluşturulamadı.");
    }
  };

  const deleteFile = async (key) => {
    if (!window.confirm("Bu dosyayı silmek istediğine emin misin?")) return;
    try {
      const command = new DeleteObjectCommand({ Bucket: getBucketName(), Key: key });
      await s3Client.send(command);
      toast.success("Dosya silindi.");
      fetchFiles();
    } catch (err) {
      console.error(err);
      toast.error("Silme başarısız: " + (err.message || ""));
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 p-8 text-white">
      <div className="mb-8 flex flex-col gap-4 border-b border-slate-700 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold">Dosyalarım</h1>
          <p className="mt-1 text-sm text-slate-400">Dosyalar uzantı ve türe göre gruplanır (ör. JPEG, PDF).</p>
        </div>
        <button
          type="button"
          onClick={() => fetchFiles()}
          disabled={loading || !isAwsConfigured()}
          className="rounded-xl bg-slate-800 px-4 py-2 text-sm font-semibold text-slate-200 transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Listeyi yenile
        </button>
      </div>

      <AwsConfigBanner />

      {error && (
        <p className="mb-6 rounded-lg border border-red-500/30 bg-red-950/30 px-4 py-3 text-red-200">{error}</p>
      )}

      {loading ? (
        <div className="text-slate-400">Yükleniyor...</div>
      ) : files.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-700 bg-slate-900/40 px-8 py-16 text-center text-slate-400">
          Henüz bucket&apos;ta dosya yok. Önce bir dosya yükleyin veya AWS izinlerinizi kontrol edin.
        </div>
      ) : (
        <div className="space-y-12">
          {grouped.map(({ cat, items }) => (
            <section key={cat.id}>
              <h2 className="mb-4 flex items-center gap-2 border-b border-slate-800 pb-2 text-lg font-semibold text-slate-200">
                <span className="text-indigo-400">{cat.label}</span>
                <span className="text-sm font-normal text-slate-500">({items.length} dosya)</span>
              </h2>
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
                {items.map((file) => (
                  <FileCard
                    key={file.Key}
                    file={file}
                    onView={(key) => handleFileAction(key, "view")}
                    onDownload={(key) => handleFileAction(key, "download")}
                    onDelete={deleteFile}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

export default MyFiles;
