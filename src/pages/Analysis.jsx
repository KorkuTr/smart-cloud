import { useCallback, useEffect, useMemo, useState } from "react";
import { ListObjectsV2Command, GetObjectCommand } from "@aws-sdk/client-s3";
import { DetectLabelsCommand, StartLabelDetectionCommand, GetLabelDetectionCommand } from "@aws-sdk/client-rekognition";
import { DetectEntitiesCommand, DetectKeyPhrasesCommand } from "@aws-sdk/client-comprehend";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { toast } from "react-toastify";
import { FiCpu, FiEye, FiImage, FiRefreshCw, FiZap, FiFileText, FiVideo } from "react-icons/fi";
import { s3Client, rekognitionClient, comprehendClient } from "../services/awsClients";
import { getBucketName, isAwsConfigured } from "../config/env";
import { formatBytes } from "../utils/format";
import AwsConfigBanner from "../components/AwsConfigBanner";
import { auth } from "../firebase/firebase";
import { onAuthStateChanged } from "firebase/auth";
import { extractTextFromFile } from "../utils/documentParser";

const REKOGNITION_REQUEST_MS = 60_000;
const DEBUG_RUN_ID = `run-${Date.now()}`;

const IMAGE_EXT = /\.(jpg|jpeg|png|webp|gif)$/i;
const DOC_EXT = /\.(pdf|doc|docx|xls|xlsx|csv)$/i;
const VIDEO_EXT = /\.(mp4|mov|avi|webm)$/i;
const SUPPORTED_EXT = /\.(jpg|jpeg|png|webp|gif|pdf|doc|docx|xls|xlsx|csv|mp4|mov|avi|webm)$/i;

const labelMap = {
  Computer: "Bilgisayar",
  Electronics: "Elektronik",
  Pc: "Kişisel Bilgisayar",
  Graphics: "Grafik",
  Text: "Metin",
  Person: "İnsan",
  Car: "Araba",
  Nature: "Doğa",
  Building: "Bina",
  Outdoors: "Dış Mekan",
  Indoor: "İç Mekan",
  Sky: "Gökyüzü",
  Tree: "Ağaç",
  Water: "Su",
  Food: "Yemek",
  Clothing: "Kıyafet",
  Animal: "Hayvan",
  Furniture: "Mobilya",
  Table: "Masa",
  Chair: "Sandalye",
  Screen: "Ekran",
  Phone: "Telefon",
  Laptop: "Dizüstü Bilgisayar",
  Face: "Yüz",
  Portrait: "Portre",
  Smile: "Gülümseme",
  Road: "Yol",
  Street: "Sokak",
  Vehicle: "Araç",
  Architecture: "Mimari",
  City: "Şehir",
  Plant: "Bitki",
  Flower: "Çiçek",
  Dog: "Köpek",
  Cat: "Kedi",
  Bird: "Kuş",
  Room: "Oda",
  Interior: "İç Mekan",
  Sea: "Deniz",
  Ocean: "Okyanus",
  Beach: "Plaj",
  Mountain: "Dağ",
  Landscape: "Manzara",
  Boy: "Erkek Çocuk",
  Girl: "Kız Çocuk",
  Man: "Adam",
  Woman: "Kadın",
  Child: "Çocuk",
  Sport: "Spor",
  Action: "Aksiyon",
  Sunrise: "Gündoğumu",
  Sunset: "Günbatımı",
  Light: "Işık",
  Dark: "Karanlık",
  Art: "Sanat",
  Drawing: "Çizim",
  Painting: "Tablo",
  Instrument: "Enstrüman",
  Guitar: "Gitar",
  Machine: "Makine",
  Tools: "Alet",
  Hardware: "Donanım",
  Toy: "Oyuncak",
  Game: "Oyun",
  Drink: "İçecek",
  Coffee: "Kahve",
  Tea: "Çay",
  Restaurant: "Restoran",
  Cup: "Kupa",
  Glass: "Bardak",
  Pattern: "Desen",
  Design: "Tasarım",
  Illustration: "İllüstrasyon",
  Symbol: "Sembol",
  Logo: "Logo",
  Hat: "Şapka",
  Shoes: "Ayakkabı",
  Glasses: "Gözlük",
  Bag: "Çanta",
  Watch: "Saat",
};

function tr(name) {
  return labelMap[name] || name;
}

/**
 * @param {import('@aws-sdk/client-rekognition').Label[]} labels
 */
