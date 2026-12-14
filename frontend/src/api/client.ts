const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}/api/v1${path}`, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    ...init,
  });

  if (!res.ok) {
    const text = await res.text();
    let msg = `HTTP ${res.status}`;
    try {
      const json = JSON.parse(text);
      msg = json.message ? (Array.isArray(json.message) ? json.message.join(', ') : String(json.message)) : msg;
    } catch {
      if (text) msg = text.slice(0, 200);
    }
    throw new Error(msg);
  }
  return (await res.json()) as T;
}

export interface DatasetSummary {
  totalDraws: number;
  totalResults: number;
  earliestDrawDate: string | null;
  latestDrawDate: string | null;
}

export interface CoverageAudit {
  fromDate: string;
  toDate: string;
  totalCalendarDays: number;
  expectedDrawDays: number;
  drawCount: number;
  calendarExceptionCount: number;
  missingDrawCount: number;
  coverageRatio: number;
  missingDrawDates: string[];
}

export interface DrawDetail {
  id: string;
  drawDate: string;
  stationCode: string | null;
  status: string;
  source: { code: string; name: string };
  results: Array<{
    prizeCode: string;
    sequenceNo: number;
    resultValue: string;
    last2Digits: string;
  }>;
}

export interface FrequencyResponse {
  analysisRunId: string | null;
  summary: string;
  limitations: string[];
  result: {
    totalObservations: number;
    domainSize: number;
    expectedCountPerBin: number;
    summary: {
      minCount: number;
      maxCount: number;
      meanCount: number;
      stdCount: number;
      top5MostFrequent: Array<{ label: string; count: number }>;
      top5LeastFrequent: Array<{ label: string; count: number }>;
    };
    bins: Array<{
      label: string;
      count: number;
      empiricalRate: number;
      expectedCount: number;
      zScore: number;
    }>;
  };
}

export interface GapResponse {
  analysisRunId: string | null;
  summary: string;
  limitations: string[];
  result: {
    targetNumber: string;
    scope: 'DB_ONLY' | 'ALL_27_PRIZES';
    totalDrawsAnalyzed: number;
    hitDrawCount: number;
    empiricalDrawHitRate: number;
    theoreticalDrawHitRate: number;
    currentGapSinceLastHit: number | null;
    lastHitDate: string | null;
    gapStats: {
      gapSamplesCount: number;
      minGap: number | null;
      maxGap: number | null;
      meanGap: number | null;
      medianGap: number | null;
      theoreticalMeanGap: number;
    };
    gamblersFallacyWarning: string;
  };
}

export interface AgentAskResponse {
  sessionId: string;
  status: 'completed' | 'refused' | 'failed_budget_exceeded';
  modelName?: string | null;
  reportId: string | null;
  matchedPolicyRule?: string;
  verificationPassed?: boolean;
  warnings?: string[];
  answerMarkdown: string;
  toolExecutions: Array<{
    toolExecutionId: string;
    toolName: string;
    toolVersion: string;
    status: string;
    durationMs: number;
  }>;
  usage: { promptTokens: number; completionTokens: number };
  durationMs: number;
}

export interface ReportListItem {
  id: string;
  title: string;
  sessionId: string | null;
  analysisRunId: string | null;
  createdAt: string;
}

export const api = {
  getDatasetSummary: () => request<DatasetSummary>('/results/summary'),
  auditCoverage: (fromDate: string, toDate: string) =>
    request<CoverageAudit>(`/data-quality/coverage?fromDate=${fromDate}&toDate=${toDate}`),
  getDrawByDate: (drawDate: string) => request<DrawDetail>(`/results/draws/${drawDate}`),
  getFrequency: (params: {
    fromDate: string;
    toDate: string;
    prizeCodes: string;
    mode: 'last2' | 'last_digit';
  }) =>
    request<FrequencyResponse>(
      `/analytics/frequency?fromDate=${params.fromDate}&toDate=${params.toDate}&prizeCodes=${params.prizeCodes}&mode=${params.mode}`,
    ),
  getGaps: (params: {
    fromDate: string;
    toDate: string;
    targetNumber: string;
    scope: 'DB_ONLY' | 'ALL_27_PRIZES';
  }) =>
    request<GapResponse>(
      `/analytics/gaps?fromDate=${params.fromDate}&toDate=${params.toDate}&targetNumber=${params.targetNumber}&scope=${params.scope}`,
    ),
  runUniformityTest: (body: {
    fromDate: string;
    toDate: string;
    prizeCodes: string[];
    mode: 'last2' | 'last_digit';
  }) => request<any>('/statistical-tests/uniformity-chisquare', { method: 'POST', body: JSON.stringify(body) }),
  runRunsTest: (body: { fromDate: string; toDate: string; dichotomy: 'even_odd' | 'high_low_50' }) =>
    request<any>('/statistical-tests/runs-test', { method: 'POST', body: JSON.stringify(body) }),
  runAutocorrelation: (body: { fromDate: string; toDate: string; maxLag: number }) =>
    request<any>('/statistical-tests/autocorrelation', { method: 'POST', body: JSON.stringify(body) }),
  runMultiScan: (body: { fromDate: string; toDate: string; scope: 'DB_ONLY' | 'ALL_27_PRIZES' }) =>
    request<any>('/statistical-tests/multi-number-scan', { method: 'POST', body: JSON.stringify(body) }),
  askAgent: (question: string) =>
    request<AgentAskResponse>('/research-agent/ask', {
      method: 'POST',
      body: JSON.stringify({ question }),
    }),
  listReports: () => request<ReportListItem[]>('/reports?limit=15'),
  getReport: (id: string) => request<{ id: string; title: string; reportMarkdown: string }>(`/reports/${id}`),
  getHeuristicSuggestions: (params?: {
    asOfDate?: string;
    startDate?: string;
    endDate?: string;
    excludeWeakRules?: boolean;
  }) => {
    const qs = new URLSearchParams();
    if (params?.startDate) qs.set('startDate', params.startDate);
    if (params?.endDate) qs.set('endDate', params.endDate);
    if (!params?.endDate && params?.asOfDate) qs.set('asOfDate', params.asOfDate);
    qs.set('excludeWeakRules', String(params?.excludeWeakRules ?? false));
    return request<any>(`/heuristics/suggestions?${qs.toString()}`);
  },
  runHeuristicBacktest: (body: { fromDate: string; toDate: string; frameDays?: number }) =>
    request<any>('/heuristics/backtest', { method: 'POST', body: JSON.stringify(body) }),
  runEnsembleBacktest: (body: { toDate?: string; evalDraws?: number; excludeWeakRules?: boolean }) =>
    request<any>('/heuristics/backtest-ensemble', { method: 'POST', body: JSON.stringify(body) }),
  syncRss: (forceBeforeCutoff = false) =>
    request<any>('/ingestion/sync-rss', {
      method: 'POST',
      body: JSON.stringify({ forceBeforeCutoff }),
    }),
  getHeatmap: (params: {
    fromDate: string;
    toDate: string;
    prizeCodes: string;
    stationCode: string;
  }) =>
    request<any>(
      `/analytics/heatmap?fromDate=${params.fromDate}&toDate=${params.toDate}&prizeCodes=${params.prizeCodes}&stationCode=${params.stationCode}`,
    ),
  listJournal: () => request<any>('/heuristics/journal?limit=30'),
  createJournalSnapshot: (params?: {
    asOfDate?: string;
    startDate?: string;
    endDate?: string;
    excludeWeakRules?: boolean;
  }) =>
    request<any>('/heuristics/journal/snapshot', {
      method: 'POST',
      body: JSON.stringify(params ?? {}),
    }),
  reconcileJournal: () => request<any>('/heuristics/journal/reconcile', { method: 'POST' }),
  getDt123Summary: () => request<any>('/computerized/dt123/summary'),
  syncDt123: (days: 30 | 90 | 200 = 200) =>
    request<any>('/computerized/dt123/sync', {
      method: 'POST',
      body: JSON.stringify({ days }),
    }),
  getDt123Analytics: () => request<any>('/computerized/dt123/analytics'),
  getDt123Suggestions: (params?: { asOfDate?: string; startDate?: string; endDate?: string }) => {
    const qs = new URLSearchParams();
    if (params?.startDate) qs.set('startDate', params.startDate);
    if (params?.endDate) qs.set('endDate', params.endDate);
    if (!params?.endDate && params?.asOfDate) qs.set('asOfDate', params.asOfDate);
    const query = qs.toString();
    return request<any>(`/computerized/dt123/suggestions${query ? `?${query}` : ''}`);
  },
  runDt123Backtest: () => request<any>('/computerized/dt123/backtest', { method: 'POST' }),
  backfillDt123: (body: { fromDate: string; toDate: string; delayMs?: number }) =>
    request<any>('/computerized/dt123/backfill', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  getTt4Summary: () => request<any>('/computerized/tt4/summary'),
  syncTt4: (days: 30 | 90 | 200 = 200) =>
    request<any>('/computerized/tt4/sync', {
      method: 'POST',
      body: JSON.stringify({ days }),
    }),
  getTt4Analytics: () => request<any>('/computerized/tt4/analytics'),
  getTt4Suggestions: (params?: { asOfDate?: string; startDate?: string; endDate?: string }) => {
    const qs = new URLSearchParams();
    if (params?.startDate) qs.set('startDate', params.startDate);
    if (params?.endDate) qs.set('endDate', params.endDate);
    if (!params?.endDate && params?.asOfDate) qs.set('asOfDate', params.asOfDate);
    const query = qs.toString();
    return request<any>(`/computerized/tt4/suggestions${query ? `?${query}` : ''}`);
  },
  runTt4Backtest: () => request<any>('/computerized/tt4/backtest', { method: 'POST' }),
  backfillTt4: (body: { fromDate: string; toDate: string; delayMs?: number }) =>
    request<any>('/computerized/tt4/backfill', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
};
