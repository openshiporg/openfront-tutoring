import { mkdirSync } from 'node:fs'
import path from 'node:path'

/** Server-owned root: mount UPLOAD_DIR outside the release directory in production. */
export function uploadDir(type: 'image' | 'file') {
  return path.resolve(process.env.UPLOAD_DIR || 'uploads', type === 'image' ? 'images' : 'files')
}

/** S3-compatible storage or mounted disk; private documents always require authorization. */
export function s3ForcePathStyle(endpoint?: string): boolean {
  let hostname = ''
  try {
    hostname = endpoint ? new URL(endpoint).hostname : ''
  } catch {}
  return !(hostname === 'storageapi.dev' || hostname.endsWith('.storageapi.dev'))
}

function store(type: 'image' | 'file', folder: string) {
  const { S3_BUCKET_NAME, S3_REGION = 'auto', S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY, S3_ENDPOINT } = process.env
  if (S3_BUCKET_NAME && S3_ACCESS_KEY_ID && S3_SECRET_ACCESS_KEY) {
    return {
      kind: 's3' as const,
      type,
      bucketName: S3_BUCKET_NAME,
      region: S3_REGION,
      accessKeyId: S3_ACCESS_KEY_ID,
      secretAccessKey: S3_SECRET_ACCESS_KEY,
      endpoint: S3_ENDPOINT,
      pathPrefix: `${folder}/`,
      signed: { expiry: 3600 },
      forcePathStyle: s3ForcePathStyle(S3_ENDPOINT),
    }
  }
  const storagePath = uploadDir(type)
  mkdirSync(storagePath, { recursive: true })
  return { kind: 'local' as const, type, storagePath, serverRoute: null,
    generateUrl: (file: string) => `${type === 'image' ? '/uploads/images' : '/api/files'}${file}` }

}

export function storageConfig() {
  return {
    my_images: store('image', 'images'),
    my_files: store('file', 'files'),
  }
}
