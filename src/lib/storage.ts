/** Almacenamiento compatible con S3 (AWS, R2, MinIO, Spaces). Opcional. */
import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { randomUUID } from "node:crypto";

export const storageConfigured = () =>
  Boolean(process.env.STORAGE_ENDPOINT && process.env.STORAGE_ACCESS_KEY && process.env.STORAGE_SECRET_KEY && process.env.STORAGE_BUCKET);

function client() {
  const endpoint = process.env.STORAGE_ENDPOINT!;
  // La región se deduce del endpoint (AWS/Spaces); R2 y MinIO aceptan "auto".
  const region = endpoint.match(/(?:s3[.-])?([a-z]{2}-[a-z]+-\d|[a-z]{3}\d)\.(?:amazonaws|digitaloceanspaces)\.com/)?.[1] ?? "auto";
  return new S3Client({
    endpoint,
    region,
    forcePathStyle: true,
    credentials: { accessKeyId: process.env.STORAGE_ACCESS_KEY!, secretAccessKey: process.env.STORAGE_SECRET_KEY! },
  });
}

/** Tipo real según los primeros bytes: no se confía en el nombre ni en la cabecera. */
export function detectImage(bytes: Uint8Array): { ext: string; type: string } | null {
  const starts = (...sig: number[]) => sig.every((b, i) => bytes[i] === b);
  if (starts(0x89, 0x50, 0x4e, 0x47)) return { ext: "png", type: "image/png" };
  if (starts(0xff, 0xd8, 0xff)) return { ext: "jpg", type: "image/jpeg" };
  if (starts(0x52, 0x49, 0x46, 0x46) && Buffer.from(bytes.slice(8, 12)).toString() === "WEBP") return { ext: "webp", type: "image/webp" };
  return null;
}

export async function putImage(tenantId: string, bytes: Uint8Array, image: { ext: string; type: string }) {
  const key = `tenants/${tenantId}/${randomUUID()}.${image.ext}`;
  await client().send(new PutObjectCommand({ Bucket: process.env.STORAGE_BUCKET, Key: key, Body: bytes, ContentType: image.type }));
  return `/api/files/${key}`;
}

export const getObject = (key: string) => client().send(new GetObjectCommand({ Bucket: process.env.STORAGE_BUCKET, Key: key }));
