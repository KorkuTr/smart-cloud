import * as pdfjsLib from 'pdfjs-dist';
import * as mammoth from 'mammoth';
import * as XLSX from 'xlsx';

// PDF.js worker setup using unpkg instead of cdnjs
pdfjsLib.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjsLib.version}/build/pdf.worker.mjs`;

/**
 * Extracts raw text from an ArrayBuffer based on the file extension.
 * @param {ArrayBuffer} buffer
 * @param {string} ext - The file extension (e.g. '.pdf', '.docx', '.xlsx')
 * @returns {Promise<string>}
 */
export async function extractTextFromFile(buffer, ext) {
  const extension = ext.toLowerCase();

  try {
    if (extension === '.pdf') {
      return await extractPdfText(buffer);
    } else if (extension === '.docx' || extension === '.doc') {
      return await extractWordText(buffer);
    } else if (extension === '.xlsx' || extension === '.xls' || extension === '.csv') {
      return extractExcelText(buffer);
    }
    
    throw new Error(`Desteklenmeyen dosya formatı: ${extension}`);
  } catch (err) {
    console.error("Text extraction error:", err);
    throw new Error(`Metin okunamadı (${extension}). Dosya bozuk veya şifreli olabilir.`);
  }
}

async function extractPdfText(buffer) {
  const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;
  let fullText = '';
  
  // Sadece ilk 10 sayfayı okuyalım ki tarayıcı kilitlenmesin
  const maxPages = Math.min(pdf.numPages, 10);
  
  for (let i = 1; i <= maxPages; i++) {
    const page = await pdf.getPage(i);
    const textContent = await page.getTextContent();
    const pageText = textContent.items.map(item => item.str).join(' ');
    fullText += pageText + '\n';
  }
  
  return fullText.trim();
}

async function extractWordText(buffer) {
  const result = await mammoth.extractRawText({ arrayBuffer: buffer });
  return result.value.trim();
}

function extractExcelText(buffer) {
  const workbook = XLSX.read(buffer, { type: 'array' });
  let fullText = '';
  
  // Sadece ilk 3 sayfayı (sheet) okuyalım
  const maxSheets = Math.min(workbook.SheetNames.length, 3);
  
  for (let i = 0; i < maxSheets; i++) {
    const sheetName = workbook.SheetNames[i];
    const worksheet = workbook.Sheets[sheetName];
    // Tabloyu düz metne (CSV benzeri virgülle ayrılmış) çevir
    const csv = XLSX.utils.sheet_to_csv(worksheet);
    fullText += csv + '\n';
  }
  
  return fullText.trim();
}
