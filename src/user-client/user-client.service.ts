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

type UserGrpcService = {
  getUser(request: { userId?: string; user_id?: string }): Observable<UserGrpcResponse>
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

    return {
      id: user.id,
      email: user.email,
      displayName: user.displayName ?? user.display_name ?? '',
      role: user.role,
    }
  }
}
