import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthService } from './auth.service.js';
import { LoginDto, LoginResultDto } from './dto/login.dto.js';
import { Public } from './public.decorator.js';

@ApiTags('M1 认证')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: '登录',
    description:
      '校验用户名密码，成功后返回 JWT 令牌（8 小时有效）与用户信息（含角色编码列表）。',
  })
  @ApiOkResponse({ description: '登录成功', type: LoginResultDto })
  login(@Body() dto: LoginDto): Promise<LoginResultDto> {
    return this.authService.login(dto);
  }
}
