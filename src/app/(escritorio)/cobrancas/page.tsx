'use client'

import { useEffect, useState } from 'react'
import { CheckCircle, MessageCircle, AlertTriangle, Clock, Shield, Send, Loader2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { collections as collectApi } from '@/lib/api'

type WhatsStatus = 'lido' | 'entregue' | 'nao_lido'

type Inadimplente = {
  cliente: string
  valor: string
  dias: number
  historico: 'novo' | 'reincidente'
  whats: WhatsStatus
  segundo_contato_enviado: boolean
}

type AcaoAuto = { acao: string; cliente: string; hora: string; status: WhatsStatus }

const whatsConfig: Record<WhatsStatus, { label: string; badge: 'success' | 'info' | 'neutral' }> = {
  lido: { label: 'Lido', badge: 'success' },
  entregue: { label: 'Entregue', badge: 'info' },
  nao_lido: { label: 'Não lido', badge: 'neutral' },
}

export default function CobranasPage() {
  const [acoes, setAcoes] = useState<AcaoAuto[]>([])
  const [inadimplentes, setInadimplentes] = useState<Inadimplente[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    collectApi.list().then((res) => {
      setAcoes(res.acoes_automaticas as AcaoAuto[])
      setInadimplentes(res.inadimplentes as Inadimplente[])
    }).catch(() => {}).finally(() => setLoading(false))
  }, [])

  const handleSegundoContato = async (cliente: string) => {
    try { await collectApi.sendContact(cliente, 'second') } catch { /* fallback */ }
    setInadimplentes((p) => p.map((i) => i.cliente === cliente ? { ...i, segundo_contato_enviado: true } : i))
  }

  const totalInad = inadimplentes.reduce((acc, c) => {
    const v = parseFloat(c.valor.replace('R$ ', '').replace('.', '').replace(',', '.'))
    return acc + (isNaN(v) ? 0 : v)
  }, 0)

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#1B3A6B]">Gestão de Cobranças</h1>
          <p className="text-gray-500 text-sm">{inadimplentes.length} clientes inadimplentes · Total: R$ {totalInad.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</p>
        </div>
        {loading && <Loader2 size={16} className="text-[#0EA5E9] animate-spin" />}
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
        <h2 className="font-semibold text-[#1B3A6B] mb-3 flex items-center gap-2">
          <CheckCircle size={16} className="text-[#16A34A]" />
          Ações Automáticas Realizadas Hoje
        </h2>
        <div className="space-y-2">
          {acoes.map((a, i) => (
            <div key={i} className="flex items-center gap-3 p-3 bg-[#F8FAFC] rounded-lg border border-gray-100">
              <div className="w-2 h-2 bg-[#16A34A] rounded-full shrink-0" />
              <div className="flex-1">
                <span className="text-sm text-gray-700">{a.acao}</span>
                <span className="text-xs text-gray-400 ml-2">— {a.cliente}</span>
              </div>
              <div className="flex items-center gap-2 text-xs text-gray-400">
                <Clock size={11} />
                {a.hora}
                <Badge variant={whatsConfig[a.status as WhatsStatus].badge}>{whatsConfig[a.status as WhatsStatus].label}</Badge>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="p-4 border-b border-gray-100">
          <h2 className="font-semibold text-[#1B3A6B]">Clientes Inadimplentes</h2>
        </div>
        <div className="divide-y divide-gray-50">
          {inadimplentes.map((c, i) => {
            const critico = c.dias >= 45
            return (
              <div key={i} className={`p-4 flex items-center gap-4 ${critico ? 'bg-red-50/50' : ''}`}>
                <div className={`w-12 h-12 rounded-xl flex flex-col items-center justify-center shrink-0 ${critico ? 'bg-[#DC2626] text-white' : 'bg-orange-100 text-[#EA580C]'}`}>
                  <span className="text-sm font-bold">{c.dias}</span>
                  <span className="text-[10px]">dias</span>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <p className="font-medium text-gray-800 truncate">{c.cliente}</p>
                    {critico && <AlertTriangle size={13} className="text-[#DC2626] shrink-0" />}
                    <Badge variant={c.historico === 'reincidente' ? 'error' : 'neutral'}>
                      {c.historico === 'reincidente' ? 'Reincidente' : '1ª vez'}
                    </Badge>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-bold text-[#1B3A6B]">{c.valor}</span>
                    <Badge variant={whatsConfig[c.whats].badge}>
                      <MessageCircle size={10} />
                      <span className="ml-1">WhatsApp: {whatsConfig[c.whats].label}</span>
                    </Badge>
                  </div>
                </div>
                <div className="shrink-0">
                  {c.segundo_contato_enviado ? (
                    <Badge variant="success"><CheckCircle size={10} /><span className="ml-1">2º contato enviado</span></Badge>
                  ) : c.historico === 'reincidente' ? (
                    <button
                      onClick={() => handleSegundoContato(c.cliente)}
                      className="flex items-center gap-1.5 text-xs font-medium text-white bg-[#EA580C] hover:bg-[#c2410c] px-3 py-2 rounded-lg transition-colors"
                    >
                      <Send size={12} />2º Contato
                    </button>
                  ) : (
                    <button className="text-xs text-gray-400 border border-gray-200 px-3 py-2 rounded-lg hover:bg-gray-50 transition-colors">Aguardar</button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </div>

      <div className="flex items-start gap-3 p-4 bg-red-50 border border-red-200 rounded-xl">
        <Shield size={18} className="text-[#DC2626] shrink-0 mt-0.5" />
        <div>
          <p className="text-sm font-bold text-[#DC2626]">Negativação — Requer Aprovação Manual</p>
          <p className="text-sm text-gray-600 mt-0.5">
            Clientes com 45+ dias atingiram o limite. A negativação <strong>nunca é automática</strong> — clique abaixo para revisar antes de autorizar.
          </p>
          <button className="mt-3 text-xs font-medium text-white bg-[#DC2626] hover:bg-[#b91c1c] px-4 py-2 rounded-lg transition-colors">
            Revisar e Aprovar Negativação
          </button>
        </div>
      </div>
    </div>
  )
}
