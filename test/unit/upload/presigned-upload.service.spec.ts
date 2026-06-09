import { ConfigService } from '@nestjs/config'

import { PresignedUploadService } from '../../../src/upload/presigned-upload.service'

class TestConfigService {
  constructor(private readonly values: Record<string, string | undefined>) {}

  get<T = string>(key: string, defaultValue?: T): T {
    return (this.values[key] ?? defaultValue) as T
  }
}

const createService = () =>
  new PresignedUploadService(
    new TestConfigService({
      OBJECT_STORAGE_ACCESS_KEY_ID: 'vox2vocal',
      OBJECT_STORAGE_BUCKET: 'vox2vocal-audio-assets',
      OBJECT_STORAGE_PUBLIC_ENDPOINT_URL: 'http://localhost:19000',
      OBJECT_STORAGE_REGION: 'us-east-1',
      OBJECT_STORAGE_SECRET_ACCESS_KEY: 'secret',
      PRESIGNED_UPLOAD_EXPIRES_SECONDS: '900',
    }) as unknown as ConfigService,
  )

describe('PresignedUploadService', () => {
  it('creates a SigV4 presigned PUT upload session for audio files', () => {
    const service = createService()

    const session = service.createUploadSession({
      contentType: 'audio/mpeg',
      originalFilename: 'input.mp3',
      userId: 'user-id',
    })

    const uploadUrl = new URL(session.uploadUrl)

    expect(session.audioAssetId).toMatch(/^aud_/)
    expect(session.bucket).toBe('vox2vocal-audio-assets')
    expect(session.method).toBe('PUT')
    expect(session.headers).toEqual({ 'content-type': 'audio/mpeg' })
    expect(session.sourceObjectKey).toBe(`audio-assets/${session.audioAssetId}/original/input.mp3`)
    expect(uploadUrl.origin).toBe('http://localhost:19000')
    expect(uploadUrl.pathname).toBe(
      `/vox2vocal-audio-assets/audio-assets/${session.audioAssetId}/original/input.mp3`,
    )
    expect(uploadUrl.searchParams.get('X-Amz-Algorithm')).toBe('AWS4-HMAC-SHA256')
    expect(uploadUrl.searchParams.get('X-Amz-Expires')).toBe('900')
    expect(uploadUrl.searchParams.get('X-Amz-SignedHeaders')).toBe('content-type;host')
    expect(uploadUrl.searchParams.get('X-Amz-Signature')).toMatch(/^[a-f0-9]{64}$/)
    expect(session.uploadUrl).not.toContain('secret')
  })

  it('sanitizes path separators from original filenames', () => {
    const service = createService()

    const session = service.createUploadSession({
      contentType: 'audio/wav',
      originalFilename: '../voice take.wav',
      userId: 'user-id',
    })

    expect(session.sourceObjectKey).toMatch(/\/original\/voice_take.wav$/)
  })

  it('rejects non-audio content types', () => {
    const service = createService()

    expect(() =>
      service.createUploadSession({
        contentType: 'application/octet-stream',
        originalFilename: 'input.bin',
        userId: 'user-id',
      }),
    ).toThrow('content_type must be audio/*')
  })
})
