import type { PlayerRun } from '../core/player-run.ts';
import { maxMarks, payday } from './shift.ts';

/** The job owns its marks. Only the saved run can authorize and post a wage. */
export function laborPayroll(
  current: () => PlayerRun,
  guestCommit: (operation: () => Promise<boolean>) => Promise<boolean>,
  write: (candidate: PlayerRun) => Promise<boolean>,
) {
  return function beginLabor(jobId: string) {
    const run = current(), attempt = run.startLaborShift(jobId);
    if (!attempt) return;
    let closed = false, busy = false, writing = false;
    let finalMarks: number | undefined;
    return {
      abandon() {
        closed = true;
        // A queued request can be cancelled. An issued transaction must resolve
        // first so the in-memory balance always agrees with a successful write.
        if (!writing) attempt.abandon();
      },
      async complete(marks: number) {
        if (closed || busy || run !== current() || !attempt.ready()) return false;
        if (!Number.isInteger(marks) || marks < 0 || marks > maxMarks) return false;
        if (finalMarks !== undefined && marks !== finalMarks) return false;
        finalMarks = marks;
        busy = true;
        try {
          return await guestCommit(async () => {
            if (closed || run !== current()) return false;
            // A ticket or NPC may have settled while this shift waited. Take
            // the balance and ledger from the run only after acquiring its turn.
            const staged = attempt.stage();
            if (!staged || !staged.candidate.changeBalance(payday(marks).wage)) return false;
            writing = true;
            if (!await write(staged.candidate)) return false;
            closed = true;
            return staged.apply();
          });
        } finally {
          writing = busy = false;
          if (closed) attempt.abandon();
        }
      },
    };
  };
}
