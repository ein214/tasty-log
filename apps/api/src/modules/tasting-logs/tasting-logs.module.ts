import { Module } from '@nestjs/common';
import { PhotosModule } from '../photos/photos.module.js';
import { ProductsModule } from '../products/products.module.js';
import { TastingLogsController } from './tasting-logs.controller.js';
import { TastingLogsService } from './tasting-logs.service.js';

@Module({
  imports: [ProductsModule, PhotosModule],
  controllers: [TastingLogsController],
  providers: [TastingLogsService],
})
export class TastingLogsModule {}
