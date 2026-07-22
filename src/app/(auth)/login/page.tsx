'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Shield, Zap, Building2, Store, Loader2 } from 'lucide-react'
import { auth } from '@/lib/api'
import { setTokens } from '@/lib/auth'

export default function LoginPage() {
  const [tab, setTab] = useState<'escritorio' | 'pme'>('escritorio')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [pmeEmail, setPmeEmail] = useState('')
  const [pmeCode, setPmeCode] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const router = useRouter()

  const handleEscritorioLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')
    try {
      const data = await auth.login(email, password)
      setTokens(data.access_token, data.refresh_token)
      router.push('/dashboard')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao fazer login')
    } finally {
      setLoading(false)
    }
  }

  const handlePmeLogin = (e: React.FormEvent) => {
    e.preventDefault()
    // PME portal accessed via token sent by the accounting firm
    if (pmeCode.trim()) {
      router.push(`/portal?token=${pmeCode.trim()}`)
    } else {
      setError('Informe o código de acesso enviado pelo seu escritório')
    }
  }

  return (
    <div className="min-h-screen flex" style={{ background: 'linear-gradient(135deg, #0f172a 0%, #1B3A6B 60%, #1e40af 100%)' }}>
      {/* Left panel — branding */}
      <div className="hidden lg:flex flex-col justify-between w-1/2 p-12 text-white">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-[#0EA5E9] rounded-xl flex items-center justify-center">
            <Zap size={20} className="text-white" />
          </div>
          <span className="text-2xl font-bold">ContaFlow</span>
        </div>

        <div>
          <h1 className="text-4xl font-bold leading-tight mb-6">
            Do extrato bancário ao relatório executivo — automatizado.
          </h1>
          <p className="text-white/60 text-lg leading-relaxed mb-8">
            Reduza o fechamento contábil de 4 dias para 3 horas. Pipeline automatizado, auditável e seguro com IA.
          </p>
          <div className="grid grid-cols-2 gap-4">
            {[
              { value: '80', label: 'clientes processados em paralelo' },
              { value: '3h', label: 'ao invés de 4 dias de trabalho' },
              { value: '64%', label: 'de margem média dos escritórios' },
              { value: '99.6%', label: 'de lançamentos automatizados' },
            ].map(({ value, label }) => (
              <div key={label} className="bg-white/10 rounded-xl p-4">
                <p className="text-3xl font-bold text-[#0EA5E9]">{value}</p>
                <p className="text-white/60 text-sm mt-1">{label}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 text-white/40 text-sm">
          <Shield size={14} />
          <span>AES-256 · Dados no Brasil · LGPD compliant</span>
        </div>
      </div>

      {/* Right panel — form */}
      <div className="flex-1 flex items-center justify-center p-6 lg:p-12">
        <div className="w-full max-w-md">
          <div className="bg-white rounded-2xl shadow-2xl overflow-hidden">
            {/* Tab switcher */}
            <div className="flex border-b border-gray-100">
              <button
                onClick={() => { setTab('escritorio'); setError('') }}
                className={`flex-1 flex items-center justify-center gap-2 py-4 text-sm font-medium transition-colors ${
                  tab === 'escritorio' ? 'bg-[#1B3A6B] text-white' : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                <Building2 size={16} />
                Escritório Contábil
              </button>
              <button
                onClick={() => { setTab('pme'); setError('') }}
                className={`flex-1 flex items-center justify-center gap-2 py-4 text-sm font-medium transition-colors ${
                  tab === 'pme' ? 'bg-[#1B3A6B] text-white' : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                <Store size={16} />
                Empresário PME
              </button>
            </div>

            <div className="p-8">
              {tab === 'escritorio' ? (
                <form onSubmit={handleEscritorioLogin}>
                  <h2 className="text-xl font-bold text-[#1B3A6B] mb-1">Acesse seu escritório</h2>
                  <p className="text-gray-500 text-sm mb-6">Gerencie sua carteira de clientes PME</p>

                  {error && (
                    <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
                      {error}
                    </div>
                  )}

                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">E-mail</label>
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        required
                        placeholder="contador@escritorio.com.br"
                        className="w-full border border-gray-200 rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#0EA5E9] focus:border-transparent"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Senha</label>
                      <input
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                        placeholder="••••••••"
                        className="w-full border border-gray-200 rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#0EA5E9] focus:border-transparent"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={loading}
                      className="flex items-center justify-center gap-2 w-full bg-[#1B3A6B] hover:bg-[#162f58] disabled:opacity-60 text-white py-3 rounded-lg text-sm font-medium transition-colors"
                    >
                      {loading ? <Loader2 size={16} className="animate-spin" /> : null}
                      Entrar no Escritório
                    </button>

                    <div className="relative flex items-center gap-3">
                      <div className="flex-1 h-px bg-gray-200" />
                      <span className="text-xs text-gray-400">ou</span>
                      <div className="flex-1 h-px bg-gray-200" />
                    </div>

                    <button
                      type="button"
                      className="w-full border border-gray-200 hover:bg-gray-50 text-gray-700 py-3 rounded-lg text-sm font-medium flex items-center justify-center gap-2 transition-colors"
                    >
                      <svg width="16" height="16" viewBox="0 0 24 24">
                        <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                        <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                        <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                        <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                      </svg>
                      Entrar com Google Workspace
                    </button>
                  </div>

                  <div className="mt-6 pt-6 border-t border-gray-100 text-center">
                    <p className="text-sm text-gray-500">
                      Sem cadastro?{' '}
                      <Link href="/onboarding" className="text-[#0EA5E9] font-medium hover:underline">
                        Trial grátis por 14 dias — sem cartão
                      </Link>
                    </p>
                  </div>
                </form>
              ) : (
                <form onSubmit={handlePmeLogin}>
                  <h2 className="text-xl font-bold text-[#1B3A6B] mb-1">Seu painel empresarial</h2>
                  <p className="text-gray-500 text-sm mb-6">Acesse os relatórios do seu negócio</p>

                  {error && (
                    <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
                      {error}
                    </div>
                  )}

                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">E-mail</label>
                      <input
                        type="email"
                        value={pmeEmail}
                        onChange={(e) => setPmeEmail(e.target.value)}
                        placeholder="voce@suaempresa.com.br"
                        className="w-full border border-gray-200 rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#0EA5E9] focus:border-transparent"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Código de acesso</label>
                      <input
                        type="text"
                        value={pmeCode}
                        onChange={(e) => setPmeCode(e.target.value)}
                        required
                        placeholder="Enviado pelo seu contador"
                        className="w-full border border-gray-200 rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#0EA5E9] focus:border-transparent"
                      />
                    </div>

                    <button
                      type="submit"
                      className="block w-full bg-[#0EA5E9] hover:bg-[#0284c7] text-white text-center py-3 rounded-lg text-sm font-medium transition-colors"
                    >
                      Ver Meu Painel
                    </button>
                  </div>

                  <p className="mt-4 text-xs text-gray-400 text-center">
                    Acesso liberado pelo seu escritório contábil. Não tem acesso? Fale com seu contador.
                  </p>
                </form>
              )}
            </div>
          </div>

          <div className="mt-4 flex items-center justify-center gap-2 text-white/40 text-xs">
            <Shield size={12} />
            <span>Criptografia AES-256 · Dados armazenados no Brasil</span>
          </div>
        </div>
      </div>
    </div>
  )
}
