import type { Alert, AlertKind } from '../core/alerts';
import type { BreakInfo, Platform } from './index';

interface TauriGlobal {
  core: { invoke(cmd: string, args?: Record<string, unknown>): Promise<unknown> };
  event: { listen(event: string, cb: (e: { payload: unknown }) => void): Promise<unknown> };
}

interface AlertDto {
  at_ms: number;
  kind: AlertKind;
}

/** The native shell watches the clock itself, because Windows throttles timers in hidden windows. */
export function createTauriPlatform(): Platform {
  const tauri = (window as unknown as { __TAURI__: TauriGlobal }).__TAURI__;
  const call = (cmd: string, args: Record<string, unknown>) => {
    tauri.core.invoke(cmd, args).catch((e) => console.error(cmd, e));
  };

  return {
    setBreak(info: BreakInfo | null) {
      call('set_break', {
        endsAtMs: info ? Math.round(info.endsAtMs) : null,
        schedule: (info?.schedule ?? []).map((a) => ({ at_ms: Math.round(a.atMs), kind: a.kind })),
      });
    },
    onAlert(cb: (a: Alert) => void) {
      void tauri.event.listen('alert-due', (e) => {
        const dto = e.payload as AlertDto;
        cb({ atMs: dto.at_ms, kind: dto.kind });
      });
    },
    setAlwaysOnTop(on: boolean) {
      call('set_always_on_top', { on });
    },
  };
}
