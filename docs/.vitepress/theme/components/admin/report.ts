export type AdminTab = 'overview' | 'traffic' | 'feedback' | 'logs' | 'keys' | 'knowledge' | 'system'
export type TrafficWindow = '1h' | '2h' | '24h' | '48h'
export type Provider = 'gemini' | 'tmdb' | 'trakt' | 'simkl' | 'penguplay' | 'remapper'
export type LogLevel = 'debug' | 'info' | 'warn' | 'error'
export type Source = 'environment' | 'stored' | 'missing'
export interface CredentialStatus {
  writable: boolean
  wrapping?: 'dedicated-key' | 'admin-secret' | null
  issue: null | 'weak-secret' | 'unavailable'
  revision: string
  fields: Record<string, Source>
}
export interface TrafficPoint {
  at?: string | null
  requests?: number | null
  errors?: number | null
  serverErrors?: number | null
  clientErrors?: number | null
  averageLatencyMs?: number | null
  p95LatencyMs?: number | null
  uniqueClients?: number | null
  uniqueClientsCapped?: boolean
}

export interface EndpointMetric {
  method?: string | null
  path?: string | null
  requests?: number | null
  errors?: number | null
  serverErrors?: number | null
  clientErrors?: number | null
  averageLatencyMs?: number | null
  p95LatencyMs?: number | null
  lastSeenAt?: string | null
}

export interface RecentRequest {
  at?: string | null
  method?: string | null
  path?: string | null
  status?: number | null
  durationMs?: number | null
}

export interface TrafficOverview {
  summary?: {
    uniqueClientsLastHourCapped?: boolean
    uniqueClientsLast24HoursCapped?: boolean
  }
  totalRequests?: number | null
  activeRequests?: number | null
  errorRate?: number | null
  averageLatencyMs?: number | null
  p95LatencyMs?: number | null
  uniqueClients1h?: number | null
  uniqueClients24h?: number | null
  statusCodes?: Record<string, number | null> | null
  minuteSeries?: TrafficPoint[] | null
  hourSeries?: TrafficPoint[] | null
  endpoints?: EndpointMetric[] | null
  recentRequests?: RecentRequest[] | null
}

export interface MemoryMetric {
  rss?: number | null
  heapUsed?: number | null
  heapTotal?: number | null
  external?: number | null
}

export interface CapacityMetric {
  used?: number | null
  total?: number | null
}

export interface RuntimeOverview {
  startedAt?: string | null
  uptimeSeconds?: number | null
  environment?: string | null
  nodeVersion?: string | null
  platform?: string | null
  arch?: string | null
  eventLoop?: { utilization?: number, activeMs?: number, idleMs?: number }
  cpuCount?: number | null
  loadAverage?: number[] | null
  memory?: MemoryMetric | null
  systemMemory?: CapacityMetric | null
  disk?: CapacityMetric | null
}

export interface ContentOverview {
  pageCount?: number | null
  totalBytes?: number | null
  lastUpdatedAt?: string | null
}

export interface KnowledgeOverview {
  model?: string | null
  mode?: string | null
  loaded?: boolean | null
  rebuilding?: boolean | null
  fileSearch?: Record<string, unknown> | null
  cache?: Record<string, unknown> | null
  content?: ContentOverview | null
}

export interface SecurityOverview {
  idleTtlMs?: number | null
  rateLimitedAttempts?: number | null
  activeSessions?: number | null
  failedAttempts?: number | null
  lastFailedAt?: string | null
  maxSessions?: number
  counters?: Record<string, number>
  currentSessionExpiresAt?: string | null
}

export interface FeedbackBreakdown {
  id?: string | null
  label?: string | null
  total?: number | null
  helpful?: number | null
  notHelpful?: number | null
  helpRate?: number | null
}

export interface FeedbackAnswer {
  id?: string | null
  label?: string | null
  value?: string | null
}

export interface FeedbackRecord {
  at?: string | null
  helpful?: boolean | null
  area?: { id?: string | null; label?: string | null } | null
  platform?: { id?: string | null; label?: string | null } | null
  symptom?: { id?: string | null; label?: string | null } | null
  answers?: FeedbackAnswer[] | null
  results?: Array<{ id?: string | null; label?: string | null }> | null
  page?: string | null
}

export interface SetupDoctorFeedback {
  summary?: {
    total?: number | null
    helpful?: number | null
    notHelpful?: number | null
    helpRate?: number | null
    retainedEntries?: number | null
    retentionLimit?: number | null
  } | null
  byArea?: FeedbackBreakdown[] | null
  byPlatform?: FeedbackBreakdown[] | null
  bySymptom?: FeedbackBreakdown[] | null
  recent?: FeedbackRecord[] | null
}

export interface PageFeedbackBreakdown {
  page?: string | null
  title?: string | null
  total?: number | null
  helpful?: number | null
  notHelpful?: number | null
  helpRate?: number | null
  latestAt?: string | null
}

export interface PageFeedbackOverview {
  summary?: {
    total?: number | null
    helpful?: number | null
    notHelpful?: number | null
    helpRate?: number | null
    retainedEntries?: number | null
    retentionLimit?: number | null
  } | null
  byPage?: PageFeedbackBreakdown[] | null
}

export interface ServerLogEntry {
  id?: number | null
  at?: string | null
  level?: LogLevel | null
  message?: string | null
}

export interface ServerLogsOverview {
  retainedEntries?: number | null
  retentionLimit?: number | null
  counts?: Record<string, number | null> | null
  entries?: ServerLogEntry[] | null
}

export interface AdminOverview {
  credentials?: CredentialStatus | null
  generatedAt?: string | null
  traffic?: TrafficOverview | null
  runtime?: RuntimeOverview | null
  knowledge?: KnowledgeOverview | null
  content?: {metadataEntries?: number, metadataCacheBytes?: number}
  integrations?: Record<string, boolean | null> | null
  security?: SecurityOverview | null
  pageFeedback?: PageFeedbackOverview | null
  setupDoctorFeedback?: SetupDoctorFeedback | null
  serverLogs?: ServerLogsOverview | null
}

export type Destination =
  | { tab: 'overview' | 'knowledge' | 'system' }
  | { tab: 'traffic', errors?: boolean }
  | { tab: 'logs', level?: LogLevel }
  | { tab: 'feedback', source?: 'pages' | 'doctor' }
  | { tab: 'keys', provider?: Provider }
