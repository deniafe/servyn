import "server-only";
import { createHash, createHmac } from "crypto";

/**
 * Lightweight AWS Signature Version 4 presigned URL generator for Cloudflare R2.
 * R2 is S3-compatible and accepts AWS SigV4 signed URLs.
 *
 * U16: needed for evidence upload and admin evidence viewing.
 */

export interface R2Config {
  accountId?: string;
  endpoint?: string;
  region?: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
}

interface PresignedUrlOptions {
  method: "GET" | "PUT";
  objectKey: string;
  expiresIn: number; // seconds
  contentType?: string; // required for PUT
}

function sha256(data: string): string {
  return createHash("sha256").update(data, "utf8").digest("hex");
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return createHmac("sha256", key).update(data, "utf8").digest();
}

function getSignatureKey(
  secretKey: string,
  dateStamp: string,
  regionName: string,
  serviceName: string,
): Buffer {
  const kDate = hmacSha256(`AWS4${secretKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, regionName);
  const kService = hmacSha256(kRegion, serviceName);
  const kSigning = hmacSha256(kService, "aws4_request");
  return kSigning;
}

/**
 * Generate an AWS Signature V4 presigned URL for R2.
 *
 * @param config - R2 credentials
 * @param options - Request details
 * @returns A signed URL valid for the specified duration
 */
export function generateR2PresignedUrl(
  config: R2Config,
  options: PresignedUrlOptions,
): string {
  const { accessKeyId, secretAccessKey, bucket } = config;
  const { method, objectKey, expiresIn, contentType } = options;

  const region = config.region?.trim() || "auto"; // R2 uses "auto" region; S3/Neon uses AWS_REGION
  const service = "s3";
  const endpoint = config.endpoint
    ? config.endpoint.replace(/\/+$/, "")
    : `https://${config.accountId}.r2.cloudflarestorage.com`;
  const host = new URL(endpoint).host;

  const now = new Date();
  const amzDate = now
    .toISOString()
    .replace(/[:-]|\.\d{3}/g, ""); // YYYYMMDDTHHmmssZ
  const dateStamp = amzDate.slice(0, 8); // YYYYMMDD

  const algorithm = "AWS4-HMAC-SHA256";
  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;

  // Canonical request components
  const encodedKey = objectKey
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
  const canonicalUri = `/${encodeURIComponent(bucket)}/${encodedKey}`;
  const queryParams = new URLSearchParams({
    "X-Amz-Algorithm": algorithm,
    "X-Amz-Credential": `${accessKeyId}/${credentialScope}`,
    "X-Amz-Date": amzDate,
    "X-Amz-Expires": expiresIn.toString(),
    "X-Amz-SignedHeaders": "host",
  });
  queryParams.sort();

  if (contentType && method === "PUT") {
    // For PUT, we include content-type in the signature but NOT in the URL query params.
    // The client must send this header when uploading.
  }

  const canonicalQueryString = queryParams.toString();
  const canonicalHeaders = `host:${host}\n`;
  const signedHeaders = "host";
  const payloadHash = "UNSIGNED-PAYLOAD"; // For presigned URLs, the payload is not hashed

  const canonicalRequest = [
    method,
    canonicalUri,
    canonicalQueryString,
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const canonicalRequestHash = sha256(canonicalRequest);

  const stringToSign = [
    algorithm,
    amzDate,
    credentialScope,
    canonicalRequestHash,
  ].join("\n");

  const signingKey = getSignatureKey(secretAccessKey, dateStamp, region, service);
  const signature = hmacSha256(signingKey, stringToSign).toString("hex");

  const finalUrl = `${endpoint}${canonicalUri}?${canonicalQueryString}&X-Amz-Signature=${signature}`;

  return finalUrl;
}

/**
 * Load private object-storage config from environment variables.
 * Prefers Cloudflare R2 (`CLOUDFLARE_R2_*`), falling back to Neon Object Storage /
 * standard AWS S3 env vars (`AWS_ENDPOINT_URL_S3`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`).
 * Returns null if neither is configured.
 */
export function getR2Config(): R2Config | null {
  const accountId = process.env.CLOUDFLARE_R2_ACCOUNT_ID?.trim();
  const accessKeyId = process.env.CLOUDFLARE_R2_PRIVATE_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.CLOUDFLARE_R2_PRIVATE_SECRET_ACCESS_KEY?.trim();
  const bucket = process.env.CLOUDFLARE_R2_PRIVATE_BUCKET?.trim();

  if (accountId && accessKeyId && secretAccessKey && bucket) {
    return { accountId, accessKeyId, secretAccessKey, bucket };
  }

  const s3Endpoint = process.env.AWS_ENDPOINT_URL_S3?.trim();
  const s3Key = process.env.AWS_ACCESS_KEY_ID?.trim();
  const s3Secret = process.env.AWS_SECRET_ACCESS_KEY?.trim();
  const s3Region = process.env.AWS_REGION?.trim() || "eu-central-1";
  const s3Bucket =
    process.env.NEON_STORAGE_PRIVATE_BUCKET?.trim() ||
    bucket ||
    process.env.R2_PRIVATE_BUCKET?.trim() ||
    "servyn-private";

  if (s3Endpoint && s3Key && s3Secret && s3Bucket) {
    return {
      endpoint: s3Endpoint,
      region: s3Region,
      accessKeyId: s3Key,
      secretAccessKey: s3Secret,
      bucket: s3Bucket,
    };
  }

  return null;
}

/**
 * U24: public-bucket config for product/storefront image uploads.
 * Prefers `R2_*` env vars, falling back to Neon Object Storage (`AWS_*`).
 */
export function getR2PublicConfig(): R2Config | null {
  const accountId = process.env.R2_ACCOUNT_ID?.trim();
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim();
  const bucket = process.env.R2_PUBLIC_BUCKET?.trim();
  if (accountId && accessKeyId && secretAccessKey && bucket) {
    return { accountId, accessKeyId, secretAccessKey, bucket };
  }

  const s3Endpoint = process.env.AWS_ENDPOINT_URL_S3?.trim();
  const s3Key = process.env.AWS_ACCESS_KEY_ID?.trim();
  const s3Secret = process.env.AWS_SECRET_ACCESS_KEY?.trim();
  const s3Region = process.env.AWS_REGION?.trim() || "eu-central-1";
  const s3Bucket =
    process.env.NEON_STORAGE_PUBLIC_BUCKET?.trim() ||
    bucket ||
    "servyn-public";

  if (s3Endpoint && s3Key && s3Secret && s3Bucket) {
    return {
      endpoint: s3Endpoint,
      region: s3Region,
      accessKeyId: s3Key,
      secretAccessKey: s3Secret,
      bucket: s3Bucket,
    };
  }

  return null;
}

/** Public CDN origin for objects in the public bucket (no trailing slash). */
export function getR2PublicCdnOrigin(): string | null {
  const cdn = process.env.NEXT_PUBLIC_R2_CDN_URL?.trim();
  if (cdn) return cdn.replace(/\/+$/, "");

  const s3Endpoint = process.env.AWS_ENDPOINT_URL_S3?.trim();
  if (s3Endpoint) {
    const publicBucket =
      process.env.NEON_STORAGE_PUBLIC_BUCKET?.trim() ||
      process.env.R2_PUBLIC_BUCKET?.trim() ||
      "servyn-public";
    return `${s3Endpoint.replace(/\/+$/, "")}/${publicBucket}`;
  }

  return null;
}
