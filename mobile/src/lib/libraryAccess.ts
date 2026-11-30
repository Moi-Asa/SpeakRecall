/** Write access after a library refresh fails. Only a 401/403 takes access away; a dropped connection or a slow server keeps the access this account already had. */
export function accessAfterRefreshFailure(previous:{owner:string|null;allowed:boolean},owner:string,denied:boolean){
 return !denied&&previous.owner===owner&&previous.allowed;
}
/** Seconds before trying the library again after a refresh that failed without a 401/403. */
export const LIBRARY_RETRY_SECONDS=5;
