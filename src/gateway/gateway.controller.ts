import { Controller } from '@nestjs/common'
import { GrpcMethod } from '@nestjs/microservices'

import { UserClientService } from '../user-client/user-client.service'

type GetCurrentUserRequest = {
  accessToken?: string
  access_token?: string
}

type UserResponse = {
  id: string
  email: string
  display_name: string
  role: string
}

@Controller()
export class GatewayController {
  constructor(private readonly userClient: UserClientService) {}

  @GrpcMethod('GatewayService', 'GetCurrentUser')
  async getCurrentUser(request: GetCurrentUserRequest): Promise<UserResponse> {
    const accessToken = request.accessToken ?? request.access_token ?? ''
    const userId = this.resolveUserIdFromToken(accessToken)
    const user = await this.userClient.getUser(userId)

    return {
      id: user.id,
      email: user.email,
      display_name: user.displayName,
      role: user.role,
    }
  }

  private resolveUserIdFromToken(accessToken: string) {
    return accessToken || 'demo-user'
  }
}
