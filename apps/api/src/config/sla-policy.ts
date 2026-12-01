import * as fs from 'fs';
import * as path from 'path';

export interface SlaPolicyConfig {
  P1: number;
  P2: number;
  P3: number;
  P4: number;
}

const DEFAULT_POLICY: SlaPolicyConfig = {
  P1: 1,
  P2: 4,
  P3: 24,
  P4: 72,
};

const POLICY_FILE = path.resolve(process.cwd(), 'data', 'sla-policy.json');

export function getSlaPolicy(): SlaPolicyConfig {
  try {
    if (fs.existsSync(POLICY_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(POLICY_FILE, 'utf-8')) as Partial<SlaPolicyConfig>;
      return {
        P1: Number(parsed.P1) > 0 ? Number(parsed.P1) : DEFAULT_POLICY.P1,
        P2: Number(parsed.P2) > 0 ? Number(parsed.P2) : DEFAULT_POLICY.P2,
        P3: Number(parsed.P3) > 0 ? Number(parsed.P3) : DEFAULT_POLICY.P3,
        P4: Number(parsed.P4) > 0 ? Number(parsed.P4) : DEFAULT_POLICY.P4,
      };
    }
  } catch {
    // Fallback to defaults if config file is unreadable
  }
  return { ...DEFAULT_POLICY };
}

export function updateSlaPolicy(next: SlaPolicyConfig): SlaPolicyConfig {
  const dir = path.dirname(POLICY_FILE);
  fs.mkdirSync(dir, { recursive: true });
  const normalized: SlaPolicyConfig = {
    P1: Math.max(1, Math.round(next.P1)),
    P2: Math.max(1, Math.round(next.P2)),
    P3: Math.max(1, Math.round(next.P3)),
    P4: Math.max(1, Math.round(next.P4)),
  };
  fs.writeFileSync(POLICY_FILE, JSON.stringify(normalized, null, 2), 'utf-8');
  return normalized;
}

