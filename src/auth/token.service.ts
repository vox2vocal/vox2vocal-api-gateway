import { Injectable, UnauthorizedException } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { JwtService } from '@nestjs/jwt'
import { createHmac, randomUUID } from 'node:crypto'

import {
  AccessTokenPayload,
  AuthTokenPayload,
  AuthTokens,
  RefreshTokenPayload,
  TokenUser,
} from './token.types'

@Injectable()
export class TokenService {
  private readonly accessTokenTtlSeconds = 15 * 60
  private readonly refreshTokenTtlSeconds = 7 * 24 * 60 * 60

  constructor(
    private readonly configService: ConfigService,
    private readonly jwtService: JwtService,
  ) {}

  async issueTokens(user: TokenUser, refreshFamilyId: string = randomUUID()): Promise<AuthTokens> {
    const accessToken = await this.signAccessToken(user)
    const refreshToken = await this.signRefreshToken(user.id, refreshFamilyId)

    return {
      accessToken,
      refreshToken,
      expiresIn: this.accessTokenTtlSeconds,
      refreshExpiresIn: this.refreshTokenTtlSeconds,
    }
  }

  async verifyAccessToken(accessToken: string): Promise<AccessTokenPayload> {
    const payload = await this.verifyToken(accessToken, this.getAccessTokenSecret())

    if (payload.type !== 'access') {
      throw new UnauthorizedException('Invalid access token')
    }

    return payload as AccessTokenPayload
  }

  async verifyRefreshToken(refreshToken: string): Promise<RefreshTokenPayload> {
    const payload = await this.verifyToken(refreshToken, this.getRefreshTokenSecret())

    if (payload.type !== 'refresh') {
      throw new UnauthorizedException('Invalid refresh token')
    }

    return payload as RefreshTokenPayload
  }

  hashRefreshToken(refreshToken: string): string {
    return createHmac('sha256', this.getRefreshTokenHashSecret()).update(refreshToken).digest('hex')
  }

  getRefreshTokenExpiresAt(now = new Date()): Date {
    return new Date(now.getTime() + this.refreshTokenTtlSeconds * 1000)
  }

  private async signAccessToken(user: TokenUser): Promise<string> {
    return this.jwtService.signAsync(
      {
        sub: user.id,
        email: user.email,
        role: user.role,
        type: 'access',
      },
      {
        secret: this.getAccessTokenSecret(),
        expiresIn: this.accessTokenTtlSeconds,
      },
    )
  }

  private async signRefreshToken(userId: string, familyId: string): Promise<string> {
    return this.jwtService.signAsync(
      {
        familyId,
        jti: randomUUID(),
        sub: userId,
        type: 'refresh',
      },
      {
        secret: this.getRefreshTokenSecret(),
        expiresIn: this.refreshTokenTtlSeconds,
      },
    )
  }

  private async verifyToken(token: string, secret: string): Promise<AuthTokenPayload> {
    if (!token) {
      throw new UnauthorizedException('Missing token')
    }

    try {
      return await this.jwtService.verifyAsync<AuthTokenPayload>(token, {
        secret,
      })
    } catch {
      throw new UnauthorizedException('Invalid token')
    }
  }

  private getAccessTokenSecret(): string {
    return this.configService.get<string>('JWT_ACCESS_SECRET', 'dev-only-change-me-access-secret')
  }

  private getRefreshTokenSecret(): string {
    return this.configService.get<string>('JWT_REFRESH_SECRET', 'dev-only-change-me-refresh-secret')
  }

  private getRefreshTokenHashSecret(): string {
    return this.configService.get<string>(
      'REFRESH_TOKEN_HASH_SECRET',
      'dev-only-change-me-refresh-hash-secret',
    )
  }
}
