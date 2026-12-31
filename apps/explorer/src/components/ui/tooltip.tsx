'use client'

import * as React from 'react'
import { useTouch } from '@/lib/phone.ts'
import { cn } from '@/lib/utils'
import { Popover as PopoverPrimitive, Slot, Tooltip as TooltipPrimitive } from 'radix-ui'

/**
 * How a tooltip answers: to a pointer resting on its trigger, or, where there is only a
 * finger, to a tap, as a popover. One that only names what a button does (`hint`) is left
 * out there, since the tap is the button's.
 */
const Answers = React.createContext<'pointer' | 'tap' | 'never'>('pointer')

function TooltipProvider({
  delayDuration = 0,
  ...props
}: React.ComponentProps<typeof TooltipPrimitive.Provider>) {
  return (
    <TooltipPrimitive.Provider
      data-slot="tooltip-provider"
      delayDuration={delayDuration}
      {...props}
    />
  )
}

function Tooltip({
  hint = false,
  ...props
}: React.ComponentProps<typeof TooltipPrimitive.Root> & { hint?: boolean }) {
  const touch = useTouch()
  if (!touch) return <TooltipPrimitive.Root data-slot="tooltip" {...props} />
  return (
    <Answers.Provider value={hint ? 'never' : 'tap'}>
      {hint ? (
        props.children
      ) : (
        <PopoverPrimitive.Root>{props.children}</PopoverPrimitive.Root>
      )}
    </Answers.Provider>
  )
}

function TooltipTrigger({
  ...props
}: React.ComponentProps<typeof TooltipPrimitive.Trigger>) {
  const answers = React.useContext(Answers)
  if (answers === 'tap')
    return <PopoverPrimitive.Trigger data-slot="tooltip-trigger" {...props} />
  if (answers === 'never') {
    const { asChild, ...rest } = props
    return asChild ? <Slot.Root {...rest} /> : <button type="button" {...rest} />
  }
  return <TooltipPrimitive.Trigger data-slot="tooltip-trigger" {...props} />
}

const LOOK =
  'z-50 inline-flex w-fit max-w-xs items-center gap-1.5 rounded-md bg-foreground px-3 py-1.5 text-xs text-background'
const ARROW =
  'z-50 size-2.5 translate-y-[calc(-50%_-_2px)] rotate-45 rounded-[2px] bg-foreground fill-foreground'

function TooltipContent({
  className,
  sideOffset = 0,
  children,
  ...props
}: React.ComponentProps<typeof TooltipPrimitive.Content>) {
  const answers = React.useContext(Answers)
  if (answers === 'never') return null
  if (answers === 'tap')
    return (
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          data-slot="tooltip-content"
          side="top"
          sideOffset={sideOffset}
          collisionPadding={8}
          onOpenAutoFocus={(e) => e.preventDefault()}
          className={cn(
            LOOK,
            'outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0',
            className,
          )}
        >
          {children}
          <PopoverPrimitive.Arrow className={ARROW} />
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    )
  return (
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Content
        data-slot="tooltip-content"
        sideOffset={sideOffset}
        className={cn(
          LOOK,
          'origin-(--radix-tooltip-content-transform-origin) has-data-[slot=kbd]:pr-1.5 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 **:data-[slot=kbd]:relative **:data-[slot=kbd]:isolate **:data-[slot=kbd]:z-50 **:data-[slot=kbd]:rounded-sm data-[state=delayed-open]:animate-in data-[state=delayed-open]:fade-in-0 data-[state=delayed-open]:zoom-in-95 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95',
          className,
        )}
        {...props}
      >
        {children}
        <TooltipPrimitive.Arrow className={ARROW} />
      </TooltipPrimitive.Content>
    </TooltipPrimitive.Portal>
  )
}

export { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger }
