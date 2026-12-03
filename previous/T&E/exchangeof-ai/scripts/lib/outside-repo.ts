/* OUTSIDE THE REPOSITORY (FREE-STACK P6 and P7; the founder, 19 Oct 2026). What these scripts write holds a password
   or a stranger's message — the credentials books (scripts/credentials-book.ts `--out`, `--staff-out`) and the hosted
   reset's export of core.lead and core.waitlist_entry (scripts/reset-hosted.ts `--export`) — so it never lands where
   git could pick it up. A folder is refused when it resolves to the repository or anywhere under it:

     · relative to the working directory, `~` read as the home folder (a quoted `~` reaches us unexpanded);
     · and again after symbolic links are followed, for the nearest part of the path that exists (a link in the home
       folder that points into the repository is the repository);
     · on macOS and Windows without regard to case, as their file systems compare names.

   Pure but for reading the file system's links; it creates nothing. */
import { existsSync, realpathSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

/** The repository this script belongs to (scripts/lib/ → two folders up), whatever the working directory. */
export const REPOSITORY_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')

export class InsideRepositoryError extends Error {
  readonly code = 'inside_repository'
  constructor(readonly flag: string) {
    super(`${flag} names a folder inside the repository. What is written there holds a password or a stranger's message: choose a folder outside it.`)
    this.name = 'InsideRepositoryError'
  }
}

/** File systems that compare names without regard to case (APFS and NTFS by default). */
const FOLDS_CASE = process.platform === 'darwin' || process.platform === 'win32'

/** The path with its links followed: the nearest existing ancestor through realpath, the rest appended as written. */
export function realpathNearest(abs: string): string {
  let head = abs
  const tail: string[] = []
  while (!existsSync(head)) {
    const parent = dirname(head)
    if (parent === head) break
    tail.unshift(basename(head))
    head = parent
  }
  let real = head
  try {
    real = realpathSync.native(head)
  } catch {
    real = head
  }
  return tail.length ? join(real, ...tail) : real
}

/** True when `path` is `root` or anywhere under it (both absolute). */
export function isWithin(path: string, root: string, foldCase: boolean = FOLDS_CASE): boolean {
  const p = foldCase ? path.toLowerCase() : path
  const r = foldCase ? root.toLowerCase() : root
  const rel = relative(r, p)
  if (rel === '') return true
  return !(rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel))
}

export type OutsideOptions = {
  /** The repository (default: this script's own). */
  root?: string
  /** What a relative path is relative to (default: the working directory). */
  cwd?: string
  /** Compare without regard to case (default: on macOS and Windows). */
  foldCase?: boolean
}

/** The absolute folder `path` names, once it is known to be outside the repository. Throws InsideRepositoryError naming `flag`. */
export function outsideRepository(path: string, flag: string, opts: OutsideOptions = {}): string {
  const given = path.trim()
  if (!given || given.startsWith('--')) throw new Error(`${flag} needs a folder outside the repository`)
  const expanded = given === '~' ? homedir() : given.startsWith(`~${sep}`) || given.startsWith('~/') ? join(homedir(), given.slice(2)) : given
  const abs = resolve(opts.cwd ?? process.cwd(), expanded)
  const root = resolve(opts.root ?? REPOSITORY_ROOT)
  const roots = [root, realpathNearest(root)]
  const paths = [abs, realpathNearest(abs)]
  for (const p of paths) for (const r of roots) if (isWithin(p, r, opts.foldCase)) throw new InsideRepositoryError(flag)
  return abs
}

/** True when one folder is the other or holds it, links followed (two outputs that must stay apart). */
export function overlaps(a: string, b: string, foldCase: boolean = FOLDS_CASE): boolean {
  const ra = realpathNearest(resolve(a))
  const rb = realpathNearest(resolve(b))
  return isWithin(ra, rb, foldCase) || isWithin(rb, ra, foldCase)
}
