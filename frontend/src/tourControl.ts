export const tourListeners=new Set<()=>void>()
/** Plays the tour again. */
export const openTour=()=>tourListeners.forEach(open=>open())
