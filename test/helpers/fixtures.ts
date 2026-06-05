import { GatewayUser } from '../../src/user-client/user-client.service'

export type UserGrpcResponseFixture = {
  id: string
  email: string
  displayName?: string
  display_name?: string
  role: string
}

export function createGatewayUser(overrides: Partial<GatewayUser> = {}): GatewayUser {
  return {
    id: 'user-id',
    email: 'user@example.com',
    displayName: 'User',
    role: 'USER',
    ...overrides,
  }
}

export function createUserGrpcResponse(
  overrides: Partial<UserGrpcResponseFixture> = {},
): UserGrpcResponseFixture {
  return {
    id: 'user-id',
    email: 'user@example.com',
    display_name: 'User',
    role: 'USER',
    ...overrides,
  }
}
