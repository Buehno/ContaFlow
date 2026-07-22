'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { ChevronRight, ChevronLeft, Check, Zap, Loader2 } from 'lucide-react'
import { auth } from '@/lib/api'
import { setTokens } from '@/lib/auth'

const steps = [
  { label: 'Escritório', title: 'Dados do Escritório', desc: 'Informações básicas para configurar sua conta' },
  { label: 'Clientes', title: 'Importar Carteira', desc: 'Adicione seus clientes PME para começar' },
  { label: 'Regras', title: 'Regras de Classificação', desc: 'Configure como lançamentos serão categorizados' },
  { label: 'Pronto', title: 'Tudo configurado!', desc: 'Seu primeiro fechamento automatizado está a caminho' },
]

export default function OnboardingPage() {
  const [step, setStep] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const router = useRouter()

  const [form, setForm] = useState({
    nome: '',
    cnpj: '',
    email: '',
    telefone: '',
    password: 'ContaFlow@2026',
  })

  const update = (k: keyof typeof form, v: string) => setForm((p) => ({ ...p, [k]: v }))

  const handleFinish = async () => {
    setLoading(true)
    setError('')
    try {
      const data = await auth.register({
        escritorio_name: form.nome || 'Escritório ContaFlow',
        escritorio_cnpj: form.cnpj.replace(/\D/g, '') || '00000000000100',
        email: form.email || `admin+${Date.now()}@contaflow.app`,
        password: form.password,
        full_name: form.nome,
      })
      setTokens(data.access_token, data.refresh_token)
      setStep(3)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao criar conta')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-2xl">
        <div className="flex items-center gap-2 mb-8">
          <div className="w-8 h-8 bg-[#1B3A6B] rounded-lg flex items-center justify-center">
            <Zap size={16} className="text-white" />
          </div>
          <span className="text-[#1B3A6B] font-bold text-lg">ContaFlow</span>
        </div>

        {/* Stepper */}
        <div className="flex items-center mb-8">
          {steps.map((s, i) => (
            <div key={i} className="flex items-center flex-1 last:flex-none">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => i < step && setStep(i)}
                  className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold transition-colors ${
                    i < step ? 'bg-[#16A34A] text-white' : i === step ? 'bg-[#0EA5E9] text-white' : 'bg-gray-200 text-gray-500'
                  }`}
                >
                  {i < step ? <Check size={14} /> : i + 1}
                </button>
                <span className={`text-sm font-medium hidden sm:block ${i === step ? 'text-[#1B3A6B]' : 'text-gray-400'}`}>
                  {s.label}
                </span>
              </div>
              {i < steps.length - 1 && (
                <div className={`flex-1 h-0.5 mx-3 ${i < step ? 'bg-[#16A34A]' : 'bg-gray-200'}`} />
              )}
            </div>
          ))}
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="h-1 bg-[#0EA5E9] transition-all duration-300" style={{ width: `${((step + 1) / steps.length) * 100}%` }} />

          <div className="p-8">
            <h2 className="text-xl font-bold text-[#1B3A6B] mb-1">{steps[step].title}</h2>
            <p className="text-gray-500 text-sm mb-6">{steps[step].desc}</p>

            {error && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">{error}</div>
            )}

            {step === 0 && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Nome do Escritório</label>
                    <input
                      value={form.nome}
                      onChange={(e) => update('nome', e.target.value)}
                      className="w-full border border-gray-200 rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#0EA5E9]"
                      placeholder="Silva & Associados"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">CNPJ</label>
                    <input
                      value={form.cnpj}
                      onChange={(e) => update('cnpj', e.target.value)}
                      className="w-full border border-gray-200 rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#0EA5E9]"
                      placeholder="00.000.000/0001-00"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">E-mail de contato</label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => update('email', e.target.value)}
                    className="w-full border border-gray-200 rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#0EA5E9]"
                    placeholder="admin@escritorio.com.br"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Senha de acesso</label>
                  <input
                    type="password"
                    value={form.password}
                    onChange={(e) => update('password', e.target.value)}
                    className="w-full border border-gray-200 rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#0EA5E9]"
                    placeholder="Mínimo 8 caracteres"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Telefone / WhatsApp</label>
                  <input
                    value={form.telefone}
                    onChange={(e) => update('telefone', e.target.value)}
                    className="w-full border border-gray-200 rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#0EA5E9]"
                    placeholder="(11) 99999-0000"
                  />
                </div>
              </div>
            )}

            {step === 1 && (
              <div className="space-y-4">
                <div className="border-2 border-dashed border-[#0EA5E9] rounded-xl p-8 text-center bg-blue-50">
                  <div className="w-12 h-12 bg-[#0EA5E9]/20 rounded-full flex items-center justify-center mx-auto mb-3">
                    <ChevronRight size={24} className="text-[#0EA5E9]" />
                  </div>
                  <p className="text-sm font-medium text-[#1B3A6B] mb-1">Importar planilha de clientes</p>
                  <p className="text-xs text-gray-500">CSV ou Excel com CNPJ, razão social e e-mail</p>
                  <button className="mt-4 text-xs bg-[#0EA5E9] text-white px-4 py-2 rounded-lg hover:bg-[#0284c7] transition-colors">
                    Selecionar arquivo
                  </button>
                </div>
                <p className="text-xs text-gray-400 text-center">Ou adicione manualmente depois. Você pode pular esta etapa.</p>
                <div className="space-y-2">
                  {['Mercearia do João LTDA', 'Padaria Bom Sabor ME', 'Auto Peças Souza'].map((c) => (
                    <div key={c} className="flex items-center gap-3 p-3 bg-[#F8FAFC] rounded-lg border border-gray-100">
                      <div className="w-8 h-8 bg-[#1B3A6B]/10 rounded-lg flex items-center justify-center text-xs font-bold text-[#1B3A6B]">
                        {c[0]}
                      </div>
                      <div>
                        <p className="text-sm font-medium text-gray-700">{c}</p>
                        <p className="text-xs text-gray-400">Cliente de exemplo</p>
                      </div>
                      <Check size={14} className="ml-auto text-[#16A34A]" />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-4">
                <p className="text-sm text-gray-500">Configure como o agente classifica lançamentos automaticamente.</p>
                {[
                  { desc: 'SALARIO', cat: 'Folha de Pagamento', conf: 'Alta' },
                  { desc: 'ALUGUEL', cat: 'Despesas Fixas', conf: 'Alta' },
                  { desc: 'NF ', cat: 'Compras / Fornecedores', conf: 'Média' },
                ].map((r) => (
                  <div key={r.desc} className="flex items-center gap-3 p-4 border border-gray-100 rounded-xl">
                    <div className="flex-1">
                      <p className="text-xs text-gray-400 mb-0.5">Descrição contém</p>
                      <p className="text-sm font-mono font-medium text-[#1B3A6B]">{r.desc}</p>
                    </div>
                    <ChevronRight size={16} className="text-gray-300" />
                    <div className="flex-1">
                      <p className="text-xs text-gray-400 mb-0.5">Classificar como</p>
                      <p className="text-sm font-medium text-gray-700">{r.cat}</p>
                    </div>
                    <span className={`text-xs px-2 py-0.5 rounded-full ${r.conf === 'Alta' ? 'bg-green-100 text-green-700' : 'bg-orange-100 text-orange-700'}`}>
                      {r.conf}
                    </span>
                  </div>
                ))}
                <button className="w-full border-2 border-dashed border-gray-200 rounded-xl py-3 text-sm text-gray-400 hover:border-[#0EA5E9] hover:text-[#0EA5E9] transition-colors">
                  + Adicionar regra personalizada
                </button>
              </div>
            )}

            {step === 3 && (
              <div className="text-center py-6">
                <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Check size={40} className="text-[#16A34A]" />
                </div>
                <h3 className="text-2xl font-bold text-[#1B3A6B] mb-2">Escritório configurado!</h3>
                <p className="text-gray-500 text-sm mb-6">
                  Importe os extratos bancários dos seus clientes para iniciar o primeiro fechamento automatizado.
                </p>
                <div className="grid grid-cols-3 gap-4 mb-6">
                  {[
                    { label: 'Clientes importados', value: '3' },
                    { label: 'Regras configuradas', value: '3' },
                    { label: 'Pronto em', value: '< 5min' },
                  ].map(({ label, value }) => (
                    <div key={label} className="bg-[#F8FAFC] rounded-xl p-4">
                      <p className="text-2xl font-bold text-[#0EA5E9]">{value}</p>
                      <p className="text-xs text-gray-500 mt-1">{label}</p>
                    </div>
                  ))}
                </div>
                <button
                  onClick={() => router.push('/dashboard')}
                  className="inline-block bg-[#1B3A6B] text-white px-8 py-3 rounded-xl font-medium hover:bg-[#162f58] transition-colors"
                >
                  Ir para o Dashboard
                </button>
              </div>
            )}
          </div>

          {step < 3 && (
            <div className="px-8 py-4 border-t border-gray-100 flex items-center justify-between">
              <button
                onClick={() => setStep(Math.max(0, step - 1))}
                disabled={step === 0}
                className="flex items-center gap-1 text-sm text-gray-400 hover:text-gray-600 disabled:opacity-30 transition-colors"
              >
                <ChevronLeft size={16} />
                Voltar
              </button>
              <span className="text-xs text-gray-400">Passo {step + 1} de {steps.length}</span>
              {step === steps.length - 2 ? (
                <button
                  onClick={handleFinish}
                  disabled={loading}
                  className="flex items-center gap-1 text-sm font-medium text-white bg-[#16A34A] hover:bg-[#15803d] disabled:opacity-60 px-5 py-2 rounded-lg transition-colors"
                >
                  {loading ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                  Concluir
                </button>
              ) : (
                <button
                  onClick={() => setStep(Math.min(steps.length - 1, step + 1))}
                  className="flex items-center gap-1 text-sm font-medium text-white bg-[#0EA5E9] hover:bg-[#0284c7] px-5 py-2 rounded-lg transition-colors"
                >
                  Próximo
                  <ChevronRight size={16} />
                </button>
              )}
            </div>
          )}
        </div>

        <p className="text-center text-xs text-gray-400 mt-6">
          Já tem uma conta?{' '}
          <Link href="/login" className="text-[#0EA5E9] hover:underline">Fazer login</Link>
        </p>
      </div>
    </div>
  )
}
