export interface CyberTraceEvent {
  time: string;
  state: string;
  event: string;
  errorCode?: string;
  ms?: number;
}

const MAX_TRACE_EVENTS = 200;

/**
 * In-memory ring buffer of the last 200 flow events.
 * Stores state names, event names, error codes, and timings ONLY — never
 * stories, transcripts, UTRs, phones, UPI IDs, account numbers, or screenshots.
 */
export class CyberFlowTrace {
  private events: CyberTraceEvent[] = [];
  private listeners = new Set<() => void>();

  push(entry: Omit<CyberTraceEvent, "time">): void {
    const item: CyberTraceEvent = {
      time: new Date().toISOString().slice(11, 23),
      state: entry.state,
      event: entry.event,
      ...(entry.errorCode ? { errorCode: entry.errorCode } : {}),
      ...(entry.ms !== undefined ? { ms: entry.ms } : {}),
    };
    this.events.push(item);
    if (this.events.length > MAX_TRACE_EVENTS) {
      this.events.splice(0, this.events.length - MAX_TRACE_EVENTS);
    }
    this.listeners.forEach((fn) => fn());
  }

  getAll(): readonly CyberTraceEvent[] {
    return this.events;
  }

  clear(): void {
    this.events = [];
    this.listeners.forEach((fn) => fn());
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }
}
