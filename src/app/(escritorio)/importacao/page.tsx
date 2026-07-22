'use client'

import { useEffect, useRef, useState } from 'react'
import { Upload, CheckCircle, AlertCircle, Loader2, Wifi, Filter, Clock } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { clients as clientsApi, transactions } from '@/lib/api'

type Status = 'concluido' | 'processando' | 'erro' | 'pendente'

type ClienteRow = {
  id: string
  nome: string
  cnpj: string
  banco: string
  status: Status
  progresso?: number
  erro?: string
}

const MOCK_CLIENTES: ClienteRow[] = [
  { id: '1', nome: 'Mercearia do João LTDA', cnpj: '12.345.678/0001-00', banco: 'Bradesco', status: 'concluido' },
  { id: '2', nome: 'Padaria Bom Sabor ME', cnpj: '23.456.789/0001-11', banco: 'Itaú', status: 'processando', progresso: 67 },
  { id: '3', nome: 'Auto Peças Souza', cnpj: '34.567.890/0001-22', banco: 'Bradesco', status: 'concluido' },
  { id: '4', nome: 'Tech Solutions ME', cnpj: '45.678.901/0001-33', banco: 'Nubank', status: 'erro', erro: 'Falha OCR: PDF corrompido' },
  { id: '5', nome: 'Eventos & Cia LTDA', cnpj: '56.789.012/0001-44', banco: 'Santander', status: 'processando', progresso: 31 },
  { id: '6', nome: 'Farmácia Popular ME', cnpj: '67.890.123/0001-55', banco: 'BB', status: 'concluido' },
]

const bancos = [
  { nome: 'Bradesco', conectado: true },
  { nome: 'Itaú', conectado: true },
  { nome: 'Santander', conectado: false },
  { nome: 'Nubank', conectado: true },
  { nome: 'BB', conectado: false },
]

const statusConfig: Record<Status, { label: string; badge: 'success' | 'warning' | 'error' | 'info' | 'neutral'; icon: React.ElementType }> = {
  concluido: { label: 'Concluído', badge: 'success', icon: CheckCircle },
  processando: { label: 'Processando', badge: 'info', icon: Loader2 },
  erro: { label: 'Erro', badge: 'error', icon: AlertCircle },
  pendente: { label: 'Pendente', badge: 'neutral', icon: Clock },
}

