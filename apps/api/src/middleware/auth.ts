/**
 * Authentication middleware for Fastify
 * Skips auth for health checks, docs, and uploads
 */
import { FastifyRequest, FastifyReply } from 'fastify';
import { auth } from '../lib/auth.js';

const PUBLIC_PATHS = [
  '/api/health',
  '/docs',
  '/uploads',
];

function isPublicPath(path: string): boolean {
  return PUBLIC_PATHS.some(publicPath => path.startsWith(publicPath));
}

export async function authMiddleware(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  // Skip authentication for public paths
  if (isPublicPath(request.url)) {
    return;
  }

  // Local development convenience: allow API access without session.
  // Production remains protected by Better Auth session validation.
  if (process.env.NODE_ENV === 'development' && process.env.DISABLE_AUTH !== 'false') {
    return;
  }

  try {
    // Get session from Better Auth
    const session = await auth.api.getSession({
      headers: request.headers as Record<string, string>,
    });

    if (!session) {
      return reply.status(401).send({
        success: false,
        error: {
          code: 'UNAUTHORIZED',
          message: 'Authentication required',
        },
      });
    }

    // Attach user and session to request
    request.user = {
      id: session.user.id,
      email: session.user.email,
      name: session.user.name ?? null,
      image: session.user.image ?? null,
      createdAt: session.user.createdAt,
      updatedAt: session.user.updatedAt,
    };
    request.session = {
      id: session.session.id,
      userId: session.session.userId,
      expiresAt: session.session.expiresAt,
      token: session.session.token,
      createdAt: session.session.createdAt,
      updatedAt: session.session.updatedAt,
    };
  } catch (error) {
    request.log.error({ err: error }, 'Authentication error');
    return reply.status(401).send({
      success: false,
      error: {
        code: 'UNAUTHORIZED',
        message: 'Invalid or expired session',
      },
    });
  }
}

// Extend FastifyRequest types
declare module 'fastify' {
  interface FastifyRequest {
    user?: {
      id: string;
      email: string;
      name: string | null;
      image: string | null | undefined;
      createdAt: Date;
      updatedAt: Date;
      emailVerified?: boolean;
    };
    session?: {
      id: string;
      userId: string;
      expiresAt: Date;
      token: string;
      createdAt: Date;
      updatedAt: Date;
    };
  }
}