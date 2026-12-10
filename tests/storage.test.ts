import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { storageConfig, uploadDir } from '../features/keystone/lib/storage'
import { GET } from '../app/uploads/images/[filename]/route'

test('mounted disk uploads survive storage reinitialization and images cannot read private files', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'tutoring-storage-'))
  const old = { ...process.env }
  try {
    process.env.UPLOAD_DIR = root
    delete process.env.S3_BUCKET_NAME
    const config = storageConfig()
    assert.equal(config.my_files.storagePath, path.join(root, 'files'))
    const image = Buffer.from('89504e470d0a1a0a', 'hex')
    await writeFile(path.join(uploadDir('image'), 'photo.png'), image)
    await writeFile(path.join(uploadDir('file'), 'private.pdf'), 'private report')
    storageConfig()
    assert.equal(await readFile(path.join(uploadDir('file'), 'private.pdf'), 'utf8'), 'private report')
    const response = await GET(new Request('http://localhost/uploads/images/photo.png'), { params: Promise.resolve({ filename: 'photo.png' }) })
    assert.equal(response.status, 200)
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), image)
    for (const filename of ['../files/private.pdf', 'private.pdf', '..%2ffiles%2fprivate.pdf', 'evil.svg']) {
      assert.equal((await GET(new Request('http://localhost/'), { params: Promise.resolve({ filename }) })).status, 404)
    }
  } finally {
    process.env = old
    await rm(root, { recursive: true, force: true })
  }
})
