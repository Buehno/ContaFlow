'use client'

import { useEffect, useState } from 'react'
import { CheckCircle, Clock, Eye, EyeOff, TrendingUp, TrendingDown, AlertCircle, Loader2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { reports as reportsApi } from '@/lib/api'

type RelStatus = 'pendente' | 'aprovado'
type LeituraStatus = 'lido' | 'entregue' | 'nao_lido'

type Relatorio = {
  id: number
  cliente: string
  mes: string
  status: RelStatus
  motivo: string | null
  leitura: LeituraStatus
  varFat: number
  posVar: boolean
}

const leituraConfig: Record<LeituraStatus, { label: string; icon: React.ElementType; badge: 'success' | 'neutral' | 'info' }> = {
  lido: { label: 'Lido', icon: Eye, badge: 'success' },
  entregue: { label: 'Entregue', icon: EyeOff, badge: 'info' },
  nao_lido: { label: 'Não entregue', icon: EyeOff, badge: 'neutral' },
}

export default function RelatoriosPage() {
  const [relatorios, setRelatorios] = useState<Relatorio[]>([])
  const [aprovados, setAprovados] = useState<number[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    reportsApi.list().then((res) => {
      const data = res.reports as Relatorio[]
      setRelatorios(data)
      setAprovados(data.filter((r) => r.status === 'aprovado').map((r) => r.id))
    }).catch(() => {}).finally(() => setLoading(false))
  }, [])

  const handleAprovar = async (id: number) => {
    try { await reportsApi.approve(id) } catch { /* fallback */ }
    setAprovados((p) => [...p, id])
  }

  const pendentes = relatorios.filter((r) => !aprovados.includes(r.id))

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#1B3A6B]">Relatórios Executivos</h1>
          <p className="text-gray-500 text-sm">Maio 2026 — {aprovados.length}/{relatorios.length} aprovados e entregues</p>
        </div>
        {loading && <Loader2 size={16} className="text-[#0EA5E9] animate-spin" />}
      </div>

      {pendentes.length > 0 && (
        <div className="space-y-3">
          <h2 className="font-semibold text-[#1B3A6B] flex items-center gap-2">
            <AlertCircle size={16} className="text-[#EA580C]" />
            Pendentes de Aprovação ({pendentes.length})
          </h2>
          {pendentes.map((r) => (
            <div key={r.id} className="bg-white rounded-xl shadow-sm border-l-4 border-[#EA580C] p-5">
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <h3 className="font-semibold text-[#1B3A6B]">{r.cliente}</h3>
                    <span className="text-xs text-gray-400">{r.mes}</span>
                  </div>
                  {r.motivo && (
                    <div className="flex items-center gap-2 mb-2">
                      <AlertCircle size={13} className="text-[#EA580C]" />
                      <p className="text-sm text-[#EA580C] font-medium">{r.motivo}</p>
                    </div>
                  )}
                  <div className={`flex items-center gap-1 text-sm font-medium ${r.posVar ? 'text-[#16A34A]' : 'text-[#DC2626]'}`}>
                    {r.posVar ? <TrendingUp size={14} /> : <TrendingDown size={14} />}
                    {r.posVar ? '+' : ''}{r.varFat}% vs mês anterior
                  </div>
                </div>
                <div className="flex gap-2 shrink-0">
                  <button className="text-xs px-3 py-2 border border-gray-200 rounded-lg text-gray-600 hover:bg-gray-50 transition-colors">Visualizar</button>
                  <button
                    onClick={() => handleAprovar(r.id)}
                    className="text-xs px-4 py-2 bg-[#16A34A] text-white rounded-lg hover:bg-[#15803d] transition-colors font-medium flex items-center gap-1"
                  >
                    <CheckCircle size={12} />Aprovar
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="p-4 border-b border-gray-100">
          <h2 className="font-semibold text-[#1B3A6B]">Todos os Relatórios</h2>
        </div>
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-[#F8FAFC] border-b border-gray-100">
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide">Cliente</th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide">Período</th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide">Variação</th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide">Aprovação</th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide">Leitura PME</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {relatorios.map((r, i) => {
              const leitura = leituraConfig[r.leitura]
              const LeituraIcon = leitura.icon
              const isAprov = aprovados.includes(r.id)
              return (
                <tr key={r.id} className={`border-b border-gray-50 hover:bg-[#F8FAFC] ${i % 2 === 1 ? 'bg-[#F8FAFC]/50' : ''}`}>
                  <td className="px-4 py-3 font-medium text-gray-800">{r.cliente}</td>
                  <td className="px-4 py-3 text-gray-500">{r.mes}</td>
                  <td className="px-4 py-3">
                    <div className={`flex items-center gap-1 text-sm font-medium ${r.posVar ? 'text-[#16A34A]' : 'text-[#DC2626]'}`}>
                      {r.posVar ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
                      {r.posVar ? '+' : ''}{r.varFat}%
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    {isAprov
                      ? <Badge variant="success"><CheckCircle size={10} /><span className="ml-1">Aprovado</span></Badge>
                      : <Badge variant="warning"><Clock size={10} /><span className="ml-1">Pendente</span></Badge>}
                  </td>
                  <td className="px-4 py-3">
                    <Badge variant={leitura.badge}><LeituraIcon size={10} /><span className="ml-1">{leitura.label}</span></Badge>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {!isAprov
                      ? <button onClick={() => handleAprovar(r.id)} className="text-xs text-[#16A34A] font-medium hover:underline">Aprovar</button>
                      : <button className="text-xs text-[#0EA5E9] hover:underline">Ver PDF</button>}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
