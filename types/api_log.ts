import type { Meta } from './common'

export type ApiLogSource = 'pos' | 'payment' | 'app'
export type ApiLogStatus = 'ok' | 'warning' | 'error'

/** One call that the backend kept: what the POS did, what a bank sent, or what failed for the app. */
export interface ApiLogLine {
  id: string
  created_at: string
  source: ApiLogSource
  endpoint: string
  path: string
  status: ApiLogStatus
  http_status: number
  error_code: string
  message: string
  duration_ms: number
  outlet_id: string | null
  outlet_name: string
  actor_id: string
  actor: string
  client: string
  details: Record<string, unknown> | null
}

export interface ApiLogOutlet {
  outlet_id: string
  outlet_name: string
  polling: boolean
  last_poll_at: string | null
  seconds_since_last_poll: number | null
  last_status_at: string | null
  last_status: string | null
  calls_24h: number
  problems_24h: number
  last_problem_at: string | null
  last_problem: string
}

export interface ApiLogProblem {
  endpoint: string
  message: string
  count: number
  last_at: string
}

export interface ApiLogSummary {
  now: string
  calls_24h: number
  problems_24h: number
  last_line_at: string | null
  top_problems: ApiLogProblem[]
  last_sync: ApiLogLine | null
  outlets: ApiLogOutlet[]
}

export interface ApiLogQuery {
  source: ApiLogSource
  outlet_id?: string
  from?: string
  to?: string
  problems_only?: boolean
  search?: string
  page: number
  page_size: number
}

export interface ApiLogPage {
  data: ApiLogLine[]
  meta: Meta
}
