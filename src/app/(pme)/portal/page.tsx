'use client'

import { Suspense, useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { TrendingUp, TrendingDown, CheckCircle, AlertCircle, MessageCircle, Phone, Send, Loader2 } from 'lucide-react'
import { portal as portalApi } from '@/lib/api'

type PortalData = {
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
}

const MOCK: PortalData = {
  empresa: 'Mercearia do João LTDA',
  cnpj: '12.345.678/0001-00',
  mes: 'Maio 2026',
  faturamento: 128000,
  despesas: 89600,
  resultado: 38400,
  varFat: 23,
  varDesp: 8,
  varRes: 41,
  impostos: [
    { nome: 'DAS MEI', valor: 'R$ 74,40', venc: '20/05', status: 'pago' },
    { nome: 'DARF IRPJ', valor: 'R$ 890,00', venc: '25/05', status: 'pendente' },
    { nome: 'ISS Municipal', valor: 'R$ 320,00', venc: '10/05', status: 'pago' },
  ],
  historico: [
    { mes: 'Dez', val: 82 }, { mes: 'Jan', val: 95 }, { mes: 'Fev', val: 88 },
    { mes: 'Mar', val: 112 }, { mes: 'Abr', val: 104 }, { mes: 'Mai', val: 128 },
  ],
}

const quickAnswers = [
  'Qual foi meu produto mais vendido?',
  'Quando posso pagar um pró-labore?',
  'Estou no lucro este mês?',
]

function fmt(val: number) {
  if (val >= 1000) return `R$ ${(val / 1000).toFixed(1).replace('.', ',')}k`
  return `R$ ${val.toLocaleString('pt-BR')}`
}

function PortalContent() {
  const searchParams = useSearchParams()
  const token = searchParams.get('token') ?? ''

  const [data, setData] = useState<PortalData>(MOCK)
  const [loading, setLoading] = useState(!!token)
  const [msg, setMsg] = useState('')
  const [chat, setChat] = useState<{ from: 'user' | 'ai'; text: string }[]>([])

  useEffect(() => {
    if (!token) return
    portalApi.byToken(token).then((res) => {
      setData(res)
    }).catch(() => {}).finally(() => setLoading(false))
  }, [token])

  const max = Math.max(...data.historico.map((h) => h.val))

  const enviar = (texto: string) => {
    if (!texto.trim()) return
    setChat((p) => [
      ...p,
      { from: 'user', text: texto },
      { from: 'ai', text: 'Analisando seus dados de maio... Vou responder em instantes.' },
    ])
    setMsg('')
  }

  if (loading) {
    return (
      <div className="max-w-lg mx-auto min-h-screen flex items-center justify-center">
        <Loader2 size={32} className="text-[#0EA5E9] animate-spin" />
      </div>
    )
  }

  return (
    <>
    <div className="max-w-lg mx-auto min-h-screen flex flex-col">
      <div className="bg-[#1B3A6B] text-white px-5 pt-8 pb-6">
        <p className="text-white/60 text-xs mb-1">Relatório de</p>
        <h1 className="text-xl font-bold">{data.empresa}</h1>
        <p className="text-white/60 text-sm">{data.mes} · CNPJ {data.cnpj}</p>
      </div>

      <div className="flex-1 px-4 py-5 space-y-4">
        <div className="grid grid-cols-3 gap-3">
          {[
            { label: 'Faturamento', value: fmt(data.faturamento), v: data.varFat, pos: data.varFat >= 0 },
            { label: 'Despesas', value: fmt(data.despesas), v: data.varDesp, pos: data.varDesp < 0 },
            { label: 'Resultado', value: fmt(data.resultado), v: data.varRes, pos: data.varRes >= 0 },
          ].map(({ label, value, v, pos }) => (
            <div key={label} className="bg-white rounded-xl p-4 shadow-sm border border-gray-100 text-center">
              <p className="text-xs text-gray-400 mb-1">{label}</p>
              <p className="text-base font-bold text-[#1B3A6B] leading-tight">{value}</p>
              <div className={`flex items-center justify-center gap-0.5 mt-1 text-xs font-medium ${pos ? 'text-[#16A34A]' : 'text-[#DC2626]'}`}>
                {pos ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
                {Math.abs(v)}%
              </div>
            </div>
          ))}
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
          <h2 className="font-semibold text-[#1B3A6B] text-sm mb-3">Impostos do Mês</h2>
          <div className="space-y-2">
            {data.impostos.map((imp) => (
              <div key={imp.nome} className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  {imp.status === 'pago' ? (
                    <CheckCircle size={14} className="text-[#16A34A] shrink-0" />
                  ) : (
                    <AlertCircle size={14} className="text-[#EA580C] shrink-0" />
                  )}
                  <div>
                    <p className="text-sm font-medium text-gray-700">{imp.nome}</p>
                    <p className="text-xs text-gray-400">Venc. {imp.venc}</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-sm font-bold text-[#1B3A6B]">{imp.valor}</p>
                  <span className={`text-xs font-medium ${imp.status === 'pago' ? 'text-[#16A34A]' : 'text-[#EA580C]'}`}>
                    {imp.status === 'pago' ? 'Pago' : 'Pendente'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
          <h2 className="font-semibold text-[#1B3A6B] text-sm mb-3">Faturamento — 6 meses (R$ mil)</h2>
          <div className="flex items-end gap-2 h-24">
            {data.historico.map((h, i) => (
              <div key={i} className="flex-1 flex flex-col items-center gap-1">
                <div
                  className={`w-full rounded-t-md transition-all ${i === data.historico.length - 1 ? 'bg-[#0EA5E9]' : 'bg-[#0EA5E9]/30'}`}
                  style={{ height: `${(h.val / max) * 80}%` }}
                />
                <span className="text-[10px] text-gray-400">{h.mes}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="px-4 py-3 border-b border-gray-100 flex items-center gap-2">
            <div className="w-7 h-7 bg-[#0EA5E9] rounded-full flex items-center justify-center">
              <MessageCircle size={14} className="text-white" />
            </div>
            <div>
              <p className="text-sm font-semibold text-[#1B3A6B]">Assistente Financeiro</p>
              <p className="text-xs text-gray-400">Pergunte sobre seu negócio</p>
            </div>
          </div>

          <div className="p-4 space-y-3 max-h-48 overflow-y-auto">
            {chat.length === 0 && (
              <p className="text-xs text-gray-400 text-center py-2">Faça uma pergunta sobre suas finanças</p>
            )}
            {chat.map((m, i) => (
              <div key={i} className={`flex ${m.from === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[80%] px-3 py-2 rounded-xl text-sm ${m.from === 'user' ? 'bg-[#0EA5E9] text-white' : 'bg-[#F8FAFC] text-gray-700 border border-gray-100'}`}>
                  {m.text}
                </div>
              </div>
            ))}
          </div>

          {chat.length === 0 && (
            <div className="px-4 pb-3 flex gap-2 flex-wrap">
              {quickAnswers.map((q) => (
                <button
                  key={q}
                  onClick={() => enviar(q)}
                  className="text-xs bg-[#F8FAFC] border border-gray-200 text-gray-600 px-3 py-1.5 rounded-full hover:border-[#0EA5E9] hover:text-[#0EA5E9] transition-colors"
                >
                  {q}
                </button>
              ))}
            </div>
          )}

          <div className="px-3 pb-3 flex gap-2">
            <input
              value={msg}
              onChange={(e) => setMsg(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && enviar(msg)}
              placeholder="Ex: qual foi meu produto mais vendido?"
              className="flex-1 border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#0EA5E9]"
            />
            <button
              onClick={() => enviar(msg)}
              className="w-9 h-9 bg-[#0EA5E9] rounded-lg flex items-center justify-center hover:bg-[#0284c7] transition-colors"
            >
              <Send size={14} className="text-white" />
            </button>
          </div>
        </div>

        <button className="w-full flex items-center justify-center gap-2 bg-[#1B3A6B] hover:bg-[#162f58] text-white py-3.5 rounded-xl font-medium transition-colors">
          <Phone size={16} />
          Falar com meu Contador
        </button>

        <p className="text-center text-xs text-gray-400 pb-4">
          Relatório gerado por ContaFlow · Silva &amp; Associados
        </p>
      </div>
    </div>
    </>
  )
}

export default function PortalPmePage() {
  return (
    <Suspense fallback={
      <div className="max-w-lg mx-auto min-h-screen flex items-center justify-center">
        <Loader2 size={32} className="text-[#0EA5E9] animate-spin" />
      </div>
    }>
      <PortalContent />
    </Suspense>
  )
}
