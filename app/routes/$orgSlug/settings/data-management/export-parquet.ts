import { createReadableStreamFromReadable } from '@react-router/node'
import JSZip from 'jszip'
import { randomUUID } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { unlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { orgContext } from '~/app/middleware/context'
import { enforceSessionExportLimit } from '~/app/services/session-rate-limit.server'
import dataDictionary from './+data/DATA_DICTIONARY.md?raw'
import { iterateExportRows } from './+functions/build-export-data.server'
import { writeParquetFile } from './+functions/write-parquet.server'
import type { Route } from './+types/export-parquet'

export const loader = async ({ request, context, url }: Route.LoaderArgs) => {
  const org = context.get(orgContext)
  enforceSessionExportLimit(org)
  const { organization } = org

  const includeRaw = url.searchParams.get('includeRaw') === 'true'

  const tmpPath = join(tmpdir(), `upflow-export-${randomUUID()}.parquet`)

  try {
    const rows = iterateExportRows(organization.id, { includeRaw })
    await writeParquetFile(rows, tmpPath, { includeRaw })
  } catch (e) {
    await unlink(tmpPath).catch(() => {})
    throw e
  }

  const zip = new JSZip()
  zip.file('data.parquet', createReadStream(tmpPath))
  zip.file('DATA_DICTIONARY.md', dataDictionary)

  // JSZip's generateNodeStream returns a legacy NodeJS.ReadableStream (not
  // a stream.Readable). Readable.wrap() bridges the legacy interface so we
  // can use it with createReadableStreamFromReadable.
  const readable = new Readable().wrap(
    zip.generateNodeStream({ type: 'nodebuffer', streamFiles: true }),
  )

  let cleaned = false
  const cleanup = () => {
    if (cleaned) return
    cleaned = true
    unlink(tmpPath).catch((e) =>
      console.warn('Failed to clean up temp file', tmpPath, e),
    )
  }
  readable.on('close', cleanup)

  request.signal.addEventListener('abort', () => readable.destroy(), {
    once: true,
  })

  const today = new Date().toISOString().slice(0, 10)
  const filename = `upflow-export-${organization.slug}-${today}.zip`

  return new Response(createReadableStreamFromReadable(readable), {
    headers: {
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="${filename}"`,
    },
  })
}
