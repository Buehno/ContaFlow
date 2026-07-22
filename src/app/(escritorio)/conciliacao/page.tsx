'use client'

import { useEffect, useState } from 'react'
import { Bot, CheckCircle, Plus, RotateCcw, Loader2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { reconciliation as reconciliationApi } from '@/lib/api'

type DivType = 'falta_sistema' | 'falta_extrato'

type Divergencia = {
  id: string
  data: string
  descricao: string
  valor: string
  tipo: DivType
  sugestao: string
}

type ReconData = {
  total: number
  conciliated: number
  divergences: Divergencia[]
}

const MOCK: ReconData = {
  total: 487,
  conciliated: 485,
  divergences: [
    {
      id: '1',
      data: '10/05/2026',
      descricao: 'TED RECEBIDO CLIENTE ANTIGO QUITACAO',
      valor: 'R$ 8.200,00',
      tipo: 'falta_sistema',
      sugestao: 'Incluir como Receita de Serviços no sistema contábil',
    },
    {
      id: '2',
      data: '15/05/2026',
      descricao: 'NOTA FISCAL 4521 - MATERIAL ESCRITORIO',
      valor: 'R$ 340,00',
      tipo: 'falta_extrato',
      sugestao: 'Estornar lançamento ou aguardar débito bancário em até 3 dias úteis',
    },
  ],
}

const conciliadosDemo = [
  { data: '01/05/2026', descricao: 'SALARIO FUNCIONARIOS', valor: 'R$ 12.400,00' },
  { data: '05/05/2026', descricao: 'ALUGUEL SEDE 05/2026', valor: 'R$ 3.800,00' },
  { data: '08/05/2026', descricao: 'NF 4519 FORNECEDOR PRIMARIO', valor: 'R$ 6.750,00' },
  { data: '12/05/2026', descricao: 'PIX RECEBIDO CLIENTE A', valor: 'R$ 15.200,00' },
  { data: '18/05/2026', descricao: 'BOLETO CONTA LUZ', valor: 'R$ 890,00' },
]

export default function ConciliacaoPage() {
  const [data, setData] = useState<ReconData>(MOCK)
  const [resolvidos, setResolvidos] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState<string | null>(null)

  useEffect(() => {
    reconciliationApi.get({ month_ref: '2026-05' }).then((res) => {
      setData({
        total: res.total_bank,
        conciliated: res.conciliated,
        divergences: res.divergence_details.map((d) => ({
          id: d.id,
          data: d.data,
          descricao: d.descricao,
          valor: d.valor,
          tipo: d.tipo as DivType,
          sugestao: d.sugestao,
        })),
      })
    }).catch(() => {}).finally(() => setLoading(false))
  }, [])

  const handleResolver = async (div: Divergencia) => {
    setSaving(div.id)
    try {
      const action = div.tipo === 'falta_sistema' ? 'incluir' : 'estornar'
      await reconciliationApi.resolve(div.id, action)
    } catch { /* fallback */ }
    setSaving(null)
    setResolvidos((p) => [...p, div.id])
  }

  const pendentesDiv = data.divergences.filter((d) => !resolvidos.includes(d.id))
  const conciliadosCount = data.conciliated + resolvidos.length
  const pct = Math.round((conciliadosCount / data.total) * 100)

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#1B3A6B]">Conciliação Bancária</h1>
          <p className="text-gray-500 text-sm">Auto Peças Souza — Maio 2026</p>
        </div>
        {loading && <Loader2 size={16} className="text-[#0EA5E9] animate-spin" />}
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
        <div className="flex items-center justify-between mb-2">
          <span className="text-sm font-medium text-gray-700">Conciliados automaticamente</span>
          <span className="text-sm font-bold" style={{ color: pct > 98 ? '#16A34A' : '#EA580C' }}>
            {conciliadosCount}/{data.total} ({pct}%)
          </span>
        </div>
        <div className="w-full bg-gray-100 rounded-full h-3 flex overflow-hidden">
          <div className="bg-[#16A34A] h-3 transition-all" style={{ width: `${pct}%` }} />
          {pendentesDiv.length > 0 && (
            <div className="bg-[#EA580C] h-3 transition-all" style={{ width: `${(pendentesDiv.length / data.total) * 100}%` }} />
          )}
        </div>
        <p className="text-xs text-gray-400 mt-2">
          {pendentesDiv.length} divergência{pendentesDiv.length !== 1 ? 's' : ''} pendente{pendentesDiv.length !== 1 ? 's' : ''} de resolução humana
        </p>
      </div>

      {pendentesDiv.length > 0 && (
        <div className="space-y-4">
          <h2 className="font-semibold text-[#1B3A6B]">Divergências para Resolução</h2>
          {pendentesDiv.map((d) => (
            <div
              key={d.id}
              className={`bg-white rounded-xl shadow-sm border-l-4 overflow-hidden ${
                d.tipo === 'falta_sistema' ? 'border-[#EA580C]' : 'border-[#DC2626]'
              }`}
            >
              <div className="p-5">
                <div className="grid grid-cols-2 gap-4 mb-4">
                  <div className="bg-blue-50 rounded-xl p-4 border border-blue-100">
                    <p className="text-xs font-medium text-[#0EA5E9] mb-2 uppercase tracking-wide">Extrato Bancário</p>
                    {d.tipo === 'falta_sistema' ? (
                      <>
                        <p className="text-sm font-mono text-gray-700">{d.descricao}</p>
                        <p className="text-lg font-bold text-[#1B3A6B] mt-2">{d.valor}</p>
                        <p className="text-xs text-gray-400">{d.data}</p>
                      </>
                    ) : (
                      <div className="flex items-center gap-2 text-gray-400">
                        <span className="text-sm">Sem correspondência</span>
                      </div>
                    )}
                  </div>

                  <div className="bg-purple-50 rounded-xl p-4 border border-purple-100">
                    <p className="text-xs font-medium text-purple-600 mb-2 uppercase tracking-wide">Sistema Contábil</p>
                    {d.tipo === 'falta_extrato' ? (
                      <>
                        <p className="text-sm font-mono text-gray-700">{d.descricao}</p>
                        <p className="text-lg font-bold text-[#1B3A6B] mt-2">{d.valor}</p>
                        <p className="text-xs text-gray-400">{d.data}</p>
                      </>
                    ) : (
                      <div className="flex items-center gap-2 text-gray-400">
                        <span className="text-sm">Não lançado no sistema</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-start gap-3 p-3 bg-[#F8FAFC] rounded-lg border border-gray-100 mb-4">
                  <Bot size={16} className="text-[#0EA5E9] mt-0.5 shrink-0" />
                  <div>
                    <p className="text-xs text-[#0EA5E9] font-medium">Sugestão do agente</p>
                    <p className="text-sm text-gray-700 mt-0.5">{d.sugestao}</p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <Badge variant={d.tipo === 'falta_sistema' ? 'warning' : 'error'}>
                    {d.tipo === 'falta_sistema' ? 'Falta no sistema' : 'Falta no extrato'}
                  </Badge>
                  <div className="flex gap-2 ml-auto">
                    <button
                      onClick={() => handleResolver(d)}
                      disabled={saving === d.id}
                      className="flex items-center gap-2 px-4 py-2 bg-[#16A34A] text-white rounded-lg text-sm hover:bg-[#15803d] disabled:opacity-60 transition-colors font-medium"
                    >
                      {saving === d.id ? (
                        <Loader2 size={14} className="animate-spin" />
                      ) : d.tipo === 'falta_sistema' ? (
                        <><Plus size={14} /> Incluir no Sistema</>
                      ) : (
                        <><RotateCcw size={14} /> Estornar</>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {pendentesDiv.length === 0 && !loading && (
        <div className="p-4 bg-green-50 rounded-xl border border-green-100 flex items-center gap-3">
          <CheckCircle size={20} className="text-[#16A34A]" />
          <div>
            <p className="text-sm font-bold text-[#16A34A]">Conciliação 100% completa!</p>
            <p className="text-xs text-gray-500">Todos os lançamentos foram reconciliados. Pronto para gerar o balancete.</p>
          </div>
        </div>
      )}

      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="p-4 border-b border-gray-100 flex items-center justify-between">
          <h2 className="font-semibold text-[#1B3A6B]">Lançamentos Conciliados</h2>
          <span className="text-xs text-gray-400">{conciliadosCount} registros</span>
        </div>
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-[#F8FAFC] border-b border-gray-100">
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide">Data</th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide">Descrição</th>
              <th className="text-right px-4 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide">Valor</th>
              <th className="text-center px-4 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide">Status</th>
            </tr>
          </thead>
          <tbody>
            {conciliadosDemo.map((c, i) => (
              <tr key={i} className={`border-b border-gray-50 ${i % 2 === 1 ? 'bg-[#F8FAFC]/50' : ''}`}>
                <td className="px-4 py-3 text-gray-500 whitespace-nowrap">{c.data}</td>
                <td className="px-4 py-3 text-gray-700 font-mono text-xs">{c.descricao}</td>
                <td className="px-4 py-3 text-right font-medium text-gray-800">{c.valor}</td>
                <td className="px-4 py-3 text-center">
                  <Badge variant="success"><CheckCircle size={10} /><span className="ml-1">OK</span></Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
