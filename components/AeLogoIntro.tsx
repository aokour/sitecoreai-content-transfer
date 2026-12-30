"use client"

import { AeLogoAnimated } from "@/components/AeLogoAnimated"

export function AeLogoCorner() {
  return (
    <div className="fixed bottom-4 right-4 z-20 w-28 opacity-60 2xl:w-40 pointer-events-none select-none">
      <AeLogoAnimated animate={false} />
    </div>
  )
}
