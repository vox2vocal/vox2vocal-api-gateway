import { Injectable, UnauthorizedException } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { JwtService } from '@nestjs/jwt'

import { AuthTokenPayload, AuthTokens, TokenType, TokenUser } from './token.types'

@Injectable()
export class TokenService {
  private readonly accessTokenTtlSeconds = 15 * 60
  private readonly refreshTokenTtlSeconds = 7 * 24 * 60 * 60

  constructor(
    private readonly configService: ConfigService,
    private readonly jwtService: JwtService,
  ) {}

  async issueTokens(user: TokenUser): Promise<AuthTokens> {
    const accessToken = await this.signToken(user, 'access', this.accessTokenTtlSeconds)
    const refreshToken = await this.signToken(user, 'refresh', this.refreshTokenTtlSeconds)

    return {
      accessToken,
      refreshToken,
      expiresIn: this.accessTokenTtlSeconds,
    }
  }

  async verifyAccessToken(accessToken: string): Promise<AuthTokenPayload> {
    const payload = await this.verifyToken(accessToken, this.getAccessTokenSecret())

    if (payload.type !== 'access') {
      throw new UnauthorizedException('Invalid access token')
    }

    return payload
  }

  async verifyRefreshToken(refreshToken: string): Promise<AuthTokenPayload> {
    const payload = await this.verifyToken(refreshToken, this.getRefreshTokenSecret())

    if (payload.type !== 'refresh') {
      throw new UnauthorizedException('Invalid refresh token')
    }

    return payload
  }

  private async signToken(user: TokenUser, type: TokenType, expiresIn: number): Promise<string> {
    return this.jwtService.signAsync(
      {
        sub: user.id,
        email: user.email,
        role: user.role,
        type,
      },
      {
        secret: type === 'access' ? this.getAccessTokenSecret() : this.getRefreshTokenSecret(),
        expiresIn,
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
}
