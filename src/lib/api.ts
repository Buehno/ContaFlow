import { getToken, setTokens, clearTokens, getRefreshToken } from './auth'

const BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

let refreshing: Promise<void> | null = null

async function tryRefresh(): Promise<void> {
  const rt = getRefreshToken()
  if (!rt) { clearTokens(); return }
  const res = await fetch(`${BASE}/api/v1/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refresh_token: rt }),
  })
  if (res.ok) {
    const data = await res.json()
    setTokens(data.access_token, data.refresh_token)
  } else {
    clearTokens()
    window.location.href = '/login'
  }
}

async function req<T>(path: string, opts: RequestInit = {}): Promise<T> {
  const token = getToken()
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(opts.headers as Record<string, string>),
  }
  if (token) headers['Authorization'] = `Bearer ${token}`

  let res = await fetch(`${BASE}${path}`, { ...opts, headers })

  if (res.status === 401 && token) {
    if (!refreshing) refreshing = tryRefresh().finally(() => { refreshing = null })
    await refreshing
    const newToken = getToken()
    if (newToken) {
      headers['Authorization'] = `Bearer ${newToken}`
      res = await fetch(`${BASE}${path}`, { ...opts, headers })
    }
  }

  if (res.status === 401) {
    clearTokens()
    window.location.href = '/login'
    throw new Error('Sessão expirada')
  }
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.detail || `Erro ${res.status}`)
  }
  if (res.status === 204) return {} as T
  return res.json() as Promise<T>
}

// ── Auth ──────────────────────────────────────────────────────────────────────
export const auth = {
  login: (email: string, password: string) =>
    req<{ access_token: string; refresh_token: string }>('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  register: (data: {
    escritorio_name: string
    escritorio_cnpj: string
    email: string
    password: string
    full_name?: string
  }) =>
    req<{ access_token: string; refresh_token: string }>('/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  me: () => req<{ id: string; email: string; full_name: string; role: string; tenant_id: string }>('/api/v1/auth/me'),
}

// ── Dashboard ─────────────────────────────────────────────────────────────────
export const dashboard = {
  stats: (monthRef = '2026-05') =>
    req<{
      kpis: { total_clients: number; fechamento_time: string; margem_media: number; total_pendencias: number }
      pipeline: { label: string; done: boolean }[]
      pendencias: { tipo: string; cliente: string; detalhe: string; urgencia: string }[]
      faturamento: { mes: string; val: number }[]
      inadimplencia: { cliente: string; valor: string; dias: number; status: string }[]
      vencimentos: { cliente: string; obrigacao: string; data: string }[]
    }>(`/api/v1/dashboard/stats?month_ref=${monthRef}`),
}

// ── Clients ───────────────────────────────────────────────────────────────────
export const clients = {
  list: () =>
    req<{ id: string; cnpj: string; razao_social: string; banco_principal: string | null; is_active: boolean }[]>(
      '/api/v1/clients'
    ),

  create: (data: { cnpj: string; razao_social: string; email?: string; banco_principal?: string }) =>
    req<{ id: string; cnpj: string; razao_social: string; portal_token: string }>('/api/v1/clients', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
}

// ── Transactions (importação) ─────────────────────────────────────────────────
export const transactions = {
  list: (params?: { cnpj_cliente?: string; month_ref?: string }) => {
    const qs = new URLSearchParams(params as Record<string, string>).toString()
    return req<{ id: string; cnpj_cliente: string; date: string; amount: string; description: string; source_type: string }[]>(
      `/api/v1/transactions${qs ? `?${qs}` : ''}`
    )
  },

  summary: (monthRef: string) =>
    req<{ cnpj_cliente: string; total: number; total_amount: number }[]>(
      `/api/v1/transactions/summary?month_ref=${monthRef}`
    ),

  upload: (cnpjCliente: string, file: File) => {
    const fd = new FormData()
    fd.append('file', file)
    const token = getToken()
    return fetch(`${BASE}/api/v1/transactions/upload?cnpj_cliente=${cnpjCliente}`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: fd,
    }).then((r) => {
      if (!r.ok) throw new Error(`Upload falhou: ${r.status}`)
      return r.json()
    })
  },
}

// ── Classifications (revisão) ─────────────────────────────────────────────────
export const classifications = {
  reviewQueue: (params?: { cnpj_cliente?: string; month_ref?: string }) => {
    const qs = new URLSearchParams(params as Record<string, string>).toString()
    return req<{
      pending: { id: string; transaction_id: string; category: string; confidence: number; agent_reasoning: string | null; transaction: { description: string; amount: string; date: string; cnpj_cliente: string } }[]
      total_pending: number
      auto_approved_pct: number
    }>(`/api/v1/classifications/review-queue${qs ? `?${qs}` : ''}`)
  },

  review: (id: string, data: { is_approved: boolean; overridden_category?: string }) =>
    req<object>(`/api/v1/classifications/${id}/review`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  batchApprove: (ids: string[]) =>
    req<{ approved: number }>('/api/v1/classifications/batch-approve', {
      method: 'POST',
      body: JSON.stringify({ transaction_ids: ids }),
    }),
}

// ── Reconciliation (conciliação) ──────────────────────────────────────────────
export const reconciliation = {
  get: (params?: { cnpj_cliente?: string; month_ref?: string }) => {
    const qs = new URLSearchParams(params as Record<string, string>).toString()
    return req<{
      id: string | null
      total_bank: number
      conciliated: number
      divergences_count: number
      divergence_details: { id: string; data: string; descricao: string; valor: string; tipo: string; sugestao: string }[]
      is_complete: boolean
    }>(`/api/v1/reconciliation${qs ? `?${qs}` : ''}`)
  },

  resolve: (id: string, action: string) =>
    req<{ ok: boolean; divergences_remaining: number }>(`/api/v1/reconciliation/${id}/resolve`, {
      method: 'PATCH',
      body: JSON.stringify({ action }),
    }),
}

// ── Reports (relatórios) ──────────────────────────────────────────────────────
export const reports = {
  list: (monthRef = '2026-05') =>
    req<{
      reports: { id: number; cliente: string; mes: string; status: string; motivo: string | null; leitura: string; varFat: number; posVar: boolean }[]
      month_ref: string
    }>(`/api/v1/reports?month_ref=${monthRef}`),

  approve: (id: number) =>
    req<{ ok: boolean }>(`/api/v1/reports/${id}/approve`, { method: 'POST' }),
}

// ── Collections (cobranças) ───────────────────────────────────────────────────
export const collections = {
  list: () =>
    req<{
      acoes_automaticas: { acao: string; cliente: string; hora: string; status: string }[]
      inadimplentes: { cliente: string; valor: string; dias: number; historico: string; whats: string; segundo_contato_enviado: boolean }[]
    }>('/api/v1/collections'),

  sendContact: (clientName: string, contactType: 'first' | 'second') =>
    req<{ ok: boolean }>('/api/v1/collections/contact', {
      method: 'POST',
      body: JSON.stringify({ client_name: clientName, contact_type: contactType }),
    }),
}

// ── Portal PME ────────────────────────────────────────────────────────────────
export const portal = {
  byToken: (token: string) =>
    req<{
      empresa: string
      cnpj: string
      mes: string
      faturamento: number
      despesas: number
      resultado: number
      varFat: number
      varDesp: number
      varRes: number
      impostos: { nome: string; valor: string; venc: string; status: string }[]
      historico: { mes: string; val: number }[]
    }>(`/api/v1/portal/${token}`),
}
