// Creates a fresh SQLite test database and pins environment so tests never
// touch cloud providers or the real dev database.
import { execFileSync } from 'node:child_process'
import { rmSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

const DB_URL = 'file:./tests/.tmp/test.db'

export default function globalSetup() {
  const root = process.cwd()
  const tmpDir = join(root, 'prisma', 'tests', '.tmp')
  rmSync(tmpDir, { recursive: true, force: true })
  mkdirSync(tmpDir, { recursive: true })

  process.env.TEST_DATABASE_URL = DB_URL
  process.env.DATABASE_URL = DB_URL
  process.env.VISION_PROVIDER = 'local'
  process.env.EMBEDDING_PROVIDER = 'lite'
  process.env.OPENAI_API_KEY = ''
  process.env.GOOGLE_AI_API_KEY = ''
  process.env.NEXTAUTH_SECRET = process.env.NEXTAUTH_SECRET ?? 'test-secret'

  // Build prisma/tests/.tmp/test.db from prisma/schema.prisma.
  const prismaCli = require.resolve('prisma/build/index.js')
  execFileSync(process.execPath, [prismaCli, 'db', 'push', '--skip-generate', '--force-reset'], {
    cwd: root,
    env: process.env,
    stdio: 'pipe',
  })
}