function mapRekognitionLabels(labels) {
  return (labels ?? [])
    .map((l) => ({
      key: l.Name,
      label: tr(l.Name),
      confidence: Math.round(l.Confidence ?? 0),
      hierarchy: (l.Parents ?? []).map((p) => tr(p.Name)).filter(Boolean),
    }))
    .sort((a, b) => b.confidence - a.confidence);
}

async function translateTags(labels) {
  if (!labels || labels.length === 0) return [];
  try {
    const params = new URLSearchParams();
    params.append('client', 'gtx');
    params.append('sl', 'en');
    params.append('tl', 'tr');
    params.append('dt', 't');
    labels.forEach(l => params.append('q', l.Name));

    const res = await fetch(`https://translate.googleapis.com/translate_a/single?${params.toString()}`);
    if (!res.ok) throw new Error("Çeviri API hatası");
    const data = await res.json();
    
    return labels.map((l, index) => {
      const translatedName = data[0]?.[index]?.[0] || tr(l.Name);
      return {
        key: l.Name,
        label: translatedName.charAt(0).toUpperCase() + translatedName.slice(1).toLowerCase(),
        confidence: Math.round(l.Confidence ?? 0),
        hierarchy: (l.Parents ?? []).map((p) => tr(p.Name)).filter(Boolean),
      };
    }).sort((a, b) => b.confidence - a.confidence);
  } catch (err) {
    console.error("Çeviri hatası:", err);
    return mapRekognitionLabels(labels);
  }
}

/**
 * Resmi tarayıcıda küçülterek (Max 1200px) Rekognition'ın 5MB Payload sınırını aşmamızı engeller.
 */
const compressImage = async (buffer) => {
  return new Promise((resolve, reject) => {
    const blob = new Blob([buffer]);
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const canvas = document.createElement("canvas");
      const MAX_WIDTH = 1200;
      const MAX_HEIGHT = 1200;
      let width = img.width;
      let height = img.height;

      if (width > height) {
        if (width > MAX_WIDTH) {
          height = Math.round((height * MAX_WIDTH) / width);
          width = MAX_WIDTH;
        }
      } else {
        if (height > MAX_HEIGHT) {
          width = Math.round((width * MAX_HEIGHT) / height);
          height = MAX_HEIGHT;
        }
      }
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob((b) => {
        if (!b) return reject(new Error("Sıkıştırma başarısız oldu"));
        b.arrayBuffer().then(resolve).catch(reject);
      }, "image/jpeg", 0.8);
    };
    img.onerror = () => reject(new Error("Görsel okunamadı"));
    img.src = url;
  });
};

