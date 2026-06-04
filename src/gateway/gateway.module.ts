import { Module } from '@nestjs/common'

import { GatewayController } from './gateway.controller'
import { UserClientModule } from '../user-client/user-client.module'

@Module({
  imports: [UserClientModule],
  controllers: [GatewayController],
})
export class GatewayModule {}
