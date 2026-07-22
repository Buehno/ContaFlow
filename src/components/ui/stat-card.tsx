import { cn } from '@/lib/utils'

interface StatCardProps {
  label: string
  value: string
  sub?: string
  subColor?: 'green' | 'red' | 'neutral'
  className?: string
}

export function StatCard({ label, value, sub, subColor = 'neutral', className }: StatCardProps) {
  const subColors = {
    green: 'text-green-600',
    red: 'text-red-600',
    neutral: 'text-gray-500',
  }

  return (
    <div className={cn('bg-white rounded-xl p-5 shadow-sm border border-gray-100', className)}>
      <p className="text-sm text-gray-500 mb-1">{label}</p>
      <p className="text-2xl font-bold text-[#1B3A6B]">{value}</p>
      {sub && <p className={cn('text-xs mt-1 font-medium', subColors[subColor])}>{sub}</p>}
    </div>
  )
}
