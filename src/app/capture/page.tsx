import { AppShell } from '@/components/app-shell'
import { CaptureClient } from '@/components/capture-client'

export default function CapturePage() {
  return (
    <AppShell>
      <div className="mx-auto max-w-2xl">
        <h1 className="mb-6 text-center text-2xl font-bold tracking-tight text-gray-900 dark:text-white">
          Remember {`this`} place
        </h1>
        <p className="mx-auto -mt-4 mb-8 max-w-md text-center text-sm text-gray-500">
          Take a photo or short video of the spot where you&apos;re putting something down. You can add a name for the place too.
        </p>
        <CaptureClient />
      </div>
    </AppShell>
  )
}