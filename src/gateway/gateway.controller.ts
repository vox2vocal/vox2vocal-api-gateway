import { Controller, ForbiddenException, UnauthorizedException } from '@nestjs/common'
import { GrpcMethod } from '@nestjs/microservices'

import { TokenService } from '../auth/token.service'
import { PresignedUploadService } from '../upload/presigned-upload.service'
import { UserClientService } from '../user-client/user-client.service'

type LoginRequest = {
  email?: string
  password?: string
}

type SignUpRequest = {
  email?: string
  password?: string
  displayName?: string
  display_name?: string
}

type GetCurrentUserRequest = {
  accessToken?: string
  access_token?: string
}

type RefreshSessionRequest = {
  refreshToken?: string
  refresh_token?: string
}

type LogoutRequest = RefreshSessionRequest

type CreateAudioUploadSessionRequest = {
  accessToken?: string
  access_token?: string
  contentType?: string
  content_type?: string
  originalFilename?: string
  original_filename?: string
}

type UserResponse = {
  displayName?: string
  id: string
  email: string
  display_name: string
  role: string
}

type AuthTokenResponse = {
  accessToken?: string
  access_token: string
  expiresIn?: number
  refresh_token: string
  refreshExpiresIn?: number
  refreshToken?: string
  expires_in: number
  refresh_expires_in: number
  user: UserResponse
}

type LogoutResponse = {
  ok: boolean
  status: string
}

type CreateAudioUploadSessionResponse = {
  audio_asset_id: string
  bucket: string
  expires_at: string
  expires_in: number
  headers: Record<string, string>
  idempotency_key: string
  method: string
  source_object_key: string
  upload_url: string
}

@Controller()
export class GatewayController {
  constructor(
    private readonly userClient: UserClientService,
    private readonly tokenService: TokenService,
    private readonly presignedUploadService: PresignedUploadService,
  ) {}

  @GrpcMethod('GatewayService', 'SignUp')
  async signUp(request: SignUpRequest): Promise<AuthTokenResponse> {
    const user = await this.userClient.createPasswordUser(
      request.email ?? '',
      request.password ?? '',
      request.displayName ?? request.display_name ?? '',
    )

    return this.issueAndRegisterAuthTokenResponse(user)
  }

  @GrpcMethod('GatewayService', 'Login')
  async login(request: LoginRequest): Promise<AuthTokenResponse> {
    const user = await this.userClient.authenticateUser(request.email ?? '', request.password ?? '')

    return this.issueAndRegisterAuthTokenResponse(user)
  }

  @GrpcMethod('GatewayService', 'RefreshSession')
  async refreshSession(request: RefreshSessionRequest): Promise<AuthTokenResponse> {
    const refreshToken = request.refreshToken ?? request.refresh_token ?? ''
    const payload = await this.tokenService.verifyRefreshToken(refreshToken)
    const user = await this.userClient.getUser(payload.sub)
    const tokens = await this.tokenService.issueTokens(user, payload.familyId)
    const rotationResult = await this.userClient.rotateRefreshToken({
      expiresAt: this.tokenService.getRefreshTokenExpiresAt(),
      nextTokenHash: this.tokenService.hashRefreshToken(tokens.refreshToken),
      tokenFamily: payload.familyId,
      tokenHash: this.tokenService.hashRefreshToken(refreshToken),
      userId: payload.sub,
    })

    this.assertRefreshTokenResult(rotationResult.status)

    return this.toAuthTokenResponse(user, tokens)
  }

  @GrpcMethod('GatewayService', 'Logout')
  async logout(request: LogoutRequest): Promise<LogoutResponse> {
    const refreshToken = request.refreshToken ?? request.refresh_token ?? ''

    await this.tokenService.verifyRefreshToken(refreshToken)
    const revokeResult = await this.userClient.revokeRefreshToken(
      this.tokenService.hashRefreshToken(refreshToken),
    )

    if (revokeResult.status === 'TOKEN_REUSE_DETECTED') {
      throw new ForbiddenException('TOKEN_REUSE_DETECTED')
    }

    return {
      ok: revokeResult.status === 'OK',
      status: revokeResult.status,
    }
  }

  @GrpcMethod('GatewayService', 'CreateAudioUploadSession')
  async createAudioUploadSession(
    request: CreateAudioUploadSessionRequest,
  ): Promise<CreateAudioUploadSessionResponse> {
    const accessToken = request.accessToken ?? request.access_token ?? ''
    const payload = await this.tokenService.verifyAccessToken(accessToken)
    const session = this.presignedUploadService.createUploadSession({
      contentType: request.contentType ?? request.content_type ?? '',
      originalFilename: request.originalFilename ?? request.original_filename ?? '',
      userId: payload.sub,
    })

    return {
      audio_asset_id: session.audioAssetId,
      bucket: session.bucket,
      expires_at: session.expiresAt,
      expires_in: session.expiresIn,
      headers: session.headers,
      idempotency_key: session.idempotencyKey,
      method: session.method,
      source_object_key: session.sourceObjectKey,
      upload_url: session.uploadUrl,
    }
  }

  private async issueAndRegisterAuthTokenResponse(user: {
    id: string
    email: string
    displayName: string
    role: string
  }): Promise<AuthTokenResponse> {
    const tokens = await this.tokenService.issueTokens({
      id: user.id,
      email: user.email,
      role: user.role,
    })
    const refreshPayload = await this.tokenService.verifyRefreshToken(tokens.refreshToken)
    const registerResult = await this.userClient.registerRefreshToken({
      expiresAt: this.tokenService.getRefreshTokenExpiresAt(),
      tokenFamily: refreshPayload.familyId,
      tokenHash: this.tokenService.hashRefreshToken(tokens.refreshToken),
      userId: user.id,
    })

    this.assertRefreshTokenResult(registerResult.status)

    return this.toAuthTokenResponse(user, tokens)
  }

  private toAuthTokenResponse(
    user: {
      id: string
      email: string
      displayName: string
      role: string
    },
    tokens: {
      accessToken: string
      expiresIn: number
      refreshExpiresIn: number
      refreshToken: string
    },
  ): AuthTokenResponse {
    return {
      accessToken: tokens.accessToken,
      access_token: tokens.accessToken,
      expiresIn: tokens.expiresIn,
      refresh_token: tokens.refreshToken,
      refreshExpiresIn: tokens.refreshExpiresIn,
      refreshToken: tokens.refreshToken,
      expires_in: tokens.expiresIn,
      refresh_expires_in: tokens.refreshExpiresIn,
      user: this.toUserResponse(user),
    }
  }

  @GrpcMethod('GatewayService', 'GetCurrentUser')
  async getCurrentUser(request: GetCurrentUserRequest): Promise<UserResponse> {
    const accessToken = request.accessToken ?? request.access_token ?? ''
    const payload = await this.tokenService.verifyAccessToken(accessToken)
    const user = await this.userClient.getUser(payload.sub)

    return this.toUserResponse(user)
  }

  private toUserResponse(user: {
    id: string
    email: string
    displayName: string
    role: string
  }): UserResponse {
    return {
      displayName: user.displayName,
      id: user.id,
      email: user.email,
      display_name: user.displayName,
      role: user.role,
    }
  }

  private assertRefreshTokenResult(status: string) {
    if (status === 'OK') {
      return
    }

    if (status === 'TOKEN_REUSE_DETECTED') {
      throw new ForbiddenException('TOKEN_REUSE_DETECTED')
    }

    throw new UnauthorizedException('Invalid refresh token')
  }
}
