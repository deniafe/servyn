import "server-only";
import { createHash, createHmac } from "crypto";

/**
 * Lightweight AWS Signature Version 4 presigned URL generator for Cloudflare R2.
 * R2 is S3-compatible and accepts AWS SigV4 signed URLs.
 *
 * U16: needed for evidence upload and admin evidence viewing.
 */

interface R2Config {
  accountId: string;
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
  const { accountId, accessKeyId, secretAccessKey, bucket } = config;
  const { method, objectKey, expiresIn, contentType } = options;

  const region = "auto"; // R2 uses "auto" region
  const service = "s3";
  const endpoint = `https://${accountId}.r2.cloudflarestorage.com`;
  const host = `${accountId}.r2.cloudflarestorage.com`;

  const now = new Date();
  const amzDate = now
    .toISOString()
    .replace(/[:-]|\.\d{3}/g, "")
    .slice(0, -1); // YYYYMMDDTHHmmssZ
  const dateStamp = amzDate.slice(0, 8); // YYYYMMDD

  const algorithm = "AWS4-HMAC-SHA256";
  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;

  // Canonical request components
  const canonicalUri = `/${bucket}/${objectKey}`;
  const queryParams = new URLSearchParams({
    "X-Amz-Algorithm": algorithm,
    "X-Amz-Credential": `${accessKeyId}/${credentialScope}`,
    "X-Amz-Date": amzDate,
    "X-Amz-Expires": expiresIn.toString(),
    "X-Amz-SignedHeaders": "host",
  });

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
 * Load R2 config from environment variables.
 * Returns null if any required variable is missing.
 */
export function getR2Config(): R2Config | null {
  const accountId = process.env.CLOUDFLARE_R2_ACCOUNT_ID;
  const accessKeyId = process.env.CLOUDFLARE_R2_PRIVATE_ACCESS_KEY_ID;
  const secretAccessKey = process.env.CLOUDFLARE_R2_PRIVATE_SECRET_ACCESS_KEY;
  const bucket = process.env.CLOUDFLARE_R2_PRIVATE_BUCKET;

  if (!accountId || !accessKeyId || !secretAccessKey || !bucket) {
    return null;
  }

  return { accountId, accessKeyId, secretAccessKey, bucket };
}


/**
 * U24: public-bucket config for product/storefront image uploads.
 * Reuses the `R2_*` env names already declared in `.env.example`
 * (`R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`,
 * `R2_PUBLIC_BUCKET`, `NEXT_PUBLIC_R2_CDN_URL`).
 */
export function getR2PublicConfig(): R2Config | null {
  const accountId = process.env.R2_ACCOUNT_ID;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  const bucket = process.env.R2_PUBLIC_BUCKET;
  if (!accountId || !accessKeyId || !secretAccessKey || !bucket) {
    return null;
  }
  return { accountId, accessKeyId, secretAccessKey, bucket };
}

/** Public CDN origin for objects in the R2 public bucket (no trailing slash). */
export function getR2PublicCdnOrigin(): string | null {
  const cdn = process.env.NEXT_PUBLIC_R2_CDN_URL?.trim();
  if (!cdn) return null;
  return cdn.replace(/\/+$/, "");
}