function Analysis() {
  const [files, setFiles] = useState([]);
  /** @type {Record<string, ReturnType<typeof mapRekognitionLabels>>} */
  const [analysisResults, setAnalysisResults] = useState({});
  const [fileUrls, setFileUrls] = useState({});
  const [previewUrls, setPreviewUrls] = useState({});
  const [previewLoading, setPreviewLoading] = useState({});
  const [loading, setLoading] = useState(true);
  const [analyzingStates, setAnalyzingStates] = useState({});
  const [batchRunning, setBatchRunning] = useState(false);
  const [batchProgress, setBatchProgress] = useState({ current: 0, total: 0 });
  const [searchTerm, setSearchTerm] = useState("");
  const [listError, setListError] = useState(null);

  const fetchFiles = useCallback(async () => {
    const user = auth.currentUser;
    if (!user) {
      setListError("Lütfen giriş yapın.");
      setFiles([]);
      setLoading(false);
      return;
    }
    if (!isAwsConfigured()) {
      setListError("AWS yapılandırması eksik.");
      setFiles([]);
      setLoading(false);
      return;
    }
    setListError(null);
    try {
      const command = new ListObjectsV2Command({
        Bucket: getBucketName(),
        Prefix: `${user.uid}/`,
      });
      const response = await s3Client.send(command);
      const fetchedFiles = response.Contents || [];
      setFiles(fetchedFiles.filter((f) => SUPPORTED_EXT.test(f.Key)));
    } catch (err) {
      console.error(err);
      setListError(err.message || "Dosyalar alınamadı.");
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
        setListError("Lütfen giriş yapın.");
      }
    });
    return () => unsubscribe();
  }, [fetchFiles]);

  const ensureImageUrl = async (key) => {
    const bucket = getBucketName();
    const previewCommand = new GetObjectCommand({ Bucket: bucket, Key: key });
    const signedUrl = await getSignedUrl(s3Client, previewCommand, { expiresIn: 600 });
    setFileUrls((prev) => ({ ...prev, [key]: signedUrl }));
  };

  const loadPreviewOnly = async (key) => {
    if (previewUrls[key] || fileUrls[key]) return;
    setPreviewLoading((s) => ({ ...s, [key]: true }));
    try {
      const bucket = getBucketName();
      const cmd = new GetObjectCommand({ Bucket: bucket, Key: key });
      const url = await getSignedUrl(s3Client, cmd, { expiresIn: 900 });
      setPreviewUrls((prev) => ({ ...prev, [key]: url }));
    } catch (err) {
      console.error(err);
      toast.error("Önizleme oluşturulamadı.");
    } finally {
      setPreviewLoading((s) => ({ ...s, [key]: false }));
    }
  };

  /**
   * @param {string} key
   * @param {{ quietToast?: boolean; skipPreview?: boolean; silent?: boolean }} opts
   * silent: toplu analizde toast göstermez; yalnızca true/false döner.
   * @returns {Promise<boolean>}
   */
  const analyzeImage = async (key, opts = {}) => {
    const { quietToast = false, skipPreview = false, silent = false } = opts;
    const say = (fn) => {
      if (!silent) fn();
    };
    // #region agent log
    fetch("http://127.0.0.1:7276/ingest/4c0408f0-ba3f-4e1c-b4a8-f05b1eca1106", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Debug-Session-Id": "c41706" },
      body: JSON.stringify({
        sessionId: "c41706",
        runId: DEBUG_RUN_ID,
        hypothesisId: "H7",
        location: "Analysis.jsx:analyzeImage:start",
        message: "analyzeImage called",
        data: { hasKey: !!key, keyLen: key?.length ?? 0, awsConfigured: isAwsConfigured() },
        timestamp: Date.now(),
      }),
    }).catch(() => {});
    // #endregion
    setAnalyzingStates((prev) => ({ ...prev, [key]: true }));
    try {
      const bucket = getBucketName();

      const isImage = IMAGE_EXT.test(key);
      const isDoc = DOC_EXT.test(key);
      const isVideo = VIDEO_EXT.test(key);

      let tags = [];
      let response = null;

      if (isVideo) {
        // --- VİDEO ANALİZİ (REKOGNITION VIDEO ASENKRON) ---
        // Videolar çok büyük olduğu için tarayıcıya indirilmez, doğrudan S3 referansı ile gönderilir.
        // DİKKAT: Bu işlemin çalışması için S3 deponuz ile Rekognition servisinizin AYN BÖLGEDE (eu-central-1) olması zorunludur.
        
        const startCmd = new StartLabelDetectionCommand({
          Video: {
            S3Object: {
              Bucket: bucket,
              Name: key,
            }
          },
          MinConfidence: 60,
        });
        
        const startRes = await rekognitionClient.send(startCmd);
        const jobId = startRes.JobId;
        
        // Video analizi uzun sürebilir, tamamlanana kadar (SUCCEEDED) 3 saniyede bir soracağız (Polling)
        let jobStatus = "IN_PROGRESS";
        let getRes;
        
        // Timeout önlemi: Max 60 saniye bekleyelim
        const startTime = Date.now();
        while (jobStatus === "IN_PROGRESS" && (Date.now() - startTime < 60000)) {
          await new Promise(resolve => setTimeout(resolve, 3000)); // 3 saniye bekle
          
          const getCmd = new GetLabelDetectionCommand({ JobId: jobId });
          getRes = await rekognitionClient.send(getCmd);
          jobStatus = getRes.JobStatus;
          
          if (jobStatus === "FAILED") {
            throw new Error(`Video analizi başarısız oldu: ${getRes.StatusMessage}`);
          }
        }
        
        if (jobStatus !== "SUCCEEDED") {
          throw new Error("Video analizi zaman aşımına uğradı (60sn).");
        }
        
        // Video etiketleri zaman damgalarıyla (Timestamp) gelir. Aynı etiketi defalarca almamak için birleştirelim.
        const uniqueLabelsMap = new Map();
        (getRes.Labels || []).forEach(item => {
          const l = item.Label;
          const name = l.Name;
          if (!uniqueLabelsMap.has(name) || uniqueLabelsMap.get(name).Confidence < l.Confidence) {
            uniqueLabelsMap.set(name, l);
          }
        });
        
        // Rekognition resim etiketlerine dönüştürelim ve Türkçeye çevirelim
        const flattenedLabels = Array.from(uniqueLabelsMap.values());
        tags = await translateTags(flattenedLabels);

      } else {
        // --- RESİM VEYA BELGE ANALİZİ (TARAYICIYA İNDİREREK) ---
        // 1. S3'ten dosyayı indirmek için geçici URL al
        const getCmd = new GetObjectCommand({ Bucket: bucket, Key: key });
        const signedUrl = await getSignedUrl(s3Client, getCmd, { expiresIn: 60 });
        
        // 2. Dosyayı ArrayBuffer olarak tarayıcıya çek
        const fileResponse = await fetch(signedUrl);
        if (!fileResponse.ok) {
          throw new Error("Dosya AWS S3'ten indirilirken hata oluştu.");
        }
        let arrayBuffer = await fileResponse.arrayBuffer();
        
        if (isImage) {
        // --- GÖRSEL ANALİZİ (REKOGNITION) ---
        if (arrayBuffer.byteLength > 4 * 1024 * 1024) {
          arrayBuffer = await compressImage(arrayBuffer);
        }
        const bytes = new Uint8Array(arrayBuffer);
  
        const detectCommand = new DetectLabelsCommand({
          Image: { Bytes: bytes },
          MaxLabels: 20,
          MinConfidence: 55,
        });
  
        const abort = new AbortController();
        const abortTimer = setTimeout(() => abort.abort(), REKOGNITION_REQUEST_MS);
        try {
          response = await rekognitionClient.send(detectCommand, { abortSignal: abort.signal });
        } finally {
          clearTimeout(abortTimer);
        }
        tags = await translateTags(response.Labels);

      } else if (isDoc) {
        // --- METİN ANALİZİ (COMPREHEND) ---
        const ext = key.match(/\.[^.]+$/)?.[0] || "";
        const rawText = await extractTextFromFile(arrayBuffer, ext);
        
        if (!rawText || rawText.trim() === "") {
          throw new Error("Belge boş veya okunabilir metin bulunamadı.");
        }

        // Comprehend maksimum 5000 byte alır
        // Güvenli olması için TextEncoder ile 4500 byte'a kadar kesiyoruz (Türkçe karakterler 2 byte kaplar)
        const encoder = new TextEncoder();
        let encodedText = encoder.encode(rawText);
        if (encodedText.length > 4800) {
          encodedText = encodedText.slice(0, 4800);
        }
        const decoder = new TextDecoder('utf-8');
        let textToAnalyze = decoder.decode(encodedText).replace(/\uFFFD/g, ''); // Yarım kalan Unicode karakteri temizle
        
        if (!textToAnalyze.trim()) {
          throw new Error("Belgeden okunabilir metin çıkarılamadı.");
        }

        // Türkçe dilini otomatik algılaması için "tr" kodu gönderelim (Comprehend bazı özellikleri tr destekler)
        // Eğer tr'de hata alırsak Comprehend her zaman en iyi "en" ile çalışır ama biz "tr" deneyelim.
        // Aslında DetectEntities tr desteklemiyor olabilir. En iyisi dili "en" veya "tr" yapmak yerine try-catch ile bakalım.
        
        const entitiesCmd = new DetectEntitiesCommand({
          Text: textToAnalyze,
          LanguageCode: "en" // Comprehend tr'de tam destek sunmayabilir, "en" veya "de" gibi ana dilleri kullanırız. AWS genellikle metni otomatik işleyebiliyor ama LanguageCode zorunludur. Biz "en" olarak yollayıp bulmasını sağlayalım.
        });
        
        const keyPhrasesCmd = new DetectKeyPhrasesCommand({
          Text: textToAnalyze,
          LanguageCode: "en"
        });

        const [entitiesRes, phrasesRes] = await Promise.all([
          comprehendClient.send(entitiesCmd).catch((err) => { 
            console.error("COMPREHEND ENTITIES ERROR:", err.name, err.message, err); 
            return { Entities: [] }; 
          }),
          comprehendClient.send(keyPhrasesCmd).catch((err) => { 
            console.error("COMPREHEND PHRASES ERROR:", err.name, err.message, err); 
            return { KeyPhrases: [] }; 
          })
        ]);

        const entityTypeMap = {
          PERSON: "Kişi",
          LOCATION: "Lokasyon",
          ORGANIZATION: "Kurum / Şirket",
          COMMERCIAL_ITEM: "Ticari Ürün",
          EVENT: "Etkinlik",
          DATE: "Tarih",
          QUANTITY: "Miktar",
          TITLE: "Unvan",
          OTHER: "Diğer"
        };

        const cleanTagText = (text) => {
          try { text = decodeURIComponent(text); } catch(e) {} // URL kodlamalarını düzelt (%C3 vs)
          if (/https?:\/\/|www\./i.test(text)) return null; // Web linklerini etiket yapma
          text = text.replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim(); // Tire ve boşlukları temizle
          if (text.length > 35 || text.length < 3) return null; // Çok uzun/kısa saçma metinleri atla
          if (/^\d+$/.test(text)) return null; // Sadece sayılardan oluşanları atla
          return text.charAt(0).toUpperCase() + text.slice(1).toLowerCase();
        };

        const extractedTags = [];
        
        (entitiesRes.Entities || []).forEach(e => {
          if (e.Score > 0.6) { // Güven skoru %60 üstü
            const cleanText = cleanTagText(e.Text);
            if (!cleanText) return;
            const trType = entityTypeMap[e.Type] || e.Type;
            extractedTags.push({
              key: e.Text,
              label: cleanText,
              confidence: Math.round(e.Score * 100),
              hierarchy: [trType] // PERSON -> Kişi
            });
          }
        });

        (phrasesRes.KeyPhrases || []).forEach(p => {
          if (p.Score > 0.7) { // Anahtar kelimelerde güven skoru %70 üstü
            const cleanText = cleanTagText(p.Text);
            if (!cleanText) return;
            extractedTags.push({
              key: p.Text,
              label: cleanText,
              confidence: Math.round(p.Score * 100),
              hierarchy: ["Anahtar Kelime"]
            });
          }
        });

        // Çift eden etiketleri temizleyip skora göre sıralayalım
        const uniqueTagsMap = new Map();
        extractedTags.forEach(t => {
          const l = t.label.toLowerCase();
          if (!uniqueTagsMap.has(l) || uniqueTagsMap.get(l).confidence < t.confidence) {
            uniqueTagsMap.set(l, t);
          }
        });
        
        tags = Array.from(uniqueTagsMap.values()).sort((a, b) => b.confidence - a.confidence).slice(0, 20);
      }
      } // isVideo else bloğunun sonu
      // #region agent log
      fetch("http://127.0.0.1:7276/ingest/4c0408f0-ba3f-4e1c-b4a8-f05b1eca1106", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Debug-Session-Id": "c41706" },
        body: JSON.stringify({
          sessionId: "c41706",
          runId: DEBUG_RUN_ID,
          hypothesisId: "H10",
          location: "Analysis.jsx:analyzeImage:success",
          message: "rekognition response received",
          data: { labelsLen: Array.isArray(response?.Labels) ? response.Labels.length : -1, tagsLen: tags.length },
          timestamp: Date.now(),
        }),
      }).catch(() => {});
      // #endregion

      setAnalysisResults((prev) => ({
        ...prev,
        [key]: tags,
      }));

      if (!quietToast && !silent) {
        if (tags.length) {
          toast.success(`${tags.length} etiket bulundu: ${tags[0].label}`);
        } else {
          toast.info("Etiket bulunamadı; görsel net veya konuya uygun olmayabilir.");
        }
      }

      if (!skipPreview) {
        await ensureImageUrl(key);
      }
      return true;
    } catch (err) {
      console.error("Analiz hatası:", err);
      // #region agent log
      fetch("http://127.0.0.1:7276/ingest/4c0408f0-ba3f-4e1c-b4a8-f05b1eca1106", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Debug-Session-Id": "c41706" },
        body: JSON.stringify({
          sessionId: "c41706",
          runId: DEBUG_RUN_ID,
          hypothesisId: "H9",
          location: "Analysis.jsx:analyzeImage:catch",
          message: "rekognition failed",
          data: {
            errName: err?.name || "",
            httpStatus: err?.$metadata?.httpStatusCode ?? null,
            msg: String(err?.message || "").slice(0, 180),
          },
          timestamp: Date.now(),
        }),
      }).catch(() => {});
      // #endregion
      const name = err?.name || "";
      const code = err?.$metadata?.httpStatusCode;
      let msg = err.message || "Bilinmeyen hata";
      if (name === "AbortError") {
        msg = `Rekognition yanıt vermedi (${REKOGNITION_REQUEST_MS / 1000} sn). Ağ bağlantısı veya AWS bölgesini kontrol edin.`;
      } else if (
        name === "TypeError" ||
        /failed to fetch|networkerror|load failed|network request failed/i.test(msg)
      ) {
        msg =
          "Ağ isteği başarısız (tarayıcı güvenlik duvarı veya CORS). Rekognition HTTPS çağrısı engellenmiş olabilir; IAM ve bölgeyi doğrulayın veya analizi bir sunucu üzerinden yapın.";
      } else if (name === "AccessDeniedException" || msg.includes("Access Denied")) {
        msg =
          "Rekognition veya S3 erişimi reddedildi. IAM’de rekognition:DetectLabels ile bucket’ta s3:GetObject izinlerinin olduğundan emin olun (S3Object ile okuma).";
      } else if (msg.includes("InvalidImageFormatException") || msg.includes("image")) {
        msg = "Bu görsel formatı analiz için uygun değil. JPEG veya PNG deneyin.";
      } else if (msg.includes("InvalidS3ObjectException") || msg.includes("S3")) {
        msg = "Rekognition bu S3 nesnesine erişemedi. Bucket adı, nesne anahtarı ve IAM izinlerini kontrol edin.";
      }
      say(() => toast.error(`Analiz başarısız${code ? ` (${code})` : ""}: ${msg}`));
      return false;
    } finally {
      setAnalyzingStates((prev) => ({ ...prev, [key]: false }));
    }
  };

  const reanalyze = (key) => {
    void analyzeImage(key);
  };

  const runBatchAnalyze = async () => {
    const pending = files.filter((f) => analysisResults[f.Key] === undefined);
    if (!pending.length) {
      toast.info("Analiz bekleyen görsel yok.");
      return;
    }
    setBatchRunning(true);
    setBatchProgress({ current: 0, total: pending.length });
    let ok = 0;
    for (let i = 0; i < pending.length; i++) {
      const f = pending[i];
      setBatchProgress({ current: i + 1, total: pending.length });
      const success = await analyzeImage(f.Key, { quietToast: true, skipPreview: true, silent: true });
      if (success) {
        ok += 1;
        await ensureImageUrl(f.Key);
      }
      await new Promise((r) => setTimeout(r, 120));
    }
    setBatchRunning(false);
    setBatchProgress({ current: 0, total: 0 });
    const fail = pending.length - ok;
    if (fail === 0) {
      toast.success(`Toplu analiz tamamlandı (${ok} görsel).`);
    } else {
      toast.warning(`Tamamlandı: ${ok} başarılı, ${fail} başarısız (detay için tek tek çalıştırın).`);
    }
  };

  const stats = useMemo(() => {
    const total = files.length;
    const done = files.filter((f) => analysisResults[f.Key] !== undefined).length;
    const hasTags = files.filter((f) => (analysisResults[f.Key]?.length ?? 0) > 0).length;
    return { total, done, hasTags };
  }, [files, analysisResults]);

  const filteredFiles = useMemo(() => {
    const result = files.filter((file) => {
      if (!searchTerm.trim()) return true;
      const q = searchTerm.toLowerCase();
      const fileName = (file.Key.split("/").pop() || "").toLowerCase();
      if (fileName.includes(q)) return true;
      const tags = analysisResults[file.Key];
      if (!tags?.length) return false;
      return tags.some(
        (t) =>
          t.label.toLowerCase().includes(q) ||
          (t.hierarchy && t.hierarchy.some((h) => h.toLowerCase().includes(q))) ||
          (t.key && t.key.toLowerCase().includes(q))
      );
    });
    return result;
  }, [files, searchTerm, analysisResults]);

  const displayUrlFor = (key) => fileUrls[key] || previewUrls[key];

  return (
    <div className="min-h-screen bg-slate-950 p-6 text-white md:p-8">
      {/* Üst: görsel analiz hero */}
      <section className="relative mb-10 overflow-hidden rounded-3xl border border-indigo-500/25 bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950/80 p-8 shadow-xl shadow-indigo-900/20">
        <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-indigo-500/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-20 left-1/4 h-40 w-40 rounded-full bg-indigo-500/10 blur-3xl" />

        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-indigo-500/20 ring-1 ring-indigo-400/40">
              <FiCpu className="h-7 w-7 text-indigo-300" aria-hidden />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-indigo-300/90">Görsel analiz</p>
              <h1 className="mt-1 text-3xl font-bold tracking-tight md:text-4xl">Yapay zeka ile analiz</h1>
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-400">
                Amazon Rekognition görselin içeriğini tarar; nesneler, sahne ve üst kategoriler güven yüzdeleriyle listelenir.
                Önce önizleme alabilir, ardından tek tıkla etiket çıkarabilirsiniz.
              </p>
              <p className="mt-2 text-xs font-medium text-amber-400">
                ⚠️ Not: Tarayıcı performansı için analizi yapılacak dosyaların 50 MB'ın altında olması önerilir. Daha büyük dosyalar tarayıcınızı kitleyebilir.
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="flex gap-3 rounded-2xl border border-slate-700/80 bg-slate-950/50 px-4 py-3 text-sm">
              <div className="text-center">
                <div className="text-2xl font-bold text-white">{stats.total}</div>
                <div className="text-xs text-slate-500">görsel</div>
              </div>
              <div className="w-px bg-slate-700" />
              <div className="text-center">
                <div className="text-2xl font-bold text-emerald-400">{stats.done}</div>
                <div className="text-xs text-slate-500">işlendi</div>
              </div>
              <div className="w-px bg-slate-700" />
              <div className="text-center">
                <div className="text-2xl font-bold text-indigo-400">{stats.hasTags}</div>
                <div className="text-xs text-slate-500">etiketli</div>
              </div>
            </div>
            <button
              type="button"
              disabled={batchRunning || loading || !files.length || !isAwsConfigured()}
              onClick={() => void runBatchAnalyze()}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-3 text-sm font-semibold shadow-lg shadow-indigo-900/40 transition hover:from-indigo-500 hover:to-violet-500 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <FiZap className="h-4 w-4" />
              Bekleyen tümünü analiz et
            </button>
          </div>
        </div>

        {batchRunning && batchProgress.total > 0 && (
          <div className="relative mt-6 h-2 overflow-hidden rounded-full bg-slate-800">
            <div
              className="absolute inset-y-0 left-0 rounded-full bg-indigo-500 transition-all duration-300"
              style={{ width: `${(batchProgress.current / batchProgress.total) * 100}%` }}
            />
          </div>
        )}
        {batchRunning && (
          <p className="mt-2 text-center text-xs text-slate-500">
            {batchProgress.current} / {batchProgress.total} görsel sırayla işleniyor…
          </p>
        )}
      </section>

      <AwsConfigBanner />

      {listError && (
        <p className="mb-6 rounded-lg border border-red-500/30 bg-red-950/30 px-4 py-3 text-red-200">{listError}</p>
      )}

      <div className="mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="flex-1">
          <label htmlFor="analysis-search" className="mb-2 block text-xs font-medium uppercase tracking-wide text-slate-500">
            Etiketlerde ara
          </label>
          <input
            id="analysis-search"
            type="search"
            placeholder="Örn: araba, iç mekan, insan…"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
        <p className="max-w-md text-xs text-slate-500">
          IAM: <code className="rounded bg-slate-800 px-1">rekognition:DetectLabels</code>,{" "}
          <code className="rounded bg-slate-800 px-1">s3:GetObject</code>. Görsel max ~15 MB; önerilen JPEG/PNG.
        </p>
      </div>

      {loading ? (
        <div className="flex items-center gap-3 text-slate-400">
          <span className="inline-block h-5 w-5 animate-spin rounded-full border-2 border-slate-600 border-t-indigo-500" />
          Görseller listeleniyor…
        </div>
      ) : filteredFiles.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-700 bg-slate-900/40 px-8 py-16 text-center text-slate-400">
          {files.length === 0
            ? "Analiz edilecek dosya yok. Resim, Video, PDF, Word veya Excel yükleyin."
            : "Aramanızla eşleşen etiket yok veya henüz analiz yapılmadı."}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-8 xl:grid-cols-2">
          {filteredFiles.map((file) => {
            const key = file.Key;
            const tags = analysisResults[key];
            const analyzed = tags !== undefined;
            const primary = tags?.[0];
            const imgUrl = displayUrlFor(key);
            const isBusy = analyzingStates[key];

            return (
              <article
                key={key}
                className={`relative overflow-hidden rounded-2xl border bg-slate-900/90 shadow-xl transition ${
                  analyzed && tags.length
                    ? "border-emerald-500/30 ring-1 ring-emerald-500/10"
                    : "border-slate-700 hover:border-indigo-500/40"
                }`}
              >
                <div className="flex flex-col lg:flex-row">
                  {/* Görsel */}
                  <div className="relative mx-auto aspect-[5/4] w-full max-h-36 shrink-0 bg-slate-800 sm:max-h-40 lg:mx-0 lg:aspect-auto lg:h-[112px] lg:w-[140px] lg:max-h-none lg:min-h-0">
                    {imgUrl ? (
                      <img src={imgUrl} alt="" className="h-full w-full object-cover" loading="lazy" />
                    ) : (
                      <div className="flex h-full min-h-[120px] flex-col items-center justify-center gap-2 p-4 text-center text-slate-500 lg:min-h-[112px]">
                        {DOC_EXT.test(key) ? (
                          <FiFileText className="h-10 w-10 opacity-40" />
                        ) : VIDEO_EXT.test(key) ? (
                          <FiVideo className="h-10 w-10 opacity-40" />
                        ) : (
                          <FiImage className="h-10 w-10 opacity-40" />
                        )}
                        <span className="text-xs">Önizleme yok</span>
                      </div>
                    )}
                    {isBusy && (
                      <div className="absolute inset-0 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm">
                        <div className="flex flex-col items-center gap-2">
                          <span className="h-10 w-10 animate-spin rounded-full border-2 border-indigo-400 border-t-transparent" />
                          <span className="text-xs font-medium text-white">Yapay Zeka Çalışıyor…</span>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex min-w-0 flex-1 flex-col p-6">
                    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h2 className="truncate text-lg font-semibold text-indigo-400">{key.split("/").pop()}</h2>
                        <p className="mt-1 text-sm text-slate-500">{formatBytes(file.Size)}</p>
                        {primary && (
                          <div className="mt-2 flex flex-col gap-1.5">
                            <p className="text-sm text-slate-300">
                              Öne çıkan: <span className="font-semibold text-white">{primary.label}</span>
                              <span className="text-slate-500"> · %{primary.confidence}</span>
                            </p>
                          </div>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={previewLoading[key] || !!imgUrl}
                          onClick={() => void loadPreviewOnly(key)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-600 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <FiEye className="h-3.5 w-3.5" />
                          {previewLoading[key] ? "Yükleniyor…" : imgUrl ? "Önizleme hazır" : "Önizleme"}
                        </button>
                        {!analyzed ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              // #region agent log
                              fetch("http://127.0.0.1:7276/ingest/4c0408f0-ba3f-4e1c-b4a8-f05b1eca1106", {
                                method: "POST",
                                headers: { "Content-Type": "application/json", "X-Debug-Session-Id": "c41706" },
                                body: JSON.stringify({
                                  sessionId: "c41706",
                                  runId: DEBUG_RUN_ID,
                                  hypothesisId: "H6",
                                  location: "Analysis.jsx:analyze-button",
                                  message: "analyze button clicked",
                                  data: { hasKey: !!key, keyLen: key?.length ?? 0 },
                                  timestamp: Date.now(),
                                }),
                              }).catch(() => {});
                              // #endregion
                              void analyzeImage(key);
                            }}
                            className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2 text-sm font-bold text-white shadow-md transition hover:from-indigo-500 hover:to-violet-500 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            <FiCpu className="h-4 w-4 shrink-0" />
                            {isBusy ? "Analiz…" : "Yapay zeka ile analiz et"}
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => reanalyze(key)}
                            className="inline-flex items-center gap-2 rounded-lg border border-indigo-500/50 bg-indigo-950/40 px-4 py-2 text-sm font-semibold text-indigo-200 transition hover:bg-indigo-900/50 disabled:opacity-50"
                          >
                            <FiRefreshCw className={`h-4 w-4 ${isBusy ? "animate-spin" : ""}`} />
                            Yeniden analiz
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Etiket sonuçları */}
                    {analyzed && (
                      <div className="rounded-xl border border-slate-700/80 bg-slate-950/50 p-4">
                        {tags.length === 0 ? (
                          <p className="text-sm text-slate-500">
                            Güvenilir etiket bulunamadı. Görseli daha net veya daha küçük boyutta deneyin.
                          </p>
                        ) : (
                          <>
                            <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
                              Tespit edilenler ({tags.length})
                            </p>
                            <ul className="space-y-2">
                              {tags.map((t, idx) => (
                                <li
                                  key={`${t.key}-${idx}`}
                                  className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-800/80 bg-slate-900/80 px-3 py-2"
                                >
                                  <span className="min-w-0 flex-1 font-medium text-slate-100">{t.label}</span>
                                  <div className="flex items-center gap-2">
                                    <div className="h-2 w-24 overflow-hidden rounded-full bg-slate-800">
                                      <div
                                        className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-400"
                                        style={{ width: `${Math.min(100, t.confidence)}%` }}
                                      />
                                    </div>
                                    <span className="w-10 text-right text-xs tabular-nums text-slate-400">{t.confidence}%</span>
                                  </div>
                                  {t.hierarchy?.length > 0 && (
                                    <span className="w-full text-[11px] text-slate-500 sm:w-auto sm:text-right">
                                      {t.hierarchy.join(" › ")}
                                    </span>
                                  )}
                                </li>
                              ))}
                            </ul>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default Analysis;
