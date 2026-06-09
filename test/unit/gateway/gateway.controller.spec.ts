import { TokenService } from '../../../src/auth/token.service'
import { GatewayController } from '../../../src/gateway/gateway.controller'
import { UserClientService } from '../../../src/user-client/user-client.service'
import { createGatewayUser } from '../../helpers/fixtures'

describe('GatewayController 테스트', () => {
  let controller: GatewayController
  let userClient: jest.Mocked<
    Pick<
      UserClientService,
      | 'authenticateUser'
      | 'createPasswordUser'
      | 'getUser'
      | 'registerRefreshToken'
      | 'revokeRefreshToken'
      | 'rotateRefreshToken'
    >
  >
  let tokenService: jest.Mocked<
    Pick<
      TokenService,
      | 'getRefreshTokenExpiresAt'
      | 'hashRefreshToken'
      | 'issueTokens'
      | 'verifyAccessToken'
      | 'verifyRefreshToken'
    >
  >

  beforeEach(() => {
    userClient = {
      authenticateUser: jest.fn(),
      createPasswordUser: jest.fn(),
      getUser: jest.fn(),
      registerRefreshToken: jest.fn(),
      revokeRefreshToken: jest.fn(),
      rotateRefreshToken: jest.fn(),
    }
    tokenService = {
      getRefreshTokenExpiresAt: jest.fn().mockReturnValue(new Date('2026-06-17T00:00:00.000Z')),
      hashRefreshToken: jest.fn((token: string) => `hash:${token}`),
      issueTokens: jest.fn(),
      verifyAccessToken: jest.fn(),
      verifyRefreshToken: jest.fn().mockResolvedValue({
        familyId: 'family-id',
        jti: 'refresh-id',
        sub: 'user-id',
        type: 'refresh',
      }),
    }
    userClient.registerRefreshToken.mockResolvedValue({
      status: 'OK',
      tokenFamily: 'family-id',
      tokenId: 'refresh-token-row-id',
    })

    controller = new GatewayController(
      userClient as unknown as UserClientService,
      tokenService as unknown as TokenService,
    )
  })

  it('회원 가입 후 발급된 token을 protobuf 응답 형태로 반환한다', async () => {
    const user = createGatewayUser()

    userClient.createPasswordUser.mockResolvedValue(user)
    tokenService.issueTokens.mockResolvedValue({
      accessToken: 'access-token',
      refreshToken: 'refresh-token',
      expiresIn: 900,
      refreshExpiresIn: 604800,
    })

    await expect(
      controller.signUp({
        email: 'user@example.com',
        password: 'password123',
        display_name: 'User',
      }),
    ).resolves.toEqual({
      access_token: 'access-token',
      refresh_token: 'refresh-token',
      expires_in: 900,
      refresh_expires_in: 604800,
      user: {
        id: 'user-id',
        email: 'user@example.com',
        display_name: 'User',
        role: 'USER',
      },
    })
    expect(userClient.createPasswordUser).toHaveBeenCalledWith(
      'user@example.com',
      'password123',
      'User',
    )
    expect(tokenService.issueTokens).toHaveBeenCalledWith({
      id: 'user-id',
      email: 'user@example.com',
      role: 'USER',
    })
    expect(userClient.registerRefreshToken).toHaveBeenCalledWith({
      expiresAt: new Date('2026-06-17T00:00:00.000Z'),
      tokenFamily: 'family-id',
      tokenHash: 'hash:refresh-token',
      userId: 'user-id',
    })
  })

  it('회원 가입 누락 필드는 빈 문자열로 전달한다', async () => {
    userClient.createPasswordUser.mockResolvedValue(createGatewayUser())
    tokenService.issueTokens.mockResolvedValue({
      accessToken: 'access-token',
      refreshToken: 'refresh-token',
      expiresIn: 900,
      refreshExpiresIn: 604800,
    })

    await controller.signUp({})

    expect(userClient.createPasswordUser).toHaveBeenCalledWith('', '', '')
  })

  it('사용자를 인증하고 발급된 token을 protobuf 응답 형태로 반환한다', async () => {
    const user = createGatewayUser()

    userClient.authenticateUser.mockResolvedValue(user)
    tokenService.issueTokens.mockResolvedValue({
      accessToken: 'access-token',
      refreshToken: 'refresh-token',
      expiresIn: 900,
      refreshExpiresIn: 604800,
    })

    await expect(
      controller.login({
        email: 'user@example.com',
        password: 'password',
      }),
    ).resolves.toEqual({
      access_token: 'access-token',
      refresh_token: 'refresh-token',
      expires_in: 900,
      refresh_expires_in: 604800,
      user: {
        id: 'user-id',
        email: 'user@example.com',
        display_name: 'User',
        role: 'USER',
      },
    })
    expect(userClient.authenticateUser).toHaveBeenCalledWith('user@example.com', 'password')
    expect(tokenService.issueTokens).toHaveBeenCalledWith({
      id: 'user-id',
      email: 'user@example.com',
      role: 'USER',
    })
  })

  it('누락된 로그인 필드는 빈 문자열로 전달한다', async () => {
    userClient.authenticateUser.mockResolvedValue(createGatewayUser())
    tokenService.issueTokens.mockResolvedValue({
      accessToken: 'access-token',
      refreshToken: 'refresh-token',
      expiresIn: 900,
      refreshExpiresIn: 604800,
    })

    await controller.login({})

    expect(userClient.authenticateUser).toHaveBeenCalledWith('', '')
  })

  it('user-service 정책을 재검증하지 않고 downstream 로그인 오류를 전파한다', async () => {
    userClient.authenticateUser.mockRejectedValue(new Error('downstream auth failure'))

    await expect(
      controller.login({
        email: 'user@example.com',
        password: 'wrong-password',
      }),
    ).rejects.toThrow('downstream auth failure')
    expect(tokenService.issueTokens).not.toHaveBeenCalled()
  })

  it('snake_case access token을 검증하고 token subject로 현재 사용자를 조회한다', async () => {
    tokenService.verifyAccessToken.mockResolvedValue({
      sub: 'user-id',
      email: 'user@example.com',
      role: 'USER',
      type: 'access',
    })
    userClient.getUser.mockResolvedValue(createGatewayUser())

    await expect(controller.getCurrentUser({ access_token: 'access-token' })).resolves.toEqual({
      id: 'user-id',
      email: 'user@example.com',
      display_name: 'User',
      role: 'USER',
    })
    expect(tokenService.verifyAccessToken).toHaveBeenCalledWith('access-token')
    expect(userClient.getUser).toHaveBeenCalledWith('user-id')
  })

  it('gRPC adapter 형태의 camelCase accessToken을 허용한다', async () => {
    tokenService.verifyAccessToken.mockResolvedValue({
      sub: 'camel-user-id',
      email: 'user@example.com',
      role: 'USER',
      type: 'access',
    })
    userClient.getUser.mockResolvedValue(createGatewayUser({ id: 'camel-user-id' }))

    await controller.getCurrentUser({ accessToken: 'camel-access-token' })

    expect(tokenService.verifyAccessToken).toHaveBeenCalledWith('camel-access-token')
    expect(userClient.getUser).toHaveBeenCalledWith('camel-user-id')
  })

  it('access token이 누락되어도 demo-user로 대체하지 않는다', async () => {
    tokenService.verifyAccessToken.mockRejectedValue(new Error('missing token'))

    await expect(controller.getCurrentUser({})).rejects.toThrow('missing token')
    expect(tokenService.verifyAccessToken).toHaveBeenCalledWith('')
    expect(userClient.getUser).not.toHaveBeenCalled()
  })

  it('refresh token을 회전하고 새 token 응답을 반환한다', async () => {
    userClient.getUser.mockResolvedValue(createGatewayUser())
    userClient.rotateRefreshToken.mockResolvedValue({
      status: 'OK',
      tokenFamily: 'family-id',
      tokenId: 'next-token-row-id',
    })
    tokenService.issueTokens.mockResolvedValue({
      accessToken: 'next-access-token',
      refreshToken: 'next-refresh-token',
      expiresIn: 900,
      refreshExpiresIn: 604800,
    })

    await expect(
      controller.refreshSession({ refresh_token: 'old-refresh-token' }),
    ).resolves.toEqual({
      access_token: 'next-access-token',
      expires_in: 900,
      refresh_expires_in: 604800,
      refresh_token: 'next-refresh-token',
      user: {
        display_name: 'User',
        email: 'user@example.com',
        id: 'user-id',
        role: 'USER',
      },
    })
    expect(userClient.rotateRefreshToken).toHaveBeenCalledWith({
      expiresAt: new Date('2026-06-17T00:00:00.000Z'),
      nextTokenHash: 'hash:next-refresh-token',
      tokenFamily: 'family-id',
      tokenHash: 'hash:old-refresh-token',
      userId: 'user-id',
    })
  })

  it('refresh token 재사용 감지 상태를 FORBIDDEN 오류로 매핑한다', async () => {
    userClient.getUser.mockResolvedValue(createGatewayUser())
    userClient.rotateRefreshToken.mockResolvedValue({
      status: 'TOKEN_REUSE_DETECTED',
      tokenFamily: 'family-id',
      tokenId: 'token-id',
    })
    tokenService.issueTokens.mockResolvedValue({
      accessToken: 'next-access-token',
      refreshToken: 'next-refresh-token',
      expiresIn: 900,
      refreshExpiresIn: 604800,
    })

    await expect(controller.refreshSession({ refresh_token: 'old-refresh-token' })).rejects.toThrow(
      'TOKEN_REUSE_DETECTED',
    )
  })

  it('logout은 refresh token hash를 revoke 요청으로 전달한다', async () => {
    userClient.revokeRefreshToken.mockResolvedValue({
      status: 'OK',
      tokenFamily: 'family-id',
      tokenId: 'token-id',
    })

    await expect(controller.logout({ refresh_token: 'refresh-token' })).resolves.toEqual({
      ok: true,
      status: 'OK',
    })
    expect(userClient.revokeRefreshToken).toHaveBeenCalledWith('hash:refresh-token')
  })
})
