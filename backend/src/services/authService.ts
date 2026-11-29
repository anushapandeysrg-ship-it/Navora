// =============================================================================
// services/authService.ts — Authentication business logic
//
// Separation of concerns:
// - Controller handles HTTP (request/response)
// - Service handles business logic (hashing, JWT, DB)
// - Repository handles data access
// =============================================================================

import argon2 from 'argon2';
import jwt from 'jsonwebtoken';
import { prisma } from '../config/database.js';
import { env } from '../config/env.js';
import { AppError } from '../middleware/errorHandler.js';
import type { RegisterInput, LoginInput } from '../validators/authValidator.js';

// Utility: generate a URL-friendly slug from organization name
function toSlug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

// Utility: sign a JWT access token
function signAccessToken(payload: {
  sub: string;
  orgId: string;
  email: string;
  role: string;
}): string {
  return jwt.sign(payload, env.JWT_SECRET, {
    expiresIn: env.JWT_ACCESS_EXPIRES_IN,
  } as jwt.SignOptions);
}

export const authService = {
  /**
   * Register a new user and organization.
   * First user in an org automatically becomes ADMIN.
   */
  async register(input: RegisterInput) {
    // Check for existing email
    const existing = await prisma.user.findUnique({ where: { email: input.email } });
    if (existing) {
      throw new AppError('An account with this email already exists', 409, 'EMAIL_TAKEN');
    }

    // Hash password with Argon2 (memory-hard, recommended over bcrypt)
    const passwordHash = await argon2.hash(input.password, {
      type: argon2.argon2id,
      memoryCost: 65536,  // 64 MB
      timeCost: 3,
      parallelism: 4,
    });

    // Generate unique slug for org, append suffix if collision
    let slug = toSlug(input.organizationName);
    const existingOrg = await prisma.organization.findUnique({ where: { slug } });
    if (existingOrg) {
      slug = `${slug}-${Date.now()}`;
    }

    // Create org and user in a transaction
    const { user, organization } = await prisma.$transaction(async (tx) => {
      const organization = await tx.organization.create({
        data: {
          name: input.organizationName,
          slug,
        },
      });

      const user = await tx.user.create({
        data: {
          organizationId: organization.id,
          email: input.email,
          passwordHash,
          firstName: input.firstName,
          lastName: input.lastName,
          role: 'ADMIN', // First user is admin
        },
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          role: true,
          organizationId: true,
        },
      });

      // Log the registration in audit trail
      await tx.auditLog.create({
        data: {
          organizationId: organization.id,
          userId: user.id,
          action: 'CREATE',
          entityType: 'User',
          entityId: user.id,
          newData: { email: user.email, role: user.role },
        },
      });

      return { user, organization };
    });

    const accessToken = signAccessToken({
      sub: user.id,
      orgId: user.organizationId,
      email: user.email,
      role: user.role,
    });

    return { user, organization: { id: organization.id, name: organization.name, slug: organization.slug }, accessToken };
  },

  /**
   * Login with email and password.
   * Returns user data and a signed JWT access token.
   */
  async login(input: LoginInput) {
    const user = await prisma.user.findUnique({
      where: { email: input.email },
      include: {
        organization: {
          select: { id: true, name: true, slug: true },
        },
      },
    });

    // Use constant-time comparison to prevent timing attacks
    // (always verify even if user not found, with a dummy hash)
    const dummyHash = '$argon2id$v=19$m=65536,t=3,p=4$dummyhashfortimingresilience';
    const isValid = user
      ? await argon2.verify(user.passwordHash, input.password)
      : await argon2.verify(dummyHash, input.password).catch(() => false);

    if (!user || !isValid) {
      throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
    }

    if (user.status !== 'ACTIVE') {
      throw new AppError('Account is not active', 403, 'ACCOUNT_INACTIVE');
    }

    // Update last login timestamp
    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    const accessToken = signAccessToken({
      sub: user.id,
      orgId: user.organizationId,
      email: user.email,
      role: user.role,
    });

    return {
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
        organizationId: user.organizationId,
        organization: user.organization,
        lastLoginAt: user.lastLoginAt,
      },
      accessToken,
    };
  },
};
