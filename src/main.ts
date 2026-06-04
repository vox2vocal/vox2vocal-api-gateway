import { ConfigService } from '@nestjs/config'
import { NestFactory } from '@nestjs/core'
import { MicroserviceOptions, Transport } from '@nestjs/microservices'
import { join } from 'node:path'

import { AppModule } from './app.module'

async function bootstrap() {
  const app = await NestFactory.create(AppModule)
  const configService = app.get(ConfigService)
  const httpPort = configService.get<number>('PORT', 3001)
  const grpcUrl = configService.get<string>('GRPC_URL', '0.0.0.0:50050')

  app.connectMicroservice<MicroserviceOptions>({
    transport: Transport.GRPC,
    options: {
      package: 'gateway',
      protoPath: join(process.cwd(), 'proto/gateway.proto'),
      url: grpcUrl,
    },
  })

  await app.startAllMicroservices()
  await app.listen(httpPort)
}

void bootstrap()
