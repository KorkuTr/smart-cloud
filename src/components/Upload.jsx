import { useState } from "react";
import { classifyFile } from "../utils/classify";
import { toast } from "react-toastify";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { s3Client } from "../services/awsClients";
import { getBucketName, isAwsConfigured } from "../config/env";
import AwsConfigBanner from "./AwsConfigBanner";
import { auth } from "../firebase/firebase";

const MAX_FILE_BYTES = 500 * 1024 * 1024;

function Upload() {
  const [file, setFile] = useState(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const pickFile = (f) => {
    if (!f) return;
    if (f.size > MAX_FILE_BYTES) {
      toast.error("Dosya çok büyük (en fazla 500 MB).");
      return;
    }
    setFile(f);
  };

  const handleUpload = async () => {
    if (!isAwsConfigured()) {
      toast.error("Önce .env içinde AWS değişkenlerini tanımlayın.");
      return;
    }
    if (!file) return toast.error("Lütfen önce bir dosya seçin!");

    const user = auth.currentUser;
    if (!user) {
      toast.error("Lütfen önce giriş yapın.");
      return;
    }

    setIsUploading(true);
    
    const folder = classifyFile(file); 
    const fileName = `${user.uid}/${folder}${file.name}`;

    // 2. AWS'ye göndereceğimiz paketi hazırlıyoruz
    const command = new PutObjectCommand({
      Bucket: getBucketName(),
      Key: fileName,
      Body: file, // Videolar büyük olabileceği için RAM'i şişirmeden doğrudan dosyayı veriyoruz
      ContentType: file.type || "application/octet-stream",
    });

    try {
      await s3Client.send(command);
      
      toast.success("Dosya başarıyla yüklendi 🚀");
      setFile(null); 
    } catch (err) {
      console.error(err);
      toast.error("Yükleme hatası: " + err.message);
    } finally {
      setIsUploading(false);
    }
  };
  const onDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const onDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const onDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const f = e.dataTransfer?.files?.[0];
    pickFile(f);
  };

  return (
    <div className="w-full p-6 bg-slate-800/40 border border-slate-700 rounded-2xl shadow-xl">
      <AwsConfigBanner />
      <h2 className="text-xl font-semibold text-slate-200 mb-4">AWS S3 Dosya Yükle</h2>

      <div className="flex flex-col items-center justify-center w-full">
        <label
          onDragOver={onDragOver}
          onDragLeave={onDragLeave}
          onDrop={onDrop}
          className={`flex flex-col items-center justify-center w-full h-48 border-2 border-dashed rounded-xl cursor-pointer bg-slate-900/50 hover:bg-slate-800/80 transition-all duration-300 ${
            isDragging
              ? "border-indigo-400 bg-indigo-500/10 scale-[1.01]"
              : "border-slate-600 hover:border-indigo-500"
          }`}
        >
          <div className="flex flex-col items-center justify-center pt-5 pb-6">
            <svg className="w-10 h-10 mb-3 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"></path>
            </svg>
            <p className="mb-2 text-sm text-slate-400">
              <span className="font-semibold text-indigo-400">Yüklemek için tıklayın</span> veya sürükleyin
            </p>
            <p className="text-xs text-slate-500">
              {file ? (
                <span className="text-emerald-400 font-medium">Seçilen: {file.name}</span>
              ) : (
                "Desteklenen formatlar: Resim, PDF, Video, JSON"
              )}
            </p>
          </div>
          <input
            type="file"
            className="hidden"
            onChange={(e) => pickFile(e.target.files?.[0])}
          />
        </label>
      </div>

      <div className="mt-6 flex justify-end">
        <button
          type="button"
          onClick={handleUpload}
          disabled={isUploading || !isAwsConfigured()}
          className={`btn ${
            isUploading || !isAwsConfigured()
              ? "cursor-not-allowed bg-slate-600"
              : "btn-primary"
          }`}
        >
          {isUploading ? "AWS'ye yükleniyor..." : "Buluta gönder"}
        </button>
      </div>
    </div>
  );
}

export default Upload;