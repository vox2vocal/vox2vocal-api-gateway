import { ClientGrpc } from '@nestjs/microservices'
import { of, throwError } from 'rxjs'

import { UserClientService } from '../../../src/user-client/user-client.service'
import { createUserGrpcResponse } from '../../helpers/fixtures'

describe('UserClientService 테스트', () => {
  let service: UserClientService
  let clientGrpc: jest.Mocked<Pick<ClientGrpc, 'getService'>>
  let userGrpcService: {
    getUser: jest.Mock
    createPasswordUser: jest.Mock
    authenticateUser: jest.Mock
    registerRefreshToken: jest.Mock
    revokeRefreshToken: jest.Mock
    rotateRefreshToken: jest.Mock
  }

  beforeEach(() => {
    userGrpcService = {
      getUser: jest.fn(),
      createPasswordUser: jest.fn(),
      authenticateUser: jest.fn(),
      registerRefreshToken: jest.fn(),
      revokeRefreshToken: jest.fn(),
      rotateRefreshToken: jest.fn(),
    }
    clientGrpc = {
      getService: jest.fn().mockReturnValue(userGrpcService),
    }

    service = new UserClientService(clientGrpc as unknown as ClientGrpc)
    service.onModuleInit()
  })

  it('모듈 초기화 시 UserService gRPC stub을 로드한다', () => {
    expect(clientGrpc.getService).toHaveBeenCalledWith('UserService')
  })

  it('getUser를 downstream user_id 요청과 display_name 응답으로 매핑한다', async () => {
    userGrpcService.getUser.mockReturnValue(
      of(createUserGrpcResponse({ display_name: 'Snake User' })),
    )

    await expect(service.getUser('user-id')).resolves.toEqual({
      id: 'user-id',
      email: 'user@example.com',
      displayName: 'Snake User',
      role: 'USER',
    })
    expect(userGrpcService.getUser).toHaveBeenCalledWith({ userId: 'user-id', user_id: 'user-id' })
  })

  it('downstream camelCase displayName 응답을 허용한다', async () => {
    userGrpcService.getUser.mockReturnValue(
      of(
        createUserGrpcResponse({
          displayName: 'Camel User',
          display_name: undefined,
        }),
      ),
    )

    await expect(service.getUser('user-id')).resolves.toEqual({
      id: 'user-id',
      email: 'user@example.com',
      displayName: 'Camel User',
      role: 'USER',
    })
  })

  it('authenticateUser를 downstream email/password 요청으로 매핑한다', async () => {
    userGrpcService.authenticateUser.mockReturnValue(
      of({
        user: createUserGrpcResponse(),
      }),
    )

    await expect(service.authenticateUser('user@example.com', 'password')).resolves.toEqual({
      id: 'user-id',
      email: 'user@example.com',
      displayName: 'User',
      role: 'USER',
    })
    expect(userGrpcService.authenticateUser).toHaveBeenCalledWith({
      email: 'user@example.com',
      password: 'password',
    })
  })

  it('createPasswordUser를 downstream email/password/display_name 요청으로 매핑한다', async () => {
    userGrpcService.createPasswordUser.mockReturnValue(
      of({
        user: createUserGrpcResponse(),
      }),
    )

    await expect(
      service.createPasswordUser('user@example.com', 'password123', 'User'),
    ).resolves.toEqual({
      id: 'user-id',
      email: 'user@example.com',
      displayName: 'User',
      role: 'USER',
    })
    expect(userGrpcService.createPasswordUser).toHaveBeenCalledWith({
      displayName: 'User',
      display_name: 'User',
      email: 'user@example.com',
      password: 'password123',
    })
  })

  it('회원 가입 응답에 user wrapper가 없으면 명시적인 오류를 던진다', async () => {
    userGrpcService.createPasswordUser.mockReturnValue(of({}))

    await expect(
      service.createPasswordUser('user@example.com', 'password123', 'User'),
    ).rejects.toThrow('User service returned an empty signup response')
  })

  it('인증 응답에 user wrapper가 없으면 명시적인 오류를 던진다', async () => {
    userGrpcService.authenticateUser.mockReturnValue(of({}))

    await expect(service.authenticateUser('user@example.com', 'password')).rejects.toThrow(
      'User service returned an empty authentication response',
    )
  })

  it('downstream Observable 오류를 전파한다', async () => {
    userGrpcService.getUser.mockReturnValue(throwError(() => new Error('downstream unavailable')))

    await expect(service.getUser('user-id')).rejects.toThrow('downstream unavailable')
  })

  it('registerRefreshToken을 downstream snake_case/camelCase user id 요청으로 매핑한다', async () => {
    userGrpcService.registerRefreshToken.mockReturnValue(
      of({
        status: 'OK',
        token_family: 'family-id',
        token_id: 'token-row-id',
      }),
    )

    await expect(
      service.registerRefreshToken({
        expiresAt: new Date('2026-06-17T00:00:00.000Z'),
        tokenFamily: 'family-id',
        tokenHash: 'hmac-hash',
        userId: 'user-id',
      }),
    ).resolves.toEqual({
      status: 'OK',
      tokenFamily: 'family-id',
      tokenId: 'token-row-id',
    })
    expect(userGrpcService.registerRefreshToken).toHaveBeenCalledWith({
      expiresAt: '2026-06-17T00:00:00.000Z',
      expires_at: '2026-06-17T00:00:00.000Z',
      tokenFamily: 'family-id',
      token_family: 'family-id',
      tokenHash: 'hmac-hash',
      token_hash: 'hmac-hash',
      userId: 'user-id',
      user_id: 'user-id',
    })
  })

  it('rotateRefreshToken을 downstream snake_case/camelCase user id 요청으로 매핑한다', async () => {
    userGrpcService.rotateRefreshToken.mockReturnValue(
      of({
        status: 'TOKEN_REUSE_DETECTED',
        token_family: 'family-id',
        token_id: 'token-row-id',
      }),
    )

    await expect(
      service.rotateRefreshToken({
        expiresAt: new Date('2026-06-17T00:00:00.000Z'),
        nextTokenHash: 'next-hash',
        tokenFamily: 'family-id',
        tokenHash: 'old-hash',
        userId: 'user-id',
      }),
    ).resolves.toEqual({
      status: 'TOKEN_REUSE_DETECTED',
      tokenFamily: 'family-id',
      tokenId: 'token-row-id',
    })
    expect(userGrpcService.rotateRefreshToken).toHaveBeenCalledWith({
      expiresAt: '2026-06-17T00:00:00.000Z',
      expires_at: '2026-06-17T00:00:00.000Z',
      nextTokenHash: 'next-hash',
      next_token_hash: 'next-hash',
      revokedReason: 'rotated',
      revoked_reason: 'rotated',
      tokenFamily: 'family-id',
      token_family: 'family-id',
      tokenHash: 'old-hash',
      token_hash: 'old-hash',
      userId: 'user-id',
      user_id: 'user-id',
    })
  })

  it('revokeRefreshToken을 downstream snake_case 요청으로 매핑한다', async () => {
    userGrpcService.revokeRefreshToken.mockReturnValue(
      of({
        status: 'OK',
        token_family: 'family-id',
        token_id: 'token-row-id',
      }),
    )

    await service.revokeRefreshToken('hmac-hash')

    expect(userGrpcService.revokeRefreshToken).toHaveBeenCalledWith({
      revokedReason: 'logout',
      revoked_reason: 'logout',
      tokenHash: 'hmac-hash',
      token_hash: 'hmac-hash',
    })
  })
})
