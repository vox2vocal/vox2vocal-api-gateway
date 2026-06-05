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
}

@Injectable()
export class UserClientService implements OnModuleInit {
  private userService!: UserGrpcService

  constructor(@Inject('USER_PACKAGE') private readonly client: ClientGrpc) {}

  onModuleInit() {
    this.userService = this.client.getService<UserGrpcService>('UserService')
  }

  async getUser(userId: string): Promise<GatewayUser> {
    const user = await firstValueFrom(this.userService.getUser({ user_id: userId }))

    return this.toGatewayUser(user)
  }

  async createPasswordUser(
    email: string,
    password: string,
    displayName: string,
  ): Promise<GatewayUser> {
    const response = await firstValueFrom(
      this.userService.createPasswordUser({
        email,
        password,
        display_name: displayName,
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

  private toGatewayUser(user: UserGrpcResponse): GatewayUser {
    return {
      id: user.id,
      email: user.email,
      displayName: user.displayName ?? user.display_name ?? '',
      role: user.role,
    }
  }
}