export default function ImportacaoPage() {
  const [dragging, setDragging] = useState(false)
  const [filtro, setFiltro] = useState<'todos' | Status>('todos')
  const [clientes, setClientes] = useState<ClienteRow[]>(MOCK_CLIENTES)
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    Promise.all([
      clientsApi.list(),
      transactions.summary('2026-05'),
    ]).then(([cls, summary]) => {
      const summaryMap = new Map(summary.map((s) => [s.cnpj_cliente, s.total]))
      setClientes(cls.map((c) => ({
        id: c.id,
        nome: c.razao_social,
        cnpj: c.cnpj,
        banco: c.banco_principal || '—',
        status: summaryMap.has(c.cnpj) ? 'concluido' : 'pendente',
      })))
    }).catch(() => {}).finally(() => setLoading(false))
  }, [])

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return
    const file = files[0]
    const targetCliente = clientes.find((c) => c.status === 'pendente' || c.status === 'erro')
    if (!targetCliente) return
    setUploading(targetCliente.id)
    setClientes((p) => p.map((c) => c.id === targetCliente.id ? { ...c, status: 'processando', progresso: 0 } : c))
    try {
      const cnpjRaw = targetCliente.cnpj.replace(/\D/g, '')
      await transactions.upload(cnpjRaw, file)
      setClientes((p) => p.map((c) => c.id === targetCliente.id ? { ...c, status: 'concluido', progresso: undefined } : c))
    } catch {
      setClientes((p) => p.map((c) => c.id === targetCliente.id ? { ...c, status: 'erro', erro: 'Falha no upload', progresso: undefined } : c))
    } finally {
      setUploading(null)
    }
  }

  const filtrados = filtro === 'todos' ? clientes : clientes.filter((c) => c.status === filtro)
  const concluidos = clientes.filter((c) => c.status === 'concluido').length

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#1B3A6B]">Importação de Extratos</h1>
          <p className="text-gray-500 text-sm">Maio 2026 — {concluidos}/{clientes.length} clientes processados</p>
        </div>
        {(loading || uploading) && <Loader2 size={16} className="text-[#0EA5E9] animate-spin" />}
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-semibold text-[#1B3A6B] flex items-center gap-2">
            <Wifi size={16} />
            Open Banking — Bancos Conectados
          </h2>
          <button className="text-xs text-[#0EA5E9] hover:underline">Gerenciar conexões</button>
        </div>
        <div className="flex gap-3 flex-wrap">
          {bancos.map((b) => (
            <div key={b.nome} className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-sm ${b.conectado ? 'border-green-200 bg-green-50' : 'border-gray-200 bg-gray-50'}`}>
              <div className={`w-2 h-2 rounded-full ${b.conectado ? 'bg-[#16A34A]' : 'bg-gray-300'}`} />
              <span className={b.conectado ? 'text-gray-700' : 'text-gray-400'}>{b.nome}</span>
            </div>
          ))}
        </div>
      </div>

      <div
        onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); handleFiles(e.dataTransfer.files) }}
        className={`border-2 border-dashed rounded-xl p-10 text-center transition-colors ${
          dragging ? 'border-[#0EA5E9] bg-blue-50' : 'border-gray-300 hover:border-[#0EA5E9] hover:bg-blue-50/30'
        }`}
      >
        <div className="w-14 h-14 bg-[#0EA5E9]/10 rounded-full flex items-center justify-center mx-auto mb-3">
          <Upload size={28} className="text-[#0EA5E9]" />
        </div>
        <p className="font-medium text-[#1B3A6B] mb-1">Arraste arquivos ou clique para selecionar</p>
        <p className="text-sm text-gray-400 mb-4">Formatos aceitos: OFX, PDF, XLS — até 50 MB por arquivo</p>
        <label className="cursor-pointer bg-[#0EA5E9] hover:bg-[#0284c7] text-white px-6 py-2.5 rounded-lg text-sm font-medium transition-colors inline-block">
          Selecionar Extratos
          <input
            ref={fileInputRef}
            type="file"
            accept=".ofx,.pdf,.xls,.xlsx"
            multiple
            className="hidden"
            onChange={(e) => handleFiles(e.target.files)}
          />
        </label>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="p-4 border-b border-gray-100 flex items-center gap-3">
          <Filter size={16} className="text-gray-400" />
          <div className="flex gap-2">
            {(['todos', 'concluido', 'processando', 'erro', 'pendente'] as const).map((f) => (
              <button
                key={f}
                onClick={() => setFiltro(f)}
                className={`text-xs px-3 py-1.5 rounded-full capitalize transition-colors ${
                  filtro === f ? 'bg-[#1B3A6B] text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                {f === 'todos' ? 'Todos' : statusConfig[f].label}
              </button>
            ))}
          </div>
        </div>

        <table className="w-full text-sm">
          <thead>
            <tr className="bg-[#F8FAFC] border-b border-gray-100">
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide">Cliente</th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide">CNPJ</th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide">Banco</th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide">Status</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {filtrados.map((c, i) => {
              const cfg = statusConfig[c.status]
              const Icon = cfg.icon
              return (
                <tr key={c.id} className={`border-b border-gray-50 hover:bg-[#F8FAFC] ${i % 2 === 1 ? 'bg-[#F8FAFC]/50' : ''}`}>
                  <td className="px-4 py-3 font-medium text-gray-800">{c.nome}</td>
                  <td className="px-4 py-3 text-gray-500 font-mono text-xs">{c.cnpj}</td>
                  <td className="px-4 py-3 text-gray-600">{c.banco}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <Badge variant={cfg.badge}>
                        <Icon size={10} className={c.status === 'processando' ? 'animate-spin' : ''} />
                        <span className="ml-1">{cfg.label}</span>
                      </Badge>
                      {c.status === 'processando' && c.progresso != null && (
                        <div className="w-16 bg-gray-200 rounded-full h-1.5">
                          <div className="bg-[#0EA5E9] h-1.5 rounded-full" style={{ width: `${c.progresso}%` }} />
                        </div>
                      )}
                    </div>
                    {c.erro && <p className="text-xs text-[#DC2626] mt-0.5">{c.erro}</p>}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {c.status === 'erro' && (
                      <button
                        onClick={() => fileInputRef.current?.click()}
                        className="text-xs text-[#0EA5E9] hover:underline"
                      >
                        Reprocessar
                      </button>
                    )}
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
