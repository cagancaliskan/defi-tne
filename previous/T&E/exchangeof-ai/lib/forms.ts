/* One shared react-hook-form + zod 4 wrapper (plan risk table: "zod 4 + resolvers — one
   lib/forms.ts"). Every form in the app builds on `useZodForm` so the resolver, the mode
   and the error shape are decided once. shadcn 4.21's `form` item emits no file, so the
   field components live with the forms that use them. Client-only. */
'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useForm, type FieldValues, type UseFormProps } from 'react-hook-form'
import type { z } from 'zod'

export function useZodForm<TIn extends FieldValues, TOut extends FieldValues>(
  schema: z.ZodType<TOut, TIn>,
  props?: Omit<UseFormProps<TIn, unknown, TOut>, 'resolver'>,
) {
  return useForm<TIn, unknown, TOut>({
    ...props,
    mode: props?.mode ?? 'onBlur',
    resolver: zodResolver(schema),
  })
}
