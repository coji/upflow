import path from 'node:path'

export const adminStorageStatePath = path.join(
  import.meta.dirname,
  '..',
  '.auth',
  'admin.json',
)
