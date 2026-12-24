"use client"

import * as React from "react"
import { Label as LabelPrimitive } from "radix-ui"

import { cn } from "@/lib/utils"

function Label({
  className,
  ...props
}: React.ComponentProps<typeof LabelPrimitive.Root>) {
  return (
    <LabelPrimitive.Root
      data-slot="label"
      className={cn(
        "flex items-center gap-2 text-sm leading-none font-medium select-none group-data-[disabled=true]:pointer-events-none group-data-[disabled=true]:opacity-50 peer-disabled:cursor-not-allowed peer-disabled:opacity-50",
        className
      )}
      {...props}
    />
  )
}

/**
 * The words of the label above a control. A form's Field sets it once; Input,
 * Textarea and SelectTrigger inside use it as their name for screen readers
 * when they have no name (or id for a real <label htmlFor>) of their own.
 */
const FieldNameContext = React.createContext<string | undefined>(undefined)

function useFieldName(props: { id?: string; "aria-label"?: string; "aria-labelledby"?: string }) {
  const name = React.useContext(FieldNameContext)
  return props["aria-label"] ?? (props.id || props["aria-labelledby"] ? undefined : name)
}

export { Label, FieldNameContext, useFieldName }
