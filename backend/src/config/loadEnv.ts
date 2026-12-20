// Loads backend/.env, then only the AI_* settings from the project's root .env.
// The rest of that file is written for Docker (for example host "postgres").
import { existsSync, readFileSync } from 'fs';
import { resolve } from 'path';
import dotenv from 'dotenv';

dotenv.config();

const rootEnv = resolve(process.cwd(), '../.env');
if (existsSync(rootEnv)) {
  for (const [key, value] of Object.entries(dotenv.parse(readFileSync(rootEnv)))) {
    if (key.startsWith('AI_')) process.env[key] ??= value;
  }
}
