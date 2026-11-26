import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { Response } from 'express';
import { UuidParam } from '../../common/http/uuid-param.js';
import type { Page } from '../../common/pagination/pagination.js';
import { type AuthContext, CurrentAuth } from '../auth/auth.decorators.js';
import {
  CreateTastingLogDto,
  ListTastingLogsQueryDto,
  UpdateTastingLogDto,
} from './dto/tasting-log.dto.js';
import {
  type TastingLogDetail,
  TastingLogsService,
} from './tasting-logs.service.js';

/**
 * 저장 후 피드백(업적·레벨·이벤트). 판정은 Phase 3.5에서 연결하며 그 전까지는 빈 값이다.
 * 응답 구조는 docs/03-api.md §2.6과 같게 유지해 클라이언트가 미리 대응할 수 있게 한다.
 */
export interface SaveFeedback {
  events: { type: string; message: string; achievementCode?: string }[];
  primary: SaveFeedback['events'][number] | null;
  level: { before: number; after: number; leveledUp: boolean } | null;
}

const EMPTY_FEEDBACK: SaveFeedback = { events: [], primary: null, level: null };

export interface SaveResponse {
  tastingLog: TastingLogDetail;
  feedback: SaveFeedback;
}

@ApiTags('tasting-logs')
@ApiCookieAuth()
@Controller('tasting-logs')
export class TastingLogsController {
  constructor(private readonly tastingLogs: TastingLogsService) {}

  @Get()
  @ApiOperation({ summary: '내 평가 목록 (최신순)' })
  list(
    @CurrentAuth() auth: AuthContext,
    @Query() query: ListTastingLogsQueryDto,
  ): Promise<Page<TastingLogDetail>> {
    return this.tastingLogs.list(auth.userId, query);
  }

  @Post()
  @UseGuards(ThrottlerGuard)
  @ApiOperation({
    summary: '평가 작성 (멱등)',
    description:
      '같은 clientRequestId로 다시 보내면 새로 만들지 않고 기존 평가를 200으로 돌려준다.',
  })
  async create(
    @CurrentAuth() auth: AuthContext,
    @Body() body: CreateTastingLogDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<SaveResponse> {
    const { tastingLog, created } = await this.tastingLogs.create(
      auth.userId,
      body,
    );
    res.status(created ? HttpStatus.CREATED : HttpStatus.OK);
    return { tastingLog, feedback: EMPTY_FEEDBACK };
  }

  @Get(':id')
  @ApiOperation({ summary: '평가 상세' })
  get(
    @CurrentAuth() auth: AuthContext,
    @Param('id', UuidParam) id: string,
  ): Promise<TastingLogDetail> {
    return this.tastingLogs.get(auth.userId, id);
  }

  @Patch(':id')
  @ApiOperation({
    summary: '평가 수정',
    description:
      '보낸 필드만 바꾼다. null은 선택 항목 지우기, attributes는 전체 교체(빈 배열 = 제거).',
  })
  async update(
    @CurrentAuth() auth: AuthContext,
    @Param('id', UuidParam) id: string,
    @Body() body: UpdateTastingLogDto,
  ): Promise<SaveResponse> {
    return {
      tastingLog: await this.tastingLogs.update(auth.userId, id, body),
      feedback: EMPTY_FEEDBACK,
    };
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: '평가 삭제' })
  remove(
    @CurrentAuth() auth: AuthContext,
    @Param('id', UuidParam) id: string,
  ): Promise<void> {
    return this.tastingLogs.remove(auth.userId, id);
  }
}
