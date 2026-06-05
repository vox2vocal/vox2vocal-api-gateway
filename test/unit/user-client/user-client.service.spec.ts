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
  }

  beforeEach(() => {
    userGrpcService = {
      getUser: jest.fn(),
      createPasswordUser: jest.fn(),
      authenticateUser: jest.fn(),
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
    expect(userGrpcService.getUser).toHaveBeenCalledWith({ user_id: 'user-id' })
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
      email: 'user@example.com',
      password: 'password123',
      display_name: 'User',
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
})
