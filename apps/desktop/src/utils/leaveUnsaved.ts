import { toast } from '@/components/ui/toast'

/** Trying again within this time leaves without saving */
export const LEAVE_ANYWAY_MS = 60_000

/**
 * Guards a way out of the editor (Home, quitting) for when the project
 * couldn't be saved on the way: the first attempt stays and says so, the next
 * one leaves without saving. Returns whether to leave.
 */
export const createLeaveGuard = (again: string) => {
  let warnedAt = -Infinity

  return (saved: boolean): boolean => {
    if (saved || Date.now() - warnedAt < LEAVE_ANYWAY_MS) return true
    warnedAt = Date.now()
    toast({
      title: 'Your changes are not saved',
      description: `The project could not be stored. Your disk may be full: free up some space, then try again. ${again}`,
      variant: 'destructive',
      duration: 15_000,
    })
    return false
  }
}
