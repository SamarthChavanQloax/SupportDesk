import { CostBreakdown } from './cost';

export interface AiUsageLogEntry {
  feature: 'suggest_reply' | 'categorize_ticket';
  model: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  cost: CostBreakdown;
  durationMs: number;
  ticketId?: number;
  success: boolean;
  errorMessage?: string;
}

export interface RecordedAiUsage extends AiUsageLogEntry {
  timestamp: string;
}

const MAX_USAGE_RECORDS = 200;
const usageHistory: RecordedAiUsage[] = [];

/**
 * Logs AI token usage and cost per call with structured output.
 * Never logs raw API keys or customer confidential payload bodies.
 */
export function logAiUsage(entry: AiUsageLogEntry): void {
  const timestamp = new Date().toISOString();
  usageHistory.unshift({ ...entry, timestamp });
  if (usageHistory.length > MAX_USAGE_RECORDS) {
    usageHistory.length = MAX_USAGE_RECORDS;
  }

  const costFormatted = `$${entry.cost.totalCost.toFixed(6)}`;

  const logMessage =
    `[AI_USAGE_LOG] timestamp=${timestamp} feature=${entry.feature} model=${entry.model} ` +
    `ticketId=${entry.ticketId ?? 'N/A'} promptTokens=${entry.promptTokens} ` +
    `completionTokens=${entry.completionTokens} totalTokens=${entry.totalTokens} ` +
    `estimatedCost=${costFormatted} durationMs=${entry.durationMs} success=${entry.success}` +
    (entry.errorMessage ? ` error="${entry.errorMessage}"` : '');

  if (entry.success) {
    console.info(logMessage);
  } else {
    console.error(logMessage);
  }
}

export function getAiUsageSummary() {
  const totalRequests = usageHistory.length;
  const successCount = usageHistory.filter((u) => u.success).length;
  const failureCount = totalRequests - successCount;
  const totalTokens = usageHistory.reduce((sum, u) => sum + u.totalTokens, 0);
  const totalCostUsd = usageHistory.reduce((sum, u) => sum + u.cost.totalCost, 0);
  const avgDurationMs =
    totalRequests > 0
      ? Math.round(usageHistory.reduce((sum, u) => sum + u.durationMs, 0) / totalRequests)
      : 0;

  return {
    totalRequests,
    successCount,
    failureCount,
    fallbackRatePercent:
      totalRequests > 0 ? Math.round((failureCount / totalRequests) * 100) : 0,
    totalTokens,
    totalCostUsd: Number(totalCostUsd.toFixed(6)),
    avgDurationMs,
    recentLogs: usageHistory.slice(0, 30).map((u) => ({
      timestamp: u.timestamp,
      feature: u.feature,
      model: u.model,
      ticketId: u.ticketId ?? null,
      totalTokens: u.totalTokens,
      estimatedCostUsd: Number(u.cost.totalCost.toFixed(6)),
      durationMs: u.durationMs,
      success: u.success,
      errorMessage: u.errorMessage ?? null,
    })),
  };
}

