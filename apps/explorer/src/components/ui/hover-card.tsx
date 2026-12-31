import * as React from 'react'
import { useTouch } from '@/lib/phone.ts'
import { cn } from '@/lib/utils'
import { HoverCard as HoverCardPrimitive, Popover as PopoverPrimitive } from 'radix-ui'

/**
 * Where there is only a finger, a tap opens the card. What a click on the trigger does
 * elsewhere is then the card's to offer (`useTouch`).
 */
function HoverCard({ ...props }: React.ComponentProps<typeof HoverCardPrimitive.Root>) {
  if (useTouch()) return <PopoverPrimitive.Root>{props.children}</PopoverPrimitive.Root>
  return <HoverCardPrimitive.Root data-slot="hover-card" {...props} />
}

function HoverCardTrigger({
  ...props
}: React.ComponentProps<typeof HoverCardPrimitive.Trigger>) {
  if (useTouch())
    return (
      <PopoverPrimitive.Trigger
        data-slot="hover-card-trigger"
        {...(props as React.ComponentProps<typeof PopoverPrimitive.Trigger>)}
      />
    )
  return <HoverCardPrimitive.Trigger data-slot="hover-card-trigger" {...props} />
}

function HoverCardContent({
  className,
  align = 'center',
  sideOffset = 4,
  ...props
}: React.ComponentProps<typeof HoverCardPrimitive.Content>) {
  if (useTouch())
    return (
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          data-slot="hover-card-content"
          side="top"
          align={align}
          sideOffset={sideOffset}
          collisionPadding={8}
          onOpenAutoFocus={(e) => e.preventDefault()}
          className={cn(
            'z-50 w-64 rounded-lg bg-popover p-2.5 text-sm text-popover-foreground shadow-md outline-hidden data-[state=open]:animate-in data-[state=open]:fade-in-0',
            className,
          )}
        >
          {props.children}
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    )
  return (
    <HoverCardPrimitive.Portal data-slot="hover-card-portal">
      <HoverCardPrimitive.Content
        data-slot="hover-card-content"
        align={align}
        sideOffset={sideOffset}
        className={cn(
          'z-50 w-64 origin-(--radix-hover-card-content-transform-origin) rounded-lg bg-popover p-2.5 text-sm text-popover-foreground shadow-md ring-1 ring-foreground/10 outline-hidden duration-100 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95',
          className,
        )}
        {...props}
      />
    </HoverCardPrimitive.Portal>
  )
}

export { HoverCard, HoverCardTrigger, HoverCardContent }
