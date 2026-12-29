import { Injectable, UnauthorizedException, BadRequestException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma.service';
import { clearLoginAttempts, registerLoginAttempt } from './login-attempts';
import * as bcrypt from 'bcryptjs';

// Passwords that were handed out by default in earlier versions. PIN staff must not be able to use them.
export const DEFAULT_PASSWORDS = ['nitsuh123', 'password123'];

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
  ) {}

  async loginWithPassword(identifier: string, pass: string, ip: string) {
    const trimmed = identifier?.trim();
    if (!trimmed) {
      throw new UnauthorizedException('Please enter your Employee Code, Name, or Email');
    }

    const user = await this.prisma.user.findFirst({
      where: {
        OR: [
          { email: trimmed.toLowerCase() },
          { employeeCode: trimmed.toUpperCase() },
          { name: { equals: trimmed, mode: 'insensitive' } },
        ],
      },
    });

    if (!user) {
      throw new UnauthorizedException('Invalid identifier or password');
    }

    if (!user.isActive) {
      throw new UnauthorizedException('This account has been disabled by the Owner. Please contact management.');
    }

    await registerLoginAttempt(this.prisma, user.id, ip);

    const isManagement = user.role === 'OWNER' || user.role === 'MANAGER';
    const matches =
      (isManagement || !DEFAULT_PASSWORDS.includes(pass)) &&
      (await bcrypt.compare(String(pass || ''), user.passwordHash));
    if (!matches) {
      throw new UnauthorizedException('Invalid credentials');
    }
    await clearLoginAttempts(this.prisma, user.id, ip);

    const effectiveRole = user.customRole || user.role;
    const payload = {
      sub: user.id,
      email: user.email,
      role: effectiveRole,
      name: user.name,
      employeeCode: user.employeeCode,
    };
    return {
      accessToken: this.jwtService.sign(payload),
      user: {
        id: user.id,
        name: user.name,
        employeeCode: user.employeeCode,
        email: user.email,
        role: effectiveRole,
        avatarUrl: user.avatarUrl,
      },
    };
  }

  // Fast 4-6 digit touch PIN login for the staff member picked on the login screen
  async loginWithPin(pin: string, userId: string, ip: string) {
    if (!userId || typeof userId !== 'string' || typeof pin !== 'string') {
      throw new UnauthorizedException('Please select your name first');
    }

    const user = await this.prisma.user.findFirst({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedException('Incorrect PIN for the selected employee');
    }
    if (!user.isActive) {
      throw new UnauthorizedException('This staff account is currently disabled. Please contact the Owner.');
    }

    // Managers and Owners must log in via Email/Password tab, not PIN dropdown
    if (user.role === 'OWNER' || user.role === 'MANAGER') {
      throw new UnauthorizedException(
        'Managers and Owners must sign in using code/email and password.',
      );
    }

    await registerLoginAttempt(this.prisma, user.id, ip);
    if (user.pinCode !== pin) {
      throw new UnauthorizedException('Incorrect PIN for the selected employee');
    }
    await clearLoginAttempts(this.prisma, user.id, ip);

    const effectiveRole = user.customRole || user.role;
    const payload = {
      sub: user.id,
      email: user.email,
      role: effectiveRole,
      name: user.name,
      employeeCode: user.employeeCode,
    };
    return {
      accessToken: this.jwtService.sign(payload),
      user: {
        id: user.id,
        name: user.name,
        employeeCode: user.employeeCode,
        email: user.email,
        role: effectiveRole,
        avatarUrl: user.avatarUrl,
      },
    };
  }

  async getStaffList() {
    const users = await this.prisma.user.findMany({
      where: {
        isActive: true,
        role: { notIn: ['OWNER', 'MANAGER'] },
      },
      select: {
        id: true,
        name: true,
        employeeCode: true,
        role: true,
        customRole: true,
        avatarUrl: true,
      },
      orderBy: { name: 'asc' },
    });

    return users.map((u) => ({
      ...u,
      role: u.customRole || u.role,
    }));
  }
}
