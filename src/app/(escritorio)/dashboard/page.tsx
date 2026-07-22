'use client'

import { useEffect, useState } from 'react'
import { AlertTriangle, CheckCircle, Clock, TrendingUp, TrendingDown, Calendar, Users, Loader2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { dashboard as dashApi } from '@/lib/api'

type DashStats = Awaited<ReturnType<typeof dashApi.stats>>

const MOCK: DashStats = {
  kpis: { total_clients: 80, fechamento_time: '3h14min', margem_media: 64, total_pendencias: 3 },
  pipeline: [
    { label: 'Importação', done: true },
    { label: 'Classificação', done: true },
    { label: 'Conciliação', done: true },
    { label: 'NF Validação', done: true },
    { label: 'Balancete', done: false },
    { label: 'Relatório', done: false },
    { label: 'Cobrança', done: false },
  ],
  pendencias: [
    { tipo: 'Classificação', cliente: 'Padaria Bom Sabor ME', detalhe: '3 lançamentos com confiança < 75%', urgencia: 'warning' },
    { tipo: 'Conciliação', cliente: 'Auto Peças Souza', detalhe: '2 divergências sem correspondência', urgencia: 'error' },
    { tipo: 'Relatório', cliente: 'Mercearia do João', detalhe: 'Aguardando aprovação do contador', urgencia: 'warning' },
  ],
  faturamento: [
    { mes: 'Dez', val: 38 }, { mes: 'Jan', val: 42 }, { mes: 'Fev', val: 39 },
    { mes: 'Mar', val: 51 }, { mes: 'Abr', val: 48 }, { mes: 'Mai', val: 56 },
  ],
  inadimplencia: [
    { cliente: 'Tech Solutions ME', valor: 'R$ 2.400', dias: 15, status: 'warning' },
    { cliente: 'Eventos & Cia LTDA', valor: 'R$ 1.800', dias: 47, status: 'error' },
  ],
  vencimentos: [
    { cliente: 'Padaria Bom Sabor', obrigacao: 'DAS MEI', data: '20/05' },
    { cliente: 'Auto Peças Souza', obrigacao: 'DARF IRPJ', data: '25/05' },
    { cliente: 'Tech Solutions', obrigacao: 'SPED Fiscal', data: '31/05' },
  ],
}

export default function DashboardPage() {
  const [data, setData] = useState<DashStats>(MOCK)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    dashApi.stats().then(setData).catch(() => {}).finally(() => setLoading(false))
  }, [])

  const { kpis, pipeline, pendencias, faturamento, inadimplencia, vencimentos } = data
  const done = pipeline.filter((s) => s.done).length
  const max = Math.max(...faturamento.map((f) => f.val))

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#1B3A6B]">Dashboard</h1>
          <p className="text-gray-500 text-sm">Fechamento de Maio 2026</p>
        </div>
        <div className="flex items-center gap-2">
          {loading && <Loader2 size={14} className="text-[#0EA5E9] animate-spin" />}
          <span className="text-xs bg-[#0EA5E9]/10 text-[#0EA5E9] px-3 py-1.5 rounded-full font-medium">Ciclo ativo</span>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Clientes Ativos', value: String(kpis.total_clients), icon: Users, sub: '+5 este mês', subColor: 'green' as const },
          { label: 'Tempo de Fechamento', value: kpis.fechamento_time, icon: Clock, sub: 'vs 4 dias manual', subColor: 'green' as const },
          { label: 'Margem Média', value: `${kpis.margem_media}%`, icon: TrendingUp, sub: '+2pp vs abril', subColor: 'green' as const },
          { label: 'Pendências', value: String(kpis.total_pendencias), icon: AlertTriangle, sub: 'Requerem atenção', subColor: 'neutral' as const },
        ].map(({ label, value, icon: Icon, sub, subColor }) => (
          <div key={label} className="bg-white rounded-xl p-5 shadow-sm border border-gray-100">
            <div className="flex items-center justify-between mb-2">
              <p className="text-sm text-gray-500">{label}</p>
              <Icon size={18} className="text-[#0EA5E9]" />
            </div>
            <p className="text-2xl font-bold text-[#1B3A6B]">{value}</p>
            <p className={`text-xs mt-1 font-medium ${subColor === 'green' ? 'text-[#16A34A]' : 'text-gray-400'}`}>{sub}</p>
          </div>
        ))}
      </div>

      {/* Pipeline */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold text-[#1B3A6B]">Pipeline de Fechamento — Maio 2026</h2>
          <span className="text-xs text-gray-500">{done}/{pipeline.length} etapas concluídas</span>
        </div>
        <div className="flex gap-2">
          {pipeline.map((s, i) => (
            <div key={i} className="flex-1 text-center">
              <div className={`h-2 rounded-full mb-2 ${s.done ? 'bg-[#16A34A]' : i === done ? 'bg-[#EA580C]' : 'bg-gray-200'}`} />
              <p className="text-xs text-gray-500 hidden lg:block">{s.label}</p>
              {s.done && <CheckCircle size={12} className="text-[#16A34A] mx-auto mt-1 hidden lg:block" />}
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Pendências */}
        <div className="lg:col-span-2 bg-white rounded-xl shadow-sm border border-gray-100 p-5">
          <h2 className="font-semibold text-[#1B3A6B] mb-4">Pendências que requerem atenção</h2>
          {pendencias.length === 0 ? (
            <div className="flex items-center gap-2 text-[#16A34A] py-4">
              <CheckCircle size={18} />
              <span className="text-sm font-medium">Nenhuma pendência. Tudo automatizado!</span>
            </div>
          ) : (
            <div className="space-y-3">
              {pendencias.map((p, i) => (
                <div key={i} className={`flex items-start gap-3 p-3 rounded-lg border-l-4 ${p.urgencia === 'error' ? 'border-[#DC2626] bg-red-50' : 'border-[#EA580C] bg-orange-50'}`}>
                  <AlertTriangle size={16} className={p.urgencia === 'error' ? 'text-[#DC2626] mt-0.5' : 'text-[#EA580C] mt-0.5'} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-0.5">
                      <span className="text-xs font-medium text-gray-600">{p.tipo}</span>
                      <Badge variant={p.urgencia === 'error' ? 'error' : 'warning'}>{p.cliente}</Badge>
                    </div>
                    <p className="text-sm text-gray-700">{p.detalhe}</p>
                  </div>
                  <button className="text-xs text-[#0EA5E9] hover:underline shrink-0">Resolver</button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Vencimentos */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
          <h2 className="font-semibold text-[#1B3A6B] mb-4 flex items-center gap-2">
            <Calendar size={16} />
            Próximos Vencimentos
          </h2>
          <div className="space-y-3">
            {vencimentos.map((v, i) => (
              <div key={i} className="flex items-center gap-3">
                <div className="w-10 h-10 bg-red-50 rounded-lg flex flex-col items-center justify-center shrink-0">
                  <span className="text-xs font-bold text-[#DC2626] leading-none">{v.data.split('/')[0]}</span>
                  <span className="text-[10px] text-red-400">/{v.data.split('/')[1]}</span>
                </div>
                <div>
                  <p className="text-xs font-medium text-[#1B3A6B]">{v.obrigacao}</p>
                  <p className="text-xs text-gray-400">{v.cliente}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Gráfico faturamento */}
        <div className="lg:col-span-2 bg-white rounded-xl shadow-sm border border-gray-100 p-5">
          <h2 className="font-semibold text-[#1B3A6B] mb-4">Faturamento da Carteira — últimos 6 meses (R$ mil)</h2>
          <div className="flex items-end gap-3 h-32">
            {faturamento.map((f) => (
              <div key={f.mes} className="flex-1 flex flex-col items-center gap-1">
                <span className="text-xs text-gray-400">{f.val}k</span>
                <div className="w-full bg-[#0EA5E9] rounded-t-md transition-all" style={{ height: `${(f.val / max) * 90}%` }} />
                <span className="text-xs text-gray-400">{f.mes}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Inadimplência */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
          <h2 className="font-semibold text-[#1B3A6B] mb-4">Inadimplência</h2>
          <div className="space-y-3">
            {inadimplencia.map((c, i) => (
              <div key={i} className={`p-3 rounded-lg border ${c.status === 'error' ? 'border-red-200 bg-red-50' : 'border-orange-200 bg-orange-50'}`}>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-medium text-gray-700 truncate">{c.cliente}</span>
                  <span className={`text-xs font-bold ${c.status === 'error' ? 'text-[#DC2626]' : 'text-[#EA580C]'}`}>{c.valor}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={c.status === 'error' ? 'error' : 'warning'}>{c.dias} dias</Badge>
                  {c.status === 'error' && <TrendingDown size={12} className="text-[#DC2626]" />}
                </div>
              </div>
            ))}
          </div>
          <button className="w-full mt-4 text-xs text-[#0EA5E9] hover:underline">Ver todas as cobranças →</button>
        </div>
      </div>
    </div>
  )
}
