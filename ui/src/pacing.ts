// A drawing a request makes in the next frame when one is due, or in the frame after the next due time: it then shows
// what was last asked for. In a frame, so requests that arrive one after another are drawn in one page update

// A drawing this much early still counts: frames don't arrive evenly
const EARLY_MS = 4;

export function paced(
  draw: () => void,
  intervalMs: number,
  now = () => performance.now(),
  nextFrame: (callback: () => void) => void = requestAnimationFrame
) {
  // From when the last was due, not when it was drawn, so early ones don't add up
  let dueAt = -Infinity;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let waiting = false;
  let stopped = false;

  const drawInFrame = () => {
    waiting = false;
    if (!stopped) draw();
  };

  const askForFrame = () => {
    dueAt = Math.max(dueAt, now()) + intervalMs;
    nextFrame(drawInFrame);
  };

  return {
    request: () => {
      if (waiting || stopped) return;
      waiting = true;
      const wait = dueAt - EARLY_MS - now();
      if (wait <= 0) askForFrame();
      else timer = setTimeout(askForFrame, wait);
    },
    stop: () => {
      stopped = true;
      clearTimeout(timer);
    },
  };
}

// Drawings that share one pacing: each one paced apart would make the page update for each
export function drawnTogether(intervalMs: number, now?: () => number, nextFrame?: (callback: () => void) => void) {
  const asked = new Set<() => void>();
  const drawAsked = () => {
    const drawings = [...asked];
    asked.clear();
    drawings.forEach((drawing) => drawing());
  };
  let pacing = paced(drawAsked, intervalMs, now, nextFrame);
  // Something else that draws in its own frames, and is asked for one instead
  let leader: (() => void) | null = null;

  const askForFrame = () => {
    if (asked.size === 0) return;
    if (leader) leader();
    else pacing.request();
  };

  // Also after a stop
  const start = (ms = intervalMs) => {
    intervalMs = ms;
    pacing.stop();
    pacing = paced(drawAsked, intervalMs, now, nextFrame);
    askForFrame();
  };

  return {
    request: (drawing: () => void) => {
      asked.add(drawing);
      askForFrame();
    },
    forget: (drawing: () => void) => asked.delete(drawing),
    // For the leader, in each of its frames: what's asked for is drawn in the same page update, not after. A drawing
    // that asks again from inside it is asked for once the frame is over, as the leader drops what's asked meanwhile
    drawNow: () => {
      drawAsked();
      if (asked.size > 0) queueMicrotask(askForFrame);
    },
    // Until the function it returns is called
    follow: (askLeader: () => void) => {
      leader = askLeader;
      start();
      return () => {
        if (leader !== askLeader) return;
        leader = null;
        start();
      };
    },
    start,
    stop: () => pacing.stop(),
  };
}

export type DrawnTogether = ReturnType<typeof drawnTogether>;
