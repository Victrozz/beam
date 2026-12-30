// The few things Electron can't ask Windows: when a drag starts anywhere, when you switch windows, and whether this is a
// bad moment to pop up. Windows calls us when they happen, so nothing here runs while you're not dragging.
// Everything still works without it (other systems, a blocked library): `ok` says whether it's there.
const native = { ok: false, error: null, onDrag: null, onSwitch: null, held: () => null, dragOver: () => {}, busy: () => false, saver: () => false, stop: () => {} };

const EVENT_FOREGROUND = 0x0003, EVENT_CAPTURE_START = 0x0008, EVENT_CAPTURE_END = 0x0009;
// While something is dragged between programs, OLE holds the mouse with a hidden window of this class.
const DRAG_WINDOW = 'CLIPBRDWNDCLASS';

function start() {
  if (process.platform !== 'win32' || native.ok) return native;
  try {
    const koffi = require('koffi');
    const user32 = koffi.load('user32.dll'), shell32 = koffi.load('shell32.dll'), ntdll = koffi.load('ntdll.dll');
    const Proc = koffi.proto('void __stdcall BeamWinEvent(void *hook, uint32 event, intptr hwnd, int32 object, int32 child, uint32 thread, uint32 time)');
    const SetWinEventHook = user32.func('void * __stdcall SetWinEventHook(uint32 min, uint32 max, void *module, BeamWinEvent *fn, uint32 pid, uint32 tid, uint32 flags)');
    const UnhookWinEvent = user32.func('int __stdcall UnhookWinEvent(void *hook)');
    const GetClassNameW = user32.func('int __stdcall GetClassNameW(intptr hwnd, _Out_ uint16_t *name, int max)');
    const SHQueryUserNotificationState = shell32.func('int __stdcall SHQueryUserNotificationState(_Out_ int *state)');
    const NtQueryWnfStateData = ntdll.func('int __stdcall NtQueryWnfStateData(_In_ uint64 *name, void *type, void *scope, _Out_ uint32 *stamp, _Out_ uint32 *data, _Inout_ uint32 *size)');

    const GetSystemPowerStatus = koffi.load('kernel32.dll').func('int __stdcall GetSystemPowerStatus(_Out_ uint8_t *status)');

    const name = Buffer.alloc(128);
    const isDrag = (hwnd) => name.toString('utf16le', 0, GetClassNameW(hwnd, name, 64) * 2) === DRAG_WINDOW;
    let dragging = 0; // the window holding the mouse for the drag that's on
    const fn = koffi.register((_hook, event, hwnd) => {
      // Windows is waiting for this to return, so the work happens afterwards.
      if (event === EVENT_FOREGROUND) setImmediate(() => native.onSwitch?.());
      // A new one while another is on means its end was never announced.
      else if (event === EVENT_CAPTURE_START && isDrag(hwnd)) { dragging = hwnd; setImmediate(() => native.onDrag?.(true)); }
      // By its number and not by its class: a program that closes as it drops takes the window with it.
      else if (event === EVENT_CAPTURE_END && dragging && hwnd === dragging) { dragging = 0; setImmediate(() => native.onDrag?.(false)); }
    }, koffi.pointer(Proc));
    const hooks = [[EVENT_FOREGROUND, EVENT_FOREGROUND], [EVENT_CAPTURE_START, EVENT_CAPTURE_END]].map(([a, b]) => SetWinEventHook(a, b, null, fn, 0, 0, 0));
    if (!hooks.every(Boolean)) throw new Error('SetWinEventHook failed');

    // Whether a mouse button is down. A program can end a drag without Windows announcing it, but not without letting go.
    const GetAsyncKeyState = user32.func('int16 __stdcall GetAsyncKeyState(int key)');
    native.held = () => [1, 2].some((key) => (GetAsyncKeyState(key) & 0x8000) !== 0);
    native.dragOver = () => { dragging = 0; };

    // A full-screen game or video, a presentation, or Do not disturb.
    native.busy = () => {
      try {
        const state = [0];
        SHQueryUserNotificationState(state);
        if ([2, 3, 4].includes(state[0])) return true;
        const quiet = [0];
        return NtQueryWnfStateData([0xD83063EA3BF1C75n], null, null, [0], quiet, [4]) === 0 && quiet[0] > 0;
      } catch { return false; }
    };
    native.saver = () => { const s = Buffer.alloc(12); return GetSystemPowerStatus(s) !== 0 && s[3] === 1; }; // battery saver
    native.stop = () => { for (const h of hooks) UnhookWinEvent(h); native.ok = false; };
    native.ok = true;
  } catch (e) {
    native.error = e;
    console.error('native: not available', e.message);
  }
  return native;
}

module.exports = { native, start };
