/**
 * Vite ortam değişkenleri — AWS için tüm gerekli anahtarların varlığını kontrol eder.
 */
export function isAwsConfigured() {
  return Boolean(
    import.meta.env.VITE_AWS_ACCESS_KEY &&
      import.meta.env.VITE_AWS_SECRET_KEY &&
      import.meta.env.VITE_AWS_REGION &&
      import.meta.env.VITE_AWS_BUCKET_NAME
  );
}

export function getBucketName() {
  return import.meta.env.VITE_AWS_BUCKET_NAME;
}
