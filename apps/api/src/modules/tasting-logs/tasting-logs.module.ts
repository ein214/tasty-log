import { Module } from '@nestjs/common';
import { ProductsModule } from '../products/products.module.js';
import { TastingLogsController } from './tasting-logs.controller.js';
import { TastingLogsService } from './tasting-logs.service.js';

@Module({
  imports: [ProductsModule],
  controllers: [TastingLogsController],
  providers: [TastingLogsService],
})
export class TastingLogsModule {}
