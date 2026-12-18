import { HttpStatus, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcrypt';
import { BusinessException } from '../common/exceptions/business.exception.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { LoginDto, LoginResultDto } from './dto/login.dto.js';

/** 登录响应在既有 LoginResultDto 基础上额外带权限码集合（不改 DTO 文件） */
type LoginResponse = LoginResultDto & {
  user: LoginResultDto['user'] & { permissions: string[] };
};

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  /** 登录：校验用户名密码与账号状态，签发带 token_version 的 JWT */
  async login(dto: LoginDto): Promise<LoginResponse> {
    const user = await this.prisma.sys_user.findFirst({
      where: { username: dto.username, deleted_at: null },
      select: {
        id: true,
        username: true,
        display_name: true,
        dept_name: true,
        supplier_id: true,
        supplier: { select: { code: true, name: true } },
        password_hash: true,
        status: true,
        token_version: true,
      },
    });

    // 不区分用户名不存在还是密码错误，避免被枚举账号
    let passwordOk = false;
    if (user) {
      try {
        passwordOk = await bcrypt.compare(dto.password, user.password_hash);
      } catch {
        passwordOk = false;
      }
    }
    if (!user || !passwordOk) {
      throw new BusinessException(
        'DATA1002',
        '用户名或密码错误',
        HttpStatus.UNAUTHORIZED,
      );
    }

    if (user.status !== 1) {
      throw new BusinessException(
        'DATA1003',
        '账号已停用',
        HttpStatus.FORBIDDEN,
      );
    }

    const roleRows = await this.prisma.sys_user_role.findMany({
      where: { user_id: user.id },
      select: {
        sys_role: {
          select: {
            code: true,
            sys_role_permission: {
              select: {
                sys_permission: { select: { code: true } },
              },
            },
          },
        },
      },
      orderBy: { role_id: 'asc' },
    });
    const roles: string[] = [];
    const permissionSet = new Set<string>();
    for (const row of roleRows) {
      roles.push(row.sys_role.code);
      for (const rolePermission of row.sys_role.sys_role_permission) {
        permissionSet.add(rolePermission.sys_permission.code);
      }
    }
    const permissions = [...permissionSet].sort();

    const token = await this.jwtService.signAsync({
      sub: user.id.toString(),
      username: user.username,
      tv: user.token_version,
    });

    return {
      token,
      user: {
        id: user.id.toString(),
        username: user.username,
        displayName: user.display_name,
        deptName: user.dept_name,
        roles,
        permissions,
        supplierId:
          user.supplier_id != null ? user.supplier_id.toString() : null,
        supplierName: user.supplier?.name ?? null,
      },
    };
  }
}
