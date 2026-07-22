'use client'

import { useEffect, useState } from 'react'
import { Bot, ChevronLeft, ChevronRight, CheckCircle, X, Edit3, Loader2 } from 'lucide-react'
import { classifications as classApi } from '@/lib/api'

type ReviewItem = {
  id: string
  descricao: string
  valor: string
  tipo: string
  data: string
  cliente: string
  sugestao: string
  confianca: number
}

const MOCK_ITEMS: ReviewItem[] = [
  { id: '1', data: '03/05/2026', descricao: 'PIX RECEBIDO JOAO FERREIRA SILVA 38721049015', valor: 'R$ 4.500,00', tipo: 'crédito', sugestao: 'Receita de Serviços', confianca: 62, cliente: 'Padaria Bom Sabor ME' },
  { id: '2', data: '07/05/2026', descricao: 'TED ENVIADO FORNECEDOR EMBALAGENS DO BRASIL LTDA', valor: 'R$ 2.380,00', tipo: 'débito', sugestao: 'Compras / Fornecedores', confianca: 83, cliente: 'Padaria Bom Sabor ME' },
  { id: '3', data: '12/05/2026', descricao: 'BOLETO VIVO TELEFONIA 05/2026', valor: 'R$ 289,90', tipo: 'débito', sugestao: 'Despesas Administrativas', confianca: 51, cliente: 'Auto Peças Souza' },
]

const CATEGORIAS = [
  'Receita de Serviços', 'Receita de Vendas', 'Compras / Fornecedores',
  'Folha de Pagamento', 'Despesas Fixas', 'Despesas Administrativas',
  'Impostos e Taxas', 'Outros',
]

