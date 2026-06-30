import { Body, Controller, Get, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentGameCode, CurrentUserId } from '@common/decorators/current-user.decorator';
import { PrivacyService } from './privacy.service';
import { AuthorizeDto } from './dto/authorize.dto';
import { RevokeDto } from './dto/revoke.dto';

@ApiTags('Privacy')
@ApiBearerAuth('JWT')
@Controller('privacy')
export class PrivacyController {
  constructor(private readonly privacyService: PrivacyService) {}

  @Post('authorize')
  @ApiOperation({ summary: '隐私授权' })
  authorize(
    @CurrentUserId() userId: string,
    @CurrentGameCode() gameCode: string,
    @Body() dto: AuthorizeDto,
  ) {
    return this.privacyService.authorize(userId, gameCode, dto);
  }

  @Post('revoke')
  @ApiOperation({ summary: '撤销隐私授权' })
  revoke(
    @CurrentUserId() userId: string,
    @CurrentGameCode() gameCode: string,
    @Body() _dto: RevokeDto,
  ) {
    return this.privacyService.revoke(userId, gameCode);
  }

  @Get('status')
  @ApiOperation({ summary: '查询隐私授权状态' })
  getStatus(
    @CurrentUserId() userId: string,
    @CurrentGameCode() gameCode: string,
  ) {
    return this.privacyService.getStatus(userId, gameCode);
  }
}
