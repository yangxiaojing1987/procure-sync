import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

/** 登录入参 */
export class LoginDto {
  @ApiProperty({ description: '用户名', example: 'admin' })
  @IsString({ message: '用户名必须是字符串' })
  @IsNotEmpty({ message: '请输入用户名' })
  username!: string;

  @ApiProperty({ description: '密码', example: '123456' })
  @IsString({ message: '密码必须是字符串' })
  @IsNotEmpty({ message: '请输入密码' })
  password!: string;
}

/** 登录返回的用户信息 */
export class LoginUserDto {
  @ApiProperty({ description: '用户主键（字符串形式）', example: '1' })
  id!: string;

  @ApiProperty({ description: '用户名', example: 'admin' })
  username!: string;

  @ApiProperty({ description: '显示姓名', example: '系统管理员' })
  displayName!: string;

  @ApiProperty({
    description: '部门名称，可为空',
    example: '信息部',
    nullable: true,
  })
  deptName!: string | null;

  @ApiProperty({
    description: '绑定的供应商主键（字符串形式）；仅供应商账号有值，非供应商账号为 null',
    example: '2',
    nullable: true,
  })
  supplierId!: string | null;

  @ApiProperty({
    description: '绑定的供应商名称；仅供应商账号有值，非供应商账号为 null',
    example: '北京云启科技有限公司',
    nullable: true,
  })
  supplierName!: string | null;

  @ApiProperty({
    description: '角色编码列表',
    example: ['ADMIN'],
    type: [String],
  })
  roles!: string[];
}

/** 登录响应 */
export class LoginResultDto {
  @ApiProperty({ description: 'JWT 令牌' })
  token!: string;

  @ApiProperty({ description: '当前登录用户', type: LoginUserDto })
  user!: LoginUserDto;
}
