// Uniform URL for a stored media key (thumbnail key or store key).
// Keys are relative paths like `uploads/{userId}/file.jpg`; the public URL
// is the same path prefixed with `/`, served from `public/`.

export function mediaUrl(key: string | null | undefined): string | null {
  return key ? `/${String(key).replace(/^\/+/, '')}` : null
}