/** The puzzle that follows `position`, or -1 once there is none. Someone who went back to one plays everything from there,
 * done before or not. `catchingUp` is for someone who came back to what was left, or has been past the last: they are
 * shown only what they have not done. */
export function after(record: readonly { readonly done: boolean }[], position: number, catchingUp: boolean): number {
  const later = catchingUp ? record.findIndex(({ done }, at) => at > position && !done) : position + 1
  return later >= 0 && later < record.length ? later : record.findIndex(({ done }) => !done)
}
