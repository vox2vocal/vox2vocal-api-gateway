export type TokenType = 'access' | 'refresh'

export type TokenUser = {
  id: string
  email: string
  role: string
}

export type AuthTokens = {
  accessToken: string
  refreshToken: string
  expiresIn: number
  refreshExpiresIn: number
}

export type AccessTokenPayload = {
  sub: string
  email: string
  role: string
  type: 'access'
}

export type RefreshTokenPayload = {
  familyId: string
  jti: string
  sub: string
  type: 'refresh'
}

export type AuthTokenPayload = AccessTokenPayload | RefreshTokenPayload
