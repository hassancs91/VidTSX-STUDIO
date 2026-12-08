// Quitting with renders running asks first (T26). Pure: the decision, and a
// small controller that asks once and lets the quit go on after "Quit anyway".
// Electron (the dialog, the events) is behind its deps, so this is tested with fakes.

export interface QuitInputs {
  /** Renders running in the queue right now. */
  running: number;
  /** The user already answered "Quit anyway" for this quit. */
  confirmed: boolean;
  /** A quit nobody should be asked about: an update installing, Windows signing out or shutting down. */
  bypass: boolean;
  /** The question is on screen already. */
  asking: boolean;
}

/** quit: let it go on · ask: stop it and ask · wait: stop it, the question is already up. */
export type QuitDecision = 'quit' | 'ask' | 'wait';

export function decideQuit(inputs: QuitInputs): QuitDecision {
  if (inputs.bypass || inputs.confirmed || inputs.running <= 0) return 'quit';
  return inputs.asking ? 'wait' : 'ask';
}

export type QuitAnswer = 'keep' | 'quit';

/** The words of the question, for the dialog. */
export function quitQuestion(running: number): { message: string; detail: string; buttons: [string, string] } {
  const what = running === 1 ? 'A render is still running' : `${running} renders are still running`;
  return {
    message: what,
    detail:
      'Quitting stops it. A stopped render goes back to the queue and starts again from the beginning the next time you open VidTSX Studio.',
    // Index 0 is the default and the answer to Esc or closing the dialog.
    buttons: ['Keep rendering', 'Quit anyway'],
  };
}

export interface QuitGuardDeps {
  running(): number;
  bypass(): boolean;
  ask(running: number): Promise<QuitAnswer>;
  log: { info(msg: string, ctx?: Record<string, unknown>): void; error(msg: string, err?: unknown, ctx?: Record<string, unknown>): void };
}

export interface QuitGuard {
  /** A quit or a window close was asked for. True: let it go on. False: the
   *  caller stops it; `resume` runs again later if the user says "Quit anyway". */
  request(resume: () => void): boolean;
  /** The question is on screen (a close that arrives meanwhile is held). */
  asking(): boolean;
}

export function createQuitGuard(deps: QuitGuardDeps): QuitGuard {
  let confirmed = false;
  let asking = false;

  const askAndAnswer = async (running: number, resume: () => void): Promise<void> => {
    let answer: QuitAnswer;
    try {
      answer = await deps.ask(running);
    } catch (err) {
      // The user asked to quit and a stopped render returns to the queue, so a
      // question that cannot be shown must not trap them in the app.
      deps.log.error('Could not ask before quitting; quitting as asked', err);
      answer = 'quit';
    }
    asking = false;
    if (answer === 'keep') {
      deps.log.info('Quit cancelled: keep rendering', { running });
      return;
    }
    confirmed = true;
    deps.log.info('Quit confirmed with renders running', { running });
    resume();
  };

  return {
    request(resume) {
      let running = 0;
      try {
        running = deps.running();
      } catch (err) {
        deps.log.error('Could not count running renders at quit', err);
      }
      const decision = decideQuit({ running, confirmed, bypass: deps.bypass(), asking });
      if (decision === 'quit') return true;
      if (decision === 'ask') {
        asking = true;
        void askAndAnswer(running, resume);
      }
      return false;
    },
    asking: () => asking,
  };
}
