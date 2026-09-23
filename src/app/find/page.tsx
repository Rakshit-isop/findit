import { AppShell } from '@/components/app-shell'
import { FindResults } from '@/components/find-results'

export default async function FindPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>
}) {
  const { q } = await searchParams
  const query = (q ?? '').trim()

  return (
    <AppShell>
      <FindResults key={query} query={query} />
    </AppShell>
  )
}