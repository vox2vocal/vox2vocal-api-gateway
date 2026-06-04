import { Module } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'

import { GatewayModule } from './gateway/gateway.module'
import { HealthModule } from './health/health.module'
import { UserClientModule } from './user-client/user-client.module'

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    UserClientModule,
    GatewayModule,
    HealthModule,
  ],
})
export class AppModule {}
