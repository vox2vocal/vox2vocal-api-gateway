import { Inject, Injectable, OnModuleInit } from '@nestjs/common'
import { ClientGrpc } from '@nestjs/microservices'
import { firstValueFrom, Observable } from 'rxjs'

export type GatewayUser = {
  id: string
  email: string
  displayName: string
  role: string
}

type UserGrpcResponse = {
  id: string
  email: string
  displayName?: string
  display_name?: string
  role: string
}

type AuthenticateUserGrpcResponse = {
  user?: UserGrpcResponse
}

type CreatePasswordUserGrpcResponse = {
  user?: UserGrpcResponse
}

export type RefreshTokenGrpcStatus = 'INVALID' | 'OK' | 'TOKEN_REUSE_DETECTED'

export type RefreshTokenResult = {
  status: RefreshTokenGrpcStatus
  tokenFamily: string
  tokenId: string
}

type RefreshTokenGrpcResponse = {
  status?: RefreshTokenGrpcStatus
  tokenFamily?: string
  tokenId?: string
  token_family?: string
  token_id?: string
}

type UserGrpcService = {
  getUser(request: { userId?: string; user_id?: string }): Observable<UserGrpcResponse>
  createPasswordUser(request: {
    email?: string
    password?: string
    displayName?: string
    display_name?: string
  }): Observable<CreatePasswordUserGrpcResponse>
  authenticateUser(request: {
    email?: string
    password?: string
  }): Observable<AuthenticateUserGrpcResponse>
  registerRefreshToken(request: {
    expiresAt?: string
    expires_at?: string
    tokenFamily?: string
    token_family?: string
    tokenHash?: string
    token_hash?: string
    userId?: string
    user_id?: string
  }): Observable<RefreshTokenGrpcResponse>
  revokeRefreshToken(request: {
    revokedReason?: string
    revoked_reason?: string
    tokenHash?: string
    token_hash?: string
  }): Observable<RefreshTokenGrpcResponse>
  rotateRefreshToken(request: {
    expiresAt?: string
    expires_at?: string
    nextTokenHash?: string
    next_token_hash?: string
    revokedReason?: string
    revoked_reason?: string
    tokenFamily?: string
    token_family?: string
    tokenHash?: string
    token_hash?: string
    userId?: string
    user_id?: string
  }): Observable<RefreshTokenGrpcResponse>
}

@Injectable()
export class UserClientService implements OnModuleInit {
  private userService!: UserGrpcService

  constructor(@Inject('USER_PACKAGE') private readonly client: ClientGrpc) {}

  onModuleInit() {
    this.userService = this.client.getService<UserGrpcService>('UserService')
  }

  async getUser(userId: string): Promise<GatewayUser> {
    const user = await firstValueFrom(this.userService.getUser({ userId, user_id: userId }))

    return this.toGatewayUser(user)
  }

  async createPasswordUser(
    email: string,
    password: string,
    displayName: string,
  ): Promise<GatewayUser> {
    const response = await firstValueFrom(
      this.userService.createPasswordUser({
        displayName,
        display_name: displayName,
        email,
        password,
      }),
    )

    if (!response.user) {
      throw new Error('User service returned an empty signup response')
    }

    return this.toGatewayUser(response.user)
  }

  async authenticateUser(email: string, password: string): Promise<GatewayUser> {
    const response = await firstValueFrom(
      this.userService.authenticateUser({
        email,
        password,
      }),
    )

    if (!response.user) {
      throw new Error('User service returned an empty authentication response')
    }

    return this.toGatewayUser(response.user)
  }

  async registerRefreshToken(input: {
    expiresAt: Date
    tokenFamily: string
    tokenHash: string
    userId: string
  }): Promise<RefreshTokenResult> {
    const response = await firstValueFrom(
      this.userService.registerRefreshToken({
        expiresAt: input.expiresAt.toISOString(),
        expires_at: input.expiresAt.toISOString(),
        tokenFamily: input.tokenFamily,
        token_family: input.tokenFamily,
        tokenHash: input.tokenHash,
        token_hash: input.tokenHash,
        userId: input.userId,
        user_id: input.userId,
      }),
    )

    return this.toRefreshTokenResult(response)
  }

  async rotateRefreshToken(input: {
    expiresAt: Date
    nextTokenHash: string
    tokenFamily: string
    tokenHash: string
    userId: string
  }): Promise<RefreshTokenResult> {
    const response = await firstValueFrom(
      this.userService.rotateRefreshToken({
        expiresAt: input.expiresAt.toISOString(),
        expires_at: input.expiresAt.toISOString(),
        nextTokenHash: input.nextTokenHash,
        next_token_hash: input.nextTokenHash,
        revokedReason: 'rotated',
        revoked_reason: 'rotated',
        tokenFamily: input.tokenFamily,
        token_family: input.tokenFamily,
        tokenHash: input.tokenHash,
        token_hash: input.tokenHash,
        userId: input.userId,
        user_id: input.userId,
      }),
    )

    return this.toRefreshTokenResult(response)
  }

  async revokeRefreshToken(tokenHash: string): Promise<RefreshTokenResult> {
    const response = await firstValueFrom(
      this.userService.revokeRefreshToken({
        revokedReason: 'logout',
        revoked_reason: 'logout',
        tokenHash,
        token_hash: tokenHash,
      }),
    )

    return this.toRefreshTokenResult(response)
  }

  private toGatewayUser(user: UserGrpcResponse): GatewayUser {
    return {
      id: user.id,
      email: user.email,
      displayName: user.displayName ?? user.display_name ?? '',
      role: user.role,
    }
  }

  private toRefreshTokenResult(response: RefreshTokenGrpcResponse): RefreshTokenResult {
    return {
      status: response.status ?? 'INVALID',
      tokenFamily: response.tokenFamily ?? response.token_family ?? '',
      tokenId: response.tokenId ?? response.token_id ?? '',
    }
  }
}
