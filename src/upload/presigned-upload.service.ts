import { BadRequestException, Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { createHash, createHmac, randomUUID } from 'node:crypto'

export type CreateUploadSessionInput = {
  contentType: string
  originalFilename: string
  userId: string
}

export type UploadSession = {
  audioAssetId: string
  bucket: string
  expiresAt: string
  expiresIn: number
  headers: Record<string, string>
  idempotencyKey: string
  method: 'PUT'
  sourceObjectKey: string
  uploadUrl: string
}

@Injectable()
export class PresignedUploadService {
  constructor(private readonly configService: ConfigService) {}

  createUploadSession(input: CreateUploadSessionInput): UploadSession {
    const contentType = this.normalizeContentType(input.contentType)
    const originalFilename = this.sanitizeFilename(input.originalFilename)
    const audioAssetId = `aud_${randomUUID()}`
    const idempotencyKey = `upload_${randomUUID()}`
    const sourceObjectKey = `audio-assets/${audioAssetId}/original/${originalFilename}`
    const expiresIn = this.getExpiresInSeconds()
    const now = new Date()
    const expiresAt = new Date(now.getTime() + expiresIn * 1000).toISOString()
    const bucket = this.getRequiredConfig('OBJECT_STORAGE_BUCKET')
    const uploadUrl = this.createPresignedPutUrl({
      bucket,
      contentType,
      expiresIn,
      objectKey: sourceObjectKey,
      now,
    })

    return {
      audioAssetId,
      bucket,
      expiresAt,
      expiresIn,
      headers: {
        'content-type': contentType,
      },
      idempotencyKey,
      method: 'PUT',
      sourceObjectKey,
      uploadUrl,
    }
  }

  private createPresignedPutUrl({
    bucket,
    contentType,
    expiresIn,
    objectKey,
    now,
  }: {
    bucket: string
    contentType: string
    expiresIn: number
    objectKey: string
    now: Date
  }): string {
    const endpoint = new URL(
      this.configService.get<string>('OBJECT_STORAGE_PUBLIC_ENDPOINT_URL') ??
        this.getRequiredConfig('OBJECT_STORAGE_ENDPOINT_URL'),
    )
    const accessKeyId = this.getRequiredConfig('OBJECT_STORAGE_ACCESS_KEY_ID')
    const secretAccessKey = this.getRequiredConfig('OBJECT_STORAGE_SECRET_ACCESS_KEY')
    const region = this.configService.get<string>('OBJECT_STORAGE_REGION', 'us-east-1')
    const amzDate = this.toAmzDate(now)
    const dateStamp = amzDate.slice(0, 8)
    const credentialScope = `${dateStamp}/${region}/s3/aws4_request`
    const signedHeaders = 'content-type;host'
    const canonicalUri = `/${this.awsUriEncode(bucket)}/${this.encodeS3ObjectKey(objectKey)}`
    const queryParams: Array<[string, string]> = [
      ['X-Amz-Algorithm', 'AWS4-HMAC-SHA256'],
      ['X-Amz-Credential', `${accessKeyId}/${credentialScope}`],
      ['X-Amz-Date', amzDate],
      ['X-Amz-Expires', String(expiresIn)],
      ['X-Amz-SignedHeaders', signedHeaders],
    ]
    const canonicalQueryString = this.toCanonicalQueryString(queryParams)
    const canonicalHeaders = `content-type:${contentType}\nhost:${endpoint.host}\n`
    const canonicalRequest = [
      'PUT',
      canonicalUri,
      canonicalQueryString,
      canonicalHeaders,
      signedHeaders,
      'UNSIGNED-PAYLOAD',
    ].join('\n')
    const stringToSign = [
      'AWS4-HMAC-SHA256',
      amzDate,
      credentialScope,
      this.sha256Hex(canonicalRequest),
    ].join('\n')
    const signature = this.hmacHex(
      this.getSigningKey(secretAccessKey, dateStamp, region),
      stringToSign,
    )
    const baseUrl = `${endpoint.protocol}//${endpoint.host}`

    return `${baseUrl}${canonicalUri}?${canonicalQueryString}&X-Amz-Signature=${signature}`
  }

  private awsUriEncode(value: string): string {
    return Array.from(Buffer.from(value, 'utf8'))
      .map((byte) => {
        const isUnreserved =
          (byte >= 0x41 && byte <= 0x5a) ||
          (byte >= 0x61 && byte <= 0x7a) ||
          (byte >= 0x30 && byte <= 0x39) ||
          byte === 0x2d ||
          byte === 0x2e ||
          byte === 0x5f ||
          byte === 0x7e

        return isUnreserved
          ? String.fromCharCode(byte)
          : `%${byte.toString(16).toUpperCase().padStart(2, '0')}`
      })
      .join('')
  }

  private encodeS3ObjectKey(objectKey: string): string {
    return objectKey
      .split('/')
      .map((segment) => this.awsUriEncode(segment))
      .join('/')
  }

  private getExpiresInSeconds(): number {
    const rawValue = this.configService.get<string>('PRESIGNED_UPLOAD_EXPIRES_SECONDS', '900')
    const expiresIn = Number(rawValue)

    if (!Number.isInteger(expiresIn) || expiresIn < 1 || expiresIn > 604800) {
      throw new BadRequestException('Invalid presigned upload expiration')
    }

    return expiresIn
  }

  private getRequiredConfig(name: string): string {
    const value = this.configService.get<string>(name)

    if (!value) {
      throw new Error(`${name} is required`)
    }

    return value
  }

  private getSigningKey(secretAccessKey: string, dateStamp: string, region: string): Buffer {
    const dateKey = this.hmacBuffer(`AWS4${secretAccessKey}`, dateStamp)
    const dateRegionKey = this.hmacBuffer(dateKey, region)
    const dateRegionServiceKey = this.hmacBuffer(dateRegionKey, 's3')

    return this.hmacBuffer(dateRegionServiceKey, 'aws4_request')
  }

  private hmacBuffer(key: string | Buffer, data: string): Buffer {
    return createHmac('sha256', key).update(data).digest()
  }

  private hmacHex(key: string | Buffer, data: string): string {
    return createHmac('sha256', key).update(data).digest('hex')
  }

  private normalizeContentType(contentType: string): string {
    const normalized = contentType.trim()

    if (!normalized.toLowerCase().startsWith('audio/')) {
      throw new BadRequestException('content_type must be audio/*')
    }

    return normalized
  }

  private sanitizeFilename(originalFilename: string): string {
    const basename = originalFilename.trim().split(/[\\/]/).pop() ?? ''
    const sanitized = basename
      .replace(/[^A-Za-z0-9._-]/g, '_')
      .replace(/^\.*/, '')
      .slice(0, 128)

    if (!sanitized) {
      throw new BadRequestException('original_filename is required')
    }

    return sanitized
  }

  private sha256Hex(value: string): string {
    return createHash('sha256').update(value).digest('hex')
  }

  private toAmzDate(date: Date): string {
    return date.toISOString().replace(/[:-]|\.\d{3}/g, '')
  }

  private toCanonicalQueryString(params: Array<[string, string]>): string {
    return params
      .map(([name, value]) => [this.awsUriEncode(name), this.awsUriEncode(value)])
      .sort(([leftName, leftValue], [rightName, rightValue]) =>
        leftName === rightName
          ? leftValue.localeCompare(rightValue)
          : leftName.localeCompare(rightName),
      )
      .map(([name, value]) => `${name}=${value}`)
      .join('&')
  }
}
