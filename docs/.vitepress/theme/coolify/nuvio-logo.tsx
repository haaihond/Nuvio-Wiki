import * as React from 'react'
import { cn } from './cn'

// VitePress applies .dark before first paint, even if the user's saved
// preference differs from the OS. Keep the same markup through hydration.
export function NuvioLogo({ base, className }: { base: string; className?: string }) {
  return <>
    <img src={base + 'logo-contrast.png'} alt="" className={cn(className, 'dark:hidden')} />
    <img src={base + 'logo.png'} alt="" className={cn(className, 'hidden dark:block')} />
  </>
}
