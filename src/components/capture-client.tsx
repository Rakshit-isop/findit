'use client'

/**
 * Capture experience (Phase 3). Handles:
 *   - camera photos via getUserMedia
 *   - short video via MediaRecorder
 *   - importing existing photos/videos
 *   - permission granted / denied / revoked / camera unavailable / insecure
 *     context, storage and network failures — none of which crash the app.
 */
import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import Image from 'next/image'
import { Camera, Video, Upload, X, Check, RefreshCcw, Loader2, TriangleAlert, WifiOff } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useConnectivity } from '@/components/connectivity'

type CaptureMode = 'photo' | 'video'
type CameraState = 'idle' | 'requesting' | 'ready' | 'denied' | 'revoked' | 'unavailable' | 'error'
type Phase =
  | 'pick'
  | 'camera'
  | 'preview-photo'
  | 'preview-video'
  | 'uploading'
  | 'done'
  | 'failed'

const ACCEPT = 'image/jpeg,image/png,image/webp,image/gif,image/heic,image/heif,video/mp4,video/webm,video/quicktime'

export function CaptureClient() {
  const router = useRouter()
  const { offline } = useConnectivity()
  const videoRef = useRef<HTMLVideoElement>(null)
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const streamRef = useRef<MediaStream | null>(null)

  const [phase, setPhase] = useState<Phase>('pick')
  const [mode, setMode] = useState<CaptureMode>('photo')
  const [cameraState, setCameraState] = useState<CameraState>('idle')
  const [cameraError, setCameraError] = useState('')
  const [recording, setRecording] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [pendingFile, setPendingFile] = useState<File | null>(null)
  const [posterFile, setPosterFile] = useState<File | null>(null)
  const [error, setError] = useState('')
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const permissionWatcherRef = useRef<{ state: string } | null>(null)

  // Keep the camera stream alive; video element must be attached after state.
  useEffect(() => {
    if (phase === 'camera' && cameraState === 'ready' && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current
    }
  }, [phase, cameraState])

  async function startCamera(selectedMode: CaptureMode) {
    setMode(selectedMode)
    setError('')
    setCameraError('')
    setCameraState('requesting')
    setPhase('camera')

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraState('unavailable')
      setCameraError('Camera is not available here (the page needs a secure connection or a camera-capable device).')
      return
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 } },
        audio: selectedMode === 'video' ? false : false,
      })
      streamRef.current = stream
      setCameraState('ready')
      watchPermissions()
    } catch (err) {
      handleCameraError(err)
    }
  }

  function handleCameraError(err: unknown) {
    const name = err instanceof DOMException ? err.name : ''
    const message = err instanceof Error ? err.message : String(err)
    if (name === 'NotAllowedError' || name === 'SecurityError' || /permission/i.test(message)) {
      setCameraState('denied')
    } else if (name === 'NotFoundError' || name === 'OverconstrainedError' || /no camera/i.test(message)) {
      setCameraState('unavailable')
      setCameraError('No camera was found on this device.')
    } else {
      setCameraState('error')
      setCameraError(message || 'Could not start the camera.')
    }
  }

  async function watchPermissions() {
    try {
      const status = await navigator.permissions.query({ name: 'camera' as PermissionName })
      permissionWatcherRef.current = status
      status.addEventListener('change', () => {
        if (status.state === 'denied' || status.state === 'prompt') {
          stopStream()
          setCameraState('revoked')
          setCameraError('Camera permission was revoked.')
        }
      })
    } catch {
      // Permissions API not supported — ignore, revocation still surfaces on next error.
    }
  }

  function stopStream() {
    if (timerRef.current) clearInterval(timerRef.current)
    timerRef.current = null
    setRecording(false)
    setSeconds(0)
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
  }

  // On unmount, release the camera stream so the tab never stays live.
  useEffect(() => () => stopStream(), [])

  function capturePhoto() {
    const video = videoRef.current
    const stream = streamRef.current
    if (!video || !stream) return
    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth || 1280
    canvas.height = video.videoHeight || 720
    canvas.getContext('2d')!.drawImage(video, 0, 0)
    canvas.toBlob((blob) => {
      stopStream()
      if (!blob) {
        setError('Could not capture the photo. Try again.')
        return
      }
      const file = new File([blob], `photo-${Date.now()}.jpg`, { type: 'image/jpeg' })
      setPendingFile(file)
      setPreview(URL.createObjectURL(file))
      setPhase('preview-photo')
    }, 'image/jpeg', 0.92)
  }

  async function startRecording() {
    const stream = streamRef.current
    if (!stream || !window.MediaRecorder) {
      setError('Video recording is not supported in this browser.')
      return
    }
    try {
      const recorder = new MediaRecorder(stream, { mimeType: pickMimeType() })
      chunksRef.current = []
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data)
      }
      recorder.onstop = async () => {
        const blob = new Blob(chunksRef.current, { type: pickMimeType() })
        stopStream()
        const file = new File([blob], `video-${Date.now()}.mp4`, { type: blob.type || 'video/mp4' })
        setPendingFile(file)
        const poster = await makePoster(file)
        setPosterFile(poster)
        setPreview(URL.createObjectURL(file))
        setPhase('preview-video')
      }
      mediaRecorderRef.current = recorder
      recorder.start(500)
      setRecording(true)
      setSeconds(0)
      timerRef.current = setInterval(() => setSeconds((s) => s + 1), 1000)
    } catch {
      setError('Could not start recording.')
    }
  }

  function stopRecording() {
    mediaRecorderRef.current?.stop()
  }

  function retake() {
    setPendingFile(null)
    setPosterFile(null)
    setPreviewUrl(null)
    setError('')
    startCamera(mode)
  }

  async function importFile(file: File) {
    setError('')
    const okImage = file.type.startsWith('image/')
    const okVideo = file.type.startsWith('video/')
    if (!okImage && !okVideo) {
      setError('Please choose a photo or a short video (mp4/webm/mov).')
      return
    }
    setPendingFile(file)
    if (okVideo) {
      const poster = await makePoster(file)
      setPosterFile(poster)
      setPreview(URL.createObjectURL(file))
      setPhase('preview-video')
    } else {
      setPreview(URL.createObjectURL(file))
      setPhase('preview-photo')
    }
  }

  async function upload() {
    if (!pendingFile) return
    setPhase('uploading')
    setError('')
    try {
      const form = new FormData()
      form.append('file', pendingFile)
      if (mode === 'video' && posterFile) form.append('poster', posterFile)
      form.append(
        'meta',
        JSON.stringify({ type: mode === 'video' ? 'VIDEO' : 'PHOTO', durationMs: seconds || undefined }),
      )

      const res = await fetch('/api/media', { method: 'POST', body: form })
      const data = (await res.json()) as { media?: { id: string }; error?: string }
      if (!res.ok || !data.media) {
        throw new Error(data.error || `Upload failed (${res.status})`)
      }
      setPhase('done')
      const id = data.media.id
      setTimeout(() => router.push(`/memory/${id}?uploaded=1`), 250)
    } catch (err) {
      setPhase('failed')
      setError(err instanceof Error ? err.message : 'Network error — your capture was not saved. Check your connection and retry.')
    }
  }

  function setPreview(url: string) {
    if (previewUrl) URL.revokeObjectURL(previewUrl)
    setPreviewUrl(url)
  }

  async function tryAgainAfterPermission() {
    await startCamera(mode)
  }

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      {phaseWithUI()}
      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300" role="alert">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <div className="flex-1">{error}</div>
        </div>
      )}
    </div>
  )

  function phaseWithUI() {
    switch (phase) {
      case 'pick':
        if (offline) {
          return (
            <div className="flex flex-col items-center gap-4 rounded-2xl border border-amber-200 bg-amber-50 p-12 text-center dark:border-amber-900 dark:bg-amber-950/40">
              <WifiOff className="h-10 w-10 text-amber-600 dark:text-amber-400" />
              <div>
                <p className="text-lg font-semibold text-amber-800 dark:text-amber-200">You&apos;re offline</p>
                <p className="mx-auto mt-1 max-w-sm text-sm text-amber-700 dark:text-amber-300">
                  New captures need the FindIt backend to store and analyze them. Go online to take or import photos —
                  you can still browse and search what&apos;s already saved.
                </p>
              </div>
            </div>
          )
        }
        return (
          <div className="grid gap-4 sm:grid-cols-3">
            <button
              onClick={() => startCamera('photo')}
              className="flex flex-col items-center gap-3 rounded-2xl border border-gray-200 bg-white p-8 text-center transition hover:border-blue-400 hover:shadow-md dark:border-gray-800 dark:bg-gray-900"
            >
              <Camera className="h-8 w-8 text-blue-600" />
              <div>
                <p className="font-semibold text-gray-900 dark:text-white">Take a photo</p>
                <p className="mt-1 text-sm text-gray-500">Point at what you want remembered</p>
              </div>
            </button>
            <button
              onClick={() => startCamera('video')}
              className="flex flex-col items-center gap-3 rounded-2xl border border-gray-200 bg-white p-8 text-center transition hover:border-blue-400 hover:shadow-md dark:border-gray-800 dark:bg-gray-900"
            >
              <Video className="h-8 w-8 text-violet-600" />
              <div>
                <p className="font-semibold text-gray-900 dark:text-white">Record a video</p>
                <p className="mt-1 text-sm text-gray-500">A short clip of a place or object</p>
              </div>
            </button>
            <label className="flex cursor-pointer flex-col items-center gap-3 rounded-2xl border border-dashed border-gray-300 bg-white p-8 text-center transition hover:border-blue-400 hover:shadow-md dark:border-gray-700 dark:bg-gray-900">
              <Upload className="h-8 w-8 text-gray-500" />
              <div>
                <p className="font-semibold text-gray-900 dark:text-white">Import</p>
                <p className="mt-1 text-sm text-gray-500">Choose an existing photo or video</p>
              </div>
              <input type="file" accept={ACCEPT} className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) importFile(f); e.target.value = '' }} />
            </label>
          </div>
        )

      case 'camera':
        if (cameraState === 'requesting') {
          return <PermissionBox title="Starting camera..." spinner />
        }
        if (cameraState === 'denied' || cameraState === 'revoked' || cameraState === 'error' || cameraState === 'unavailable') {
          return (
            <PermissionBox
              title={cameraState === 'denied' ? 'Camera permission needed' : cameraState === 'revoked' ? 'Camera permission revoked' : 'Camera unavailable'}
              subtitle={
                cameraError ||
                (cameraState === 'denied'
                  ? 'Allow camera access in your browser settings so FindIt can capture what you want to remember. You can also import a photo instead.'
                  : cameraState === 'revoked'
                    ? 'Re-allow camera access in browser settings, or import a photo instead.'
                    : 'This device does not expose a usable camera in this context. You can import a photo instead.')
              }
              action={
                cameraState === 'denied' || cameraState === 'revoked' ? (
                  <Button variant="outline" onClick={tryAgainAfterPermission}>
                    <RefreshCcw className="mr-2 h-4 w-4" /> Try again
                  </Button>
                ) : undefined
              }
              fallback={() => setPhase('pick')}
            />
          )
        }
        return (
          <div className="overflow-hidden rounded-2xl border border-gray-200 bg-black dark:border-gray-800">
            <video ref={videoRef} playsInline muted autoPlay className="aspect-[4/3] w-full object-cover" />
            <div className="flex items-center justify-center gap-3 bg-black p-4">
              {mode === 'photo' ? (
                <button
                  onClick={capturePhoto}
                  className="flex h-16 w-16 items-center justify-center rounded-full border-4 border-white bg-white/10 transition hover:bg-white/20"
                  aria-label="Capture photo"
                >
                  <span className="h-12 w-12 rounded-full bg-white" />
                </button>
              ) : (
                <button
                  onClick={recording ? stopRecording : startRecording}
                  className={`flex h-16 w-16 items-center justify-center rounded-full border-4 transition ${recording ? 'border-red-400 bg-red-500' : 'border-white bg-white/10 hover:bg-white/20'}`}
                  aria-label={recording ? 'Stop recording' : 'Start recording'}
                >
                  {recording ? <span className="h-6 w-6 rounded-sm bg-white" /> : <span className="h-10 w-10 rounded-full bg-red-500" />}
                </button>
              )}
            </div>
            {recording && (
              <div className="flex justify-center pb-3">
                <span className="animate-pulse rounded-full bg-red-500/90 px-3 py-1 text-xs font-semibold text-white">REC {seconds}s</span>
              </div>
            )}
          </div>
        )

      case 'preview-photo':
      case 'preview-video':
        return (
          <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900">
            {previewUrl && (
              <div className="relative aspect-[4/3] w-full bg-black">
                {mode === 'video' ? (
                  <video src={previewUrl} controls playsInline className="h-full w-full object-contain" />
                ) : (
                  <Image src={previewUrl} alt="Preview" fill sizes="(max-width: 768px) 100vw, 75vw" className="object-contain" />
                )}
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-3 p-4">
              <p className="text-sm text-gray-500">{mode === 'video' ? 'Video ready' : 'Photo ready'}</p>
              <div className="flex items-center gap-2">
                <Button variant="outline" onClick={retake}>
                  <X className="mr-1.5 h-4 w-4" /> Retake
                </Button>
                <Button onClick={upload}>
                  <Check className="mr-1.5 h-4 w-4" /> Remember this
                </Button>
              </div>
            </div>
          </div>
        )

      case 'uploading':
        return (
          <div className="flex flex-col items-center gap-4 rounded-2xl border border-gray-200 bg-white p-12 text-center dark:border-gray-800 dark:bg-gray-900">
            <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
            <div>
              <p className="font-semibold text-gray-900 dark:text-white">Analyzing your capture…</p>
              <p className="mt-1 text-sm text-gray-500">Finding and remembering the belongings in this photo.</p>
            </div>
          </div>
        )

      case 'done':
        return (
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-gray-200 bg-white p-12 text-center dark:border-gray-800 dark:bg-gray-900">
            <Check className="h-10 w-10 text-emerald-500" />
            <p className="font-semibold text-gray-900 dark:text-white">Remembered!</p>
            <p className="text-sm text-gray-500">Opening your memory…</p>
          </div>
        )

      case 'failed':
        return (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-8 text-center dark:border-red-900 dark:bg-red-950">
            <TriangleAlert className="mx-auto mb-3 h-8 w-8 text-red-500" />
            <p className="font-semibold text-red-800 dark:text-red-200">That capture wasn&apos;t saved</p>
            <p className="mt-2 text-sm text-red-700 dark:text-red-300">{error}</p>
            <div className="mt-4 flex justify-center gap-2">
              <Button variant="outline" onClick={() => setPhase('pick')}>
                Go back
              </Button>
              <Button onClick={upload}>
                <RefreshCcw className="mr-1.5 h-4 w-4" /> Retry upload
              </Button>
            </div>
          </div>
        )
    }
  }
}

