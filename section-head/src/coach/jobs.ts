import type { HabitId } from '../content/grow'
import { growth, type Path } from './grow'
import { play, type WayId, type World } from './track'
/** Work that runs in the background while the player reads. */
export type Job = { k: 'track'; way: WayId; w: World; seed: number; shot: boolean } | { k: 'grow'; path: Path; have: HabitId[]; seed: number; halves: number }
export function doJob(j: Job): unknown {
  if (j.k === 'grow') return growth(j.path, j.seed, j.have, j.halves)
  const { days: _, shot, ...line } = play(j.way, j.w, j.seed); return j.shot ? { line, shot } : { line }
}
