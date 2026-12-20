// =============================================================================
// config/env.ts — Environment variable validation and type-safe access
//
// All environment variables are validated at startup using Zod.
// If required vars are missing, the process exits immediately with a clear error.
// This prevents subtle runtime failures from misconfiguration.
// =============================================================================

import { z } from 'zod';

const envSchema = z.object({
  // Application
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  BACKEND_PORT: z.coerce.number().default(8000),
  
  // Database
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  
  // Authentication
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  
  // CORS
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  
  // Logging
  LOG_LEVEL: z.enum(['error', 'warn', 'info', 'http', 'debug']).default('info'),
  
  // AI (optional — not required for Phase 1)
  AI_PROVIDER: z.string().optional(),
  AI_API_KEY: z.string().optional(),
  AI_MODEL: z.string().optional(),
  AI_MAX_TOKENS: z.coerce.number().optional(),
  
  // Routing
  // How much faster than real time simulated vehicles move; 0 stops them
  SIM_SPEEDUP: z.coerce.number().min(0).default(10),
  OSRM_BASE_URL: z.string().default('http://router.project-osrm.org'),
});

type Env = z.infer<typeof envSchema>;

function validateEnv(): Env {
  // Hosts such as Render assign the port through PORT
  const result = envSchema.safeParse({
    ...process.env,
    BACKEND_PORT: process.env.PORT ?? process.env.BACKEND_PORT,
  });
  
  if (!result.success) {
    console.error('❌ Invalid environment variables:');
    result.error.issues.forEach((issue) => {
      console.error(`   ${issue.path.join('.')}: ${issue.message}`);
    });
    process.exit(1);
  }
  
  return result.data;
}

export const env = validateEnv();
