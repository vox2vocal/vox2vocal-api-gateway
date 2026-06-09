import { readFileSync } from 'fs'
import { join } from 'path'

describe('gateway.proto contract 테스트', () => {
  const proto = readFileSync(join(process.cwd(), 'proto', 'gateway.proto'), 'utf8')

  it('예상한 inbound package와 service를 선언한다', () => {
    expect(proto).toContain('package gateway;')
    expect(proto).toContain('service GatewayService')
  })

  it('SignUp, Login, GetCurrentUser RPC를 선언한다', () => {
    expect(proto).toContain('rpc SignUp(SignUpRequest) returns (AuthTokenResponse);')
    expect(proto).toContain('rpc Login(LoginRequest) returns (AuthTokenResponse);')
    expect(proto).toContain(
      'rpc RefreshSession(RefreshSessionRequest) returns (AuthTokenResponse);',
    )
    expect(proto).toContain('rpc Logout(LogoutRequest) returns (LogoutResponse);')
    expect(proto).toContain('rpc GetCurrentUser(GetCurrentUserRequest) returns (UserResponse);')
  })

  it('회원 가입, 로그인, 현재 사용자, token, 사용자 응답 필드를 선언한다', () => {
    expect(proto).toContain('string email = 1;')
    expect(proto).toContain('string password = 2;')
    expect(proto).toContain('string display_name = 3;')
    expect(proto).toContain('string access_token = 1;')
    expect(proto).toContain('string refresh_token = 2;')
    expect(proto).toContain('int32 expires_in = 3;')
    expect(proto).toContain('UserResponse user = 4;')
    expect(proto).toContain('int32 refresh_expires_in = 5;')
  })
})