export default function RevisaoPage() {
  const [items, setItems] = useState<ReviewItem[]>(MOCK_ITEMS)
  const [autoAprovados, setAutoAprovados] = useState(87)
  const [idx, setIdx] = useState(0)
  const [aprovados, setAprovados] = useState<string[]>([])
  const [rejeitados, setRejeitados] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    classApi.reviewQueue().then((res) => {
      if (res.pending.length > 0) {
        setItems(res.pending.map((p) => ({
          id: p.id,
          descricao: p.transaction?.description || '',
          valor: `R$ ${Number(p.transaction?.amount || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`,
          tipo: Number(p.transaction?.amount || 0) >= 0 ? 'crédito' : 'débito',
          data: p.transaction?.date || '',
          cliente: p.transaction?.cnpj_cliente || '',
          sugestao: p.category,
          confianca: Number(p.confidence),
        })))
        setAutoAprovados(Math.round(res.auto_approved_pct))
      }
    }).catch(() => {}).finally(() => setLoading(false))
  }, [])

  const total = items.length
  const atual = items[idx]
  const revisao = 100 - autoAprovados
  const done = aprovados.length + rejeitados.length

  const handleAprovar = async () => {
    setSaving(true)
    try {
      await classApi.review(atual.id, { is_approved: true })
    } catch { /* fallback */ }
    setSaving(false)
    setAprovados((p) => [...p, atual.id])
    if (idx < total - 1) setIdx(idx + 1)
  }

  const handleRejeitar = async () => {
    setSaving(true)
    try {
      await classApi.review(atual.id, { is_approved: false })
    } catch { /* fallback */ }
    setSaving(false)
    setRejeitados((p) => [...p, atual.id])
    if (idx < total - 1) setIdx(idx + 1)
  }

  const handleAprovarTodos = async () => {
    const ids = items.map((i) => i.id)
    try { await classApi.batchApprove(ids) } catch { /* fallback */ }
    setAprovados(ids)
  }

  if (!atual) return null

  const confColor = atual.confianca >= 80 ? '#16A34A' : atual.confianca >= 65 ? '#EA580C' : '#DC2626'
  const bordColor = atual.confianca >= 80 ? 'border-[#16A34A]' : atual.confianca >= 65 ? 'border-[#EA580C]' : 'border-[#DC2626]'

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#1B3A6B]">Revisão de Classificações</h1>
          <p className="text-gray-500 text-sm">{total} lançamentos aguardam revisão humana</p>
        </div>
        {loading && <Loader2 size={16} className="text-[#0EA5E9] animate-spin" />}
      </div>

      {/* Barra geral */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
        <div className="flex items-center justify-between mb-2">
          <span className="text-sm font-medium text-gray-700">Classificados automaticamente</span>
          <span className="text-sm font-bold text-[#16A34A]">{autoAprovados}%</span>
        </div>
        <div className="w-full bg-gray-100 rounded-full h-3 flex overflow-hidden">
          <div className="bg-[#16A34A] h-3" style={{ width: `${autoAprovados}%` }} />
          <div className="bg-[#EA580C] h-3" style={{ width: `${revisao}%` }} />
        </div>
        <div className="flex gap-4 mt-2 text-xs text-gray-500">
          <span className="flex items-center gap-1"><span className="w-2 h-2 bg-[#16A34A] rounded-full inline-block" />Automático ({autoAprovados}%)</span>
          <span className="flex items-center gap-1"><span className="w-2 h-2 bg-[#EA580C] rounded-full inline-block" />Revisão humana ({revisao}%)</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
        {/* Lista lateral */}
        <div className="lg:col-span-1 space-y-2">
          <p className="text-xs font-medium text-gray-500 uppercase tracking-wide px-1">Pendentes</p>
          {items.map((l, i) => {
            const isAprov = aprovados.includes(l.id)
            const isRej = rejeitados.includes(l.id)
            return (
              <button
                key={l.id}
                onClick={() => setIdx(i)}
                className={`w-full text-left p-3 rounded-xl border-l-4 transition-colors ${
                  i === idx ? 'bg-[#1B3A6B] text-white border-[#0EA5E9]'
                    : isAprov ? 'bg-green-50 border-[#16A34A]'
                    : isRej ? 'bg-red-50 border-[#DC2626]'
                    : l.confianca < 65 ? 'bg-red-50 border-[#DC2626]'
                    : 'bg-orange-50 border-[#EA580C]'
                }`}
              >
                <p className={`text-xs font-medium truncate ${i === idx ? 'text-white' : 'text-gray-700'}`}>{l.cliente}</p>
                <p className={`text-xs truncate mt-0.5 ${i === idx ? 'text-white/70' : 'text-gray-400'}`}>{l.descricao.slice(0, 30)}…</p>
                <div className="flex items-center gap-1 mt-1">
                  {isAprov && <CheckCircle size={10} className="text-[#16A34A]" />}
                  {isRej && <X size={10} className="text-[#DC2626]" />}
                  <span className={`text-[10px] font-bold ${i === idx ? 'text-white' : ''}`} style={{ color: i === idx ? undefined : confColor }}>
                    {l.confianca}% confiança
                  </span>
                </div>
              </button>
            )
          })}
        </div>

        {/* Card principal */}
        <div className="lg:col-span-3">
          <div className={`bg-white rounded-xl shadow-sm border-l-4 ${bordColor} border-t border-r border-b border-gray-100 overflow-hidden`}>
            <div className="p-6">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-gray-400 uppercase">Lançamento {idx + 1} de {total}</span>
                  <span className="text-xs font-bold px-2 py-0.5 rounded-full text-white" style={{ background: confColor }}>
                    {atual.confianca}% confiança
                  </span>
                </div>
                <span className={`text-xs px-2 py-1 rounded-full ${atual.tipo === 'crédito' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                  {atual.tipo}
                </span>
              </div>

              <div className="bg-[#F8FAFC] rounded-xl p-4 mb-4">
                <p className="text-xs text-gray-400 mb-1">Descrição no extrato</p>
                <p className="font-mono text-sm text-gray-800">{atual.descricao}</p>
                <div className="flex gap-6 mt-3">
                  <div><p className="text-xs text-gray-400">Data</p><p className="text-sm font-medium text-gray-700">{atual.data}</p></div>
                  <div><p className="text-xs text-gray-400">Valor</p><p className="text-sm font-bold text-[#1B3A6B]">{atual.valor}</p></div>
                  <div><p className="text-xs text-gray-400">Cliente</p><p className="text-sm font-medium text-gray-700">{atual.cliente}</p></div>
                </div>
              </div>

              <div className="flex items-start gap-3 p-4 bg-blue-50 rounded-xl border border-blue-100 mb-4">
                <Bot size={18} className="text-[#0EA5E9] mt-0.5 shrink-0" />
                <div>
                  <p className="text-xs text-[#0EA5E9] font-medium mb-1">Sugestão do agente de IA</p>
                  <p className="text-sm font-semibold text-[#1B3A6B]">{atual.sugestao}</p>
                  <p className="text-xs text-gray-500 mt-0.5">Baseado em padrão histórico e descrição do lançamento</p>
                </div>
              </div>

              <div>
                <p className="text-xs font-medium text-gray-500 mb-2 flex items-center gap-1"><Edit3 size={12} />Corrigir classificação (opcional)</p>
                <select className="w-full border border-gray-200 rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#0EA5E9]">
                  <option value="">Usar sugestão do agente: {atual.sugestao}</option>
                  {CATEGORIAS.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
            </div>

            <div className="px-6 py-4 bg-[#F8FAFC] border-t border-gray-100 flex items-center justify-between">
              <div className="flex gap-2">
                <button onClick={() => setIdx(Math.max(0, idx - 1))} disabled={idx === 0} className="p-2 rounded-lg border border-gray-200 hover:bg-white disabled:opacity-30 transition-colors">
                  <ChevronLeft size={16} />
                </button>
                <button onClick={() => setIdx(Math.min(total - 1, idx + 1))} disabled={idx === total - 1} className="p-2 rounded-lg border border-gray-200 hover:bg-white disabled:opacity-30 transition-colors">
                  <ChevronRight size={16} />
                </button>
              </div>
              <div className="flex gap-3">
                <button onClick={handleRejeitar} disabled={saving} className="flex items-center gap-2 px-4 py-2 border border-[#DC2626] text-[#DC2626] rounded-lg text-sm hover:bg-red-50 disabled:opacity-60 transition-colors">
                  <X size={14} />Rejeitar
                </button>
                <button onClick={handleAprovar} disabled={saving} className="flex items-center gap-2 px-5 py-2 bg-[#16A34A] text-white rounded-lg text-sm hover:bg-[#15803d] disabled:opacity-60 transition-colors font-medium">
                  {saving ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle size={14} />}
                  Aceitar Sugestão
                </button>
              </div>
            </div>
          </div>

          {done < total && (
            <div className="mt-4 p-4 bg-[#1B3A6B]/5 rounded-xl border border-[#1B3A6B]/10 flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-[#1B3A6B]">Aprovar todos em lote</p>
                <p className="text-xs text-gray-500">Aceita a sugestão do agente para todos os {total - done} lançamentos restantes</p>
              </div>
              <button onClick={handleAprovarTodos} className="text-sm font-medium text-white bg-[#1B3A6B] hover:bg-[#162f58] px-4 py-2 rounded-lg transition-colors">
                Aceitar Todos em Lote
              </button>
            </div>
          )}

          {done === total && (
            <div className="mt-4 p-4 bg-green-50 rounded-xl border border-green-100 flex items-center gap-3">
              <CheckCircle size={20} className="text-[#16A34A]" />
              <div>
                <p className="text-sm font-bold text-[#16A34A]">Todos os lançamentos revisados!</p>
                <p className="text-xs text-gray-500">O agente pode seguir para a etapa de conciliação bancária.</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
