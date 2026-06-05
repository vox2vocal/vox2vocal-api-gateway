import { Controller } from '@nestjs/common'
import { GrpcMethod } from '@nestjs/microservices'

import { TokenService } from '../auth/token.service'
import { UserClientService } from '../user-client/user-client.service'

type LoginRequest = {
  email?: string
  password?: string
}

type SignUpRequest = {
  email?: string
  password?: string
  displayName?: string
  display_name?: string
}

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

type AuthTokenResponse = {
  access_token: string
  refresh_token: string
  expires_in: number
  user: UserResponse
}

@Controller()
export class GatewayController {
  constructor(
    private readonly userClient: UserClientService,
    private readonly tokenService: TokenService,
  ) {}

  @GrpcMethod('GatewayService', 'SignUp')
  async signUp(request: SignUpRequest): Promise<AuthTokenResponse> {
    const user = await this.userClient.createPasswordUser(
      request.email ?? '',
      request.password ?? '',
      request.displayName ?? request.display_name ?? '',
    )

    return this.issueAuthTokenResponse(user)
  }

  @GrpcMethod('GatewayService', 'Login')
  async login(request: LoginRequest): Promise<AuthTokenResponse> {
    const user = await this.userClient.authenticateUser(request.email ?? '', request.password ?? '')

    return this.issueAuthTokenResponse(user)
  }

  private async issueAuthTokenResponse(user: {
    id: string
    email: string
    displayName: string
    role: string
  }): Promise<AuthTokenResponse> {
    const tokens = await this.tokenService.issueTokens({
      id: user.id,
      email: user.email,
      role: user.role,
    })

    return {
      access_token: tokens.accessToken,
      refresh_token: tokens.refreshToken,
      expires_in: tokens.expiresIn,
      user: this.toUserResponse(user),
    }
  }

  @GrpcMethod('GatewayService', 'GetCurrentUser')
  async getCurrentUser(request: GetCurrentUserRequest): Promise<UserResponse> {
    const accessToken = request.accessToken ?? request.access_token ?? ''
    const payload = await this.tokenService.verifyAccessToken(accessToken)
    const user = await this.userClient.getUser(payload.sub)

    return this.toUserResponse(user)
  }

  private toUserResponse(user: {
    id: string
    email: string
    displayName: string
    role: string
  }): UserResponse {
    return {
      id: user.id,
      email: user.email,
      display_name: user.displayName,
      role: user.role,
    }
  }
}
