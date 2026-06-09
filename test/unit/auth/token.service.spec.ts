import { UnauthorizedException } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { JwtService } from '@nestjs/jwt'

import { TokenService } from '../../../src/auth/token.service'
import { createGatewayUser } from '../../helpers/fixtures'

function createConfigService(values: Record<string, string> = {}) {
  return {
    get: jest.fn((key: string, defaultValue: string) => values[key] ?? defaultValue),
  } as unknown as ConfigService
}

function createTokenService(values: Record<string, string> = {}) {
  return new TokenService(createConfigService(values), new JwtService())
}

describe('TokenService 테스트', () => {
  it('사용자에게 access token과 refresh token을 발급한다', async () => {
    const tokenService = createTokenService({
      JWT_ACCESS_SECRET: 'test-access-secret',
      JWT_REFRESH_SECRET: 'test-refresh-secret',
    })
    const tokens = await tokenService.issueTokens(createGatewayUser())

    expect(tokens.accessToken).toEqual(expect.any(String))
    expect(tokens.refreshToken).toEqual(expect.any(String))
    expect(tokens.accessToken).not.toEqual(tokens.refreshToken)
    expect(tokens.expiresIn).toBe(900)
    expect(tokens.refreshExpiresIn).toBe(604800)
  })

  it('access token을 검증하고 payload를 반환한다', async () => {
    const tokenService = createTokenService({
      JWT_ACCESS_SECRET: 'test-access-secret',
      JWT_REFRESH_SECRET: 'test-refresh-secret',
    })
    const tokens = await tokenService.issueTokens(createGatewayUser())

    await expect(tokenService.verifyAccessToken(tokens.accessToken)).resolves.toMatchObject({
      sub: 'user-id',
      email: 'user@example.com',
      role: 'USER',
      type: 'access',
    })
  })

  it('refresh token을 검증하고 payload를 반환한다', async () => {
    const tokenService = createTokenService({
      JWT_ACCESS_SECRET: 'test-access-secret',
      JWT_REFRESH_SECRET: 'test-refresh-secret',
    })
    const tokens = await tokenService.issueTokens(createGatewayUser())

    await expect(tokenService.verifyRefreshToken(tokens.refreshToken)).resolves.toMatchObject({
      familyId: expect.any(String),
      jti: expect.any(String),
      sub: 'user-id',
      type: 'refresh',
    })
  })

  it('refresh token HMAC hash를 안정적으로 생성한다', async () => {
    const tokenService = createTokenService({
      REFRESH_TOKEN_HASH_SECRET: 'hash-secret',
    })

    expect(tokenService.hashRefreshToken('refresh-token')).toBe(
      tokenService.hashRefreshToken('refresh-token'),
    )
    expect(tokenService.hashRefreshToken('refresh-token')).not.toBe('refresh-token')
  })

  it('기존 refresh family id로 새 token pair를 발급한다', async () => {
    const tokenService = createTokenService({
      JWT_ACCESS_SECRET: 'test-access-secret',
      JWT_REFRESH_SECRET: 'test-refresh-secret',
    })
    const tokens = await tokenService.issueTokens(createGatewayUser(), 'existing-family')

    await expect(tokenService.verifyRefreshToken(tokens.refreshToken)).resolves.toMatchObject({
      familyId: 'existing-family',
      type: 'refresh',
    })
  })

  it('access token이 필요한 경로에서 refresh token을 거부한다', async () => {
    const tokenService = createTokenService({
      JWT_ACCESS_SECRET: 'test-access-secret',
      JWT_REFRESH_SECRET: 'test-refresh-secret',
    })
    const tokens = await tokenService.issueTokens(createGatewayUser())

    await expect(tokenService.verifyAccessToken(tokens.refreshToken)).rejects.toThrow(
      UnauthorizedException,
    )
  })

  it('refresh token이 필요한 경로에서 access token을 거부한다', async () => {
    const tokenService = createTokenService({
      JWT_ACCESS_SECRET: 'test-access-secret',
      JWT_REFRESH_SECRET: 'test-refresh-secret',
    })
    const tokens = await tokenService.issueTokens(createGatewayUser())

    await expect(tokenService.verifyRefreshToken(tokens.accessToken)).rejects.toThrow(
      UnauthorizedException,
    )
  })

  it('누락되었거나 형식이 잘못된 token을 거부한다', async () => {
    const tokenService = createTokenService()

    await expect(tokenService.verifyAccessToken('')).rejects.toThrow(UnauthorizedException)
    await expect(tokenService.verifyAccessToken('not-a-token')).rejects.toThrow(
      UnauthorizedException,
    )
  })

  it('잘못된 secret으로 서명된 token을 거부한다', async () => {
    const issuer = createTokenService({
      JWT_ACCESS_SECRET: 'issuer-access-secret',
      JWT_REFRESH_SECRET: 'issuer-refresh-secret',
    })
    const verifier = createTokenService({
      JWT_ACCESS_SECRET: 'verifier-access-secret',
      JWT_REFRESH_SECRET: 'verifier-refresh-secret',
    })
    const tokens = await issuer.issueTokens(createGatewayUser())

    await expect(verifier.verifyAccessToken(tokens.accessToken)).rejects.toThrow(
      UnauthorizedException,
    )
  })

  it('JWT secret 환경값이 없으면 개발용 기본 secret을 사용한다', async () => {
    const issuer = createTokenService()
    const verifier = createTokenService()
    const tokens = await issuer.issueTokens(createGatewayUser())

    await expect(verifier.verifyAccessToken(tokens.accessToken)).resolves.toMatchObject({
      sub: 'user-id',
      type: 'access',
    })
  })
})