function PermissionBox({
  title,
  subtitle,
  spinner,
  action,
  fallback,
}: {
  title: string
  subtitle?: string
  spinner?: boolean
  action?: React.ReactNode
  fallback?: () => void
}) {
  return (
    <div className="flex flex-col items-center gap-4 rounded-2xl border border-gray-200 bg-white p-12 text-center dark:border-gray-800 dark:bg-gray-900">
      {spinner ? (
        <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
      ) : (
        <Camera className="h-8 w-8 text-gray-400" />
      )}
      <div>
        <p className="font-semibold text-gray-900 dark:text-white">{title}</p>
        {subtitle && <p className="mx-auto mt-2 max-w-md text-sm text-gray-500">{subtitle}</p>}
      </div>
      <div className="flex items-center gap-2">
        {action}
        {fallback && (
          <Button variant="ghost" onClick={fallback}>
            <Upload className="mr-1.5 h-4 w-4" /> Import instead
          </Button>
        )}
      </div>
    </div>
  )
}

function pickMimeType(): string {
  const types = ['video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8']
  for (const t of types) {
    if (window.MediaRecorder && MediaRecorder.isTypeSupported(t)) return t
  }
  return 'video/webm'
}

async function makePoster(file: File): Promise<File | null> {
  try {
    const url = URL.createObjectURL(file)
    const video = document.createElement('video')
    video.muted = true
    video.playsInline = true
    video.src = url
    await Promise.race([
      new Promise<void>((resolve) => { video.addEventListener('loadeddata', () => resolve(), { once: true }) }),
      new Promise<void>((resolve) => setTimeout(resolve, 8000)),
    ])
    video.currentTime = Math.min(0.25, video.duration || 0.25)
    await Promise.race([
      new Promise<void>((resolve) => { video.addEventListener('seeked', () => resolve(), { once: true }) }),
      new Promise<void>((resolve) => setTimeout(resolve, 5000)),
    ])
    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth || 640
    canvas.height = video.videoHeight || 360
    canvas.getContext('2d')!.drawImage(video, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.8))
    URL.revokeObjectURL(url)
    if (!blob) return null
    return new File([blob], 'poster.jpg', { type: 'image/jpeg' })
  } catch {
    return null
  }
}