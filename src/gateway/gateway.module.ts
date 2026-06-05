import { Module } from '@nestjs/common'

import { AuthModule } from '../auth/auth.module'
import { UserClientModule } from '../user-client/user-client.module'
import { GatewayController } from './gateway.controller'

@Module({
  imports: [AuthModule, UserClientModule],
  controllers: [GatewayController],
})
export class GatewayModule {}
