import { TokenService } from '../../../src/auth/token.service'
import { GatewayController } from '../../../src/gateway/gateway.controller'
import { UserClientService } from '../../../src/user-client/user-client.service'
import { createGatewayUser } from '../../helpers/fixtures'

describe('GatewayController 테스트', () => {
  let controller: GatewayController
  let userClient: jest.Mocked<
    Pick<UserClientService, 'authenticateUser' | 'createPasswordUser' | 'getUser'>
  >
  let tokenService: jest.Mocked<Pick<TokenService, 'issueTokens' | 'verifyAccessToken'>>

  beforeEach(() => {
    userClient = {
      authenticateUser: jest.fn(),
      createPasswordUser: jest.fn(),
      getUser: jest.fn(),
    }
    tokenService = {
      issueTokens: jest.fn(),
      verifyAccessToken: jest.fn(),
    }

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
  })

  it('회원 가입 누락 필드는 빈 문자열로 전달한다', async () => {
    userClient.createPasswordUser.mockResolvedValue(createGatewayUser())
    tokenService.issueTokens.mockResolvedValue({
      accessToken: 'access-token',
      refreshToken: 'refresh-token',
      expiresIn: 900,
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
})
