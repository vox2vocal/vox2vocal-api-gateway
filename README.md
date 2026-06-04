# Vox2Vocal API Gateway

내부 API Gateway 서버입니다.

## 역할

- BFF에서 들어오는 gRPC 요청 처리
- 인증/권한 context 해석
- 내부 도메인 서비스 orchestration
- `user-service`를 gRPC로 호출

## 포트

- HTTP health: `3001`
- gRPC: `50050`

## 실행

```bash
npm install
npm run start:dev
```
