import { Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '@common/prisma/prisma.service';
import { throwBiz } from '@common/exceptions/business.exception';
import { ErrorCode } from '@common/response/api-response';
import { PaginatedResult, PaginationDto } from '@common/dto/pagination.dto';
import { AuditLogService } from './audit-log.service';
import {
  CreateAdminUserDto,
  UpdateAdminUserDto,
  ResetPasswordDto,
  CreateAdminRoleDto,
  UpdateAdminRoleDto,
} from './dto/admin-users.dto';

@Injectable()
export class AdminUsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
  ) {}

  async list(query: PaginationDto & { keyword?: string }) {
    const { page, pageSize, keyword } = query;
    const where: any = {};
    if (keyword) {
      where.OR = [
        { username: { contains: keyword } },
        { realName: { contains: keyword } },
        { email: { contains: keyword } },
        { phone: { contains: keyword } },
      ];
    }

    const [list, total] = await Promise.all([
      this.prisma.adminUser.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.adminUser.count({ where }),
    ]);

    return new PaginatedResult(
      list.map((u) => this.formatAdminUser(u)),
      total,
      page,
      pageSize,
    );
  }

  async create(dto: CreateAdminUserDto, operatorId: string, operatorName: string) {
    const existing = await this.prisma.adminUser.findUnique({
      where: { username: dto.username },
    });
    if (existing) throwBiz(ErrorCode.BAD_REQUEST, '用户名已存在');

    const admin = await this.prisma.adminUser.create({
      data: {
        adminId: randomUUID(),
        username: dto.username,
        password: bcrypt.hashSync(dto.password, 10),
        realName: dto.real_name,
        email: dto.email,
        phone: dto.phone,
        roles: dto.roles || [],
        status: 1,
      },
    });

    await this.auditLog.log(
      operatorId,
      operatorName,
      'create',
      'admin_user',
      admin.adminId,
      null,
      { username: admin.username, real_name: admin.realName, roles: admin.roles },
    );

    return this.formatAdminUser(admin);
  }

  async detail(id: string) {
    const admin = await this.prisma.adminUser.findUnique({ where: { adminId: id } });
    if (!admin) throwBiz(ErrorCode.NOT_FOUND, '管理员不存在');
    return this.formatAdminUser(admin);
  }

  async update(id: string, dto: UpdateAdminUserDto, operatorId: string, operatorName: string) {
    const before = await this.prisma.adminUser.findUnique({ where: { adminId: id } });
    if (!before) throwBiz(ErrorCode.NOT_FOUND, '管理员不存在');

    const data: any = {};
    if (dto.real_name !== undefined) data.realName = dto.real_name;
    if (dto.email !== undefined) data.email = dto.email;
    if (dto.phone !== undefined) data.phone = dto.phone;
    if (dto.roles !== undefined) data.roles = dto.roles;
    if (dto.status !== undefined) data.status = dto.status;

    const admin = await this.prisma.adminUser.update({
      where: { adminId: id },
      data,
    });

    await this.auditLog.log(
      operatorId,
      operatorName,
      'update',
      'admin_user',
      id,
      this.formatAdminUser(before),
      this.formatAdminUser(admin),
    );

    return this.formatAdminUser(admin);
  }

  async remove(id: string, operatorId: string, operatorName: string) {
    const before = await this.prisma.adminUser.findUnique({ where: { adminId: id } });
    if (!before) throwBiz(ErrorCode.NOT_FOUND, '管理员不存在');

    await this.prisma.adminUser.delete({ where: { adminId: id } });

    await this.auditLog.log(
      operatorId,
      operatorName,
      'delete',
      'admin_user',
      id,
      this.formatAdminUser(before),
      null,
    );

    return { success: true };
  }

  async resetPassword(id: string, dto: ResetPasswordDto, operatorId: string, operatorName: string) {
    const admin = await this.prisma.adminUser.findUnique({ where: { adminId: id } });
    if (!admin) throwBiz(ErrorCode.NOT_FOUND, '管理员不存在');

    await this.prisma.adminUser.update({
      where: { adminId: id },
      data: { password: bcrypt.hashSync(dto.password, 10) },
    });

    await this.auditLog.log(
      operatorId,
      operatorName,
      'reset_password',
      'admin_user',
      id,
      null,
      { username: admin.username },
    );

    return { success: true };
  }

  async listRoles() {
    return this.prisma.adminRole.findMany({
      orderBy: { createdAt: 'desc' },
    });
  }

  async createRole(dto: CreateAdminRoleDto, operatorId: string, operatorName: string) {
    const existing = await this.prisma.adminRole.findUnique({
      where: { roleCode: dto.role_code },
    });
    if (existing) throwBiz(ErrorCode.BAD_REQUEST, '角色编码已存在');

    const role = await this.prisma.adminRole.create({
      data: {
        roleId: randomUUID(),
        roleCode: dto.role_code,
        roleName: dto.role_name,
        permissions: dto.permissions ?? null,
        remark: dto.remark,
        status: 1,
      },
    });

    await this.auditLog.log(
      operatorId,
      operatorName,
      'create',
      'admin_role',
      role.roleId,
      null,
      { role_code: role.roleCode, role_name: role.roleName },
    );

    return role;
  }

  async updateRole(id: string, dto: UpdateAdminRoleDto, operatorId: string, operatorName: string) {
    const before = await this.prisma.adminRole.findUnique({ where: { roleId: id } });
    if (!before) throwBiz(ErrorCode.NOT_FOUND, '角色不存在');

    const data: any = {};
    if (dto.role_name !== undefined) data.roleName = dto.role_name;
    if (dto.permissions !== undefined) data.permissions = dto.permissions;
    if (dto.remark !== undefined) data.remark = dto.remark;
    if (dto.status !== undefined) data.status = dto.status;

    const role = await this.prisma.adminRole.update({
      where: { roleId: id },
      data,
    });

    await this.auditLog.log(
      operatorId,
      operatorName,
      'update',
      'admin_role',
      id,
      before,
      role,
    );

    return role;
  }

  async removeRole(id: string, operatorId: string, operatorName: string) {
    const before = await this.prisma.adminRole.findUnique({ where: { roleId: id } });
    if (!before) throwBiz(ErrorCode.NOT_FOUND, '角色不存在');

    await this.prisma.adminRole.delete({ where: { roleId: id } });

    await this.auditLog.log(
      operatorId,
      operatorName,
      'delete',
      'admin_role',
      id,
      before,
      null,
    );

    return { success: true };
  }

  private formatAdminUser(u: any) {
    return {
      admin_id: u.adminId,
      username: u.username,
      real_name: u.realName,
      email: u.email,
      phone: u.phone,
      avatar: u.avatar,
      roles: u.roles,
      status: u.status,
      last_login_at: u.lastLoginAt,
      last_login_ip: u.lastLoginIp,
      created_at: u.createdAt,
      updated_at: u.updatedAt,
    };
  }
}
