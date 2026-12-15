const RING_SIZE = 96
const RING_STROKE = 8
const RING_RADIUS = (RING_SIZE - RING_STROKE) / 2
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS
const MAX_PERCENTAGE = 100

export function LearningScoreRing({ percentage }: { percentage: number }) {
  const clamped = Math.min(Math.max(percentage, 0), MAX_PERCENTAGE)
  const offset = RING_CIRCUMFERENCE * (1 - clamped / MAX_PERCENTAGE)
  return (
    <div className='relative size-24 shrink-0' aria-hidden='true'>
      <svg
        viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`}
        className='size-full -rotate-90'
      >
        <circle
          cx={RING_SIZE / 2}
          cy={RING_SIZE / 2}
          r={RING_RADIUS}
          fill='none'
          strokeWidth={RING_STROKE}
          className='stroke-muted'
        />
        <circle
          cx={RING_SIZE / 2}
          cy={RING_SIZE / 2}
          r={RING_RADIUS}
          fill='none'
          strokeWidth={RING_STROKE}
          strokeLinecap='round'
          strokeDasharray={RING_CIRCUMFERENCE}
          strokeDashoffset={offset}
          className='stroke-primary'
        />
      </svg>
      <span className='absolute inset-0 flex items-center justify-center text-xl font-semibold'>
        {clamped}%
      </span>
    </div>
  )
}
