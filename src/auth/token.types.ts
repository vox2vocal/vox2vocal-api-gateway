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
}

export type AuthTokenPayload = {
  sub: string
  email: string
  role: string
  type: TokenType
}
