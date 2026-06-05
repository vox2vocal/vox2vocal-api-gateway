# API Gateway Agent Index

`api-gateway`에서 테스트 코드를 작성하거나 수정하는 에이전트는 먼저 아래 가이드를 확인한다.

- [API Gateway Testing Guide](../docs/testing/api-gateway-testing-guide.md)

핵심 규칙:

- `GatewayController`는 user-service 호출, token 발급/검증, protobuf response mapping을 검증한다.
- `TokenService`는 실제 `JwtService`로 access/refresh token 발급, 검증, 실패 처리를 테스트한다.
- `UserClientService` unit test에서는 실제 user-service를 띄우지 않고 `ClientGrpc.getService()`가 반환하는 gRPC stub을 mock한다.
- inbound `gateway.proto`와 downstream `user.proto` contract를 분리해서 검증한다.
- gateway 테스트에서 user-service의 인증 정책, DB 조회, 계정 잠금 정책을 재검증하지 않는다.
- `PORT`, `GRPC_URL` 기본값은 현재 `main.ts` bootstrap 내부에 있으므로 ConfigModule 테스트만으로 검증하지 않는다.
- PowerShell에서는 `npm` 대신 `npm.cmd`를 사용한다.

검증 명령:

```bash
npm.cmd test -- --runInBand
npm.cmd run verify
```
