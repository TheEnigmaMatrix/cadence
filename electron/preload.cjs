const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('CadenceDesktop', {
  isDesktop: true,
  platform: process.platform,
  wakeAlarm: (title, isHard) => {
    try {
      ipcRenderer.send('cadence:wake-alarm', {
        title: typeof title === 'string' ? title.slice(0, 120) : 'Cadence Alarm',
        isHard: Boolean(isHard),
      });
    } catch {
      // ignore IPC failure
    }
  },
});
