import { cva } from 'class-variance-authority'

import { Button, buttonVariants } from '@/components/ui/button'
import { Link } from '@/i18n/navigation'
import { cn } from '@/lib/utils'

export type ButtonVariant =
  'default' | 'destructive' | 'outline' | 'secondary' | 'ghost' | 'link'

export interface CtaProps {
  ctaEnabled?: boolean
  text: string
  link: string
  variant?: ButtonVariant
  size?: 'default' | 'sm' | 'lg'
  data?: { [name: `data-${string}`]: string }
  className?: string
}

const ctaVariants = cva('w-fit rounded-full px-4', {
  variants: {
    invert: {
      true: 'bg-white! text-zinc-900! border-transparent! hover:bg-zinc-100!',
      false: '',
    },
  },
  defaultVariants: {
    invert: false,
  },
})

export function Cta({
  cta,
  className,
  invert,
}: Readonly<{ cta?: CtaProps; className?: string; invert?: boolean }>) {
  if (!cta?.ctaEnabled) {
    return null
  }

  const variant = cta.variant ?? (invert ? 'secondary' : 'default')

  if (!cta?.link) {
    return (
      <Button
        className={cn(ctaVariants({ invert }), className)}
        variant={variant}
        size={cta?.size ?? 'default'}
        aria-label={cta?.text}
        type="button"
      >
        {cta?.text}
      </Button>
    )
  }

  return (
    <Link
      href={cta.link}
      {...cta.data}
      aria-label={cta?.text}
      className={cn(
        buttonVariants({
          variant,
          size: cta?.size ?? 'default',
          className: cn(ctaVariants({ invert }), className, cta.className),
        }),
      )}
    >
      {cta?.text}
    </Link>
  )
}
