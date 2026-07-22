import { cn } from '@/lib/utils'

interface ProgressBarProps {
  value: number
  max?: number
  color?: 'blue' | 'green' | 'orange'
  showLabel?: boolean
  className?: string
}

export function ProgressBar({ value, max = 100, color = 'blue', showLabel = false, className }: ProgressBarProps) {
  const pct = Math.min(100, Math.round((value / max) * 100))

  const colors = {
    blue: 'bg-[#0EA5E9]',
    green: 'bg-[#16A34A]',
    orange: 'bg-[#EA580C]',
  }

  return (
    <div className={cn('w-full', className)}>
      <div className="flex justify-between items-center mb-1">
        {showLabel && (
          <span className="text-xs text-gray-500">{pct}%</span>
        )}
      </div>
      <div className="w-full bg-gray-200 rounded-full h-2">
        <div
          className={cn('h-2 rounded-full transition-all', colors[color])}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  )
}
