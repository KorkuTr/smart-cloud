import { S3Client } from "@aws-sdk/client-s3";
import { RekognitionClient } from "@aws-sdk/client-rekognition";
import { ComprehendClient } from "@aws-sdk/client-comprehend";
function credentials() {
  return {
    accessKeyId: import.meta.env.VITE_AWS_ACCESS_KEY,
    secretAccessKey: import.meta.env.VITE_AWS_SECRET_KEY,
  };
}

const region = import.meta.env.VITE_AWS_REGION;

/** Tek S3 istemcisi — bucket ile aynı bölge kullanılmalıdır. */
export const s3Client = new S3Client({
  region,
  credentials: credentials(),
});

/** Rekognition, eu-central-1 bölgesine sabitlendi (Stockholm'de bulunmadığı için). */
export const rekognitionClient = new RekognitionClient({
  region: 'eu-central-1',
  credentials: credentials(),
});

export const comprehendClient = new ComprehendClient({
  region: 'eu-central-1', // Comprehend is also not available in all regions, safe to use eu-central-1
  credentials: credentials(),
});
