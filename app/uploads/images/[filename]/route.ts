import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { uploadDir } from '@/features/keystone/lib/storage'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Keystone image extensions only; documents are never served from this directory. */
export async function GET(_request: Request, { params }: { params: Promise<{ filename: string }> }) {
  const { filename } = await params
  if (!/^[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp|gif)$/.test(filename)) return new Response('Not found', { status: 404 })
  const bytes = await readFile(path.join(uploadDir('image'), filename)).catch(() => null)
  if (!bytes) return new Response('Not found', { status: 404 })
  const ext = filename.split('.').pop()!
  return new Response(bytes, { headers: {
    'content-type': `image/${ext === 'jpg' ? 'jpeg' : ext}`,
    'x-content-type-options': 'nosniff',
    'cache-control': 'public, max-age=3600',
  } })
}
