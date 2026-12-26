/** All that the page gets from the window. It runs before the page, and the page can't change it. */
import { contextBridge, ipcRenderer } from 'electron';
import type { App } from '#calls/app.ts';
import { type Answer, CHOOSE, SHOW, UNKEPT, ZOOMED } from './bridge.ts';

contextBridge.exposeInMainWorld('glop', {
  chooseFolder: () =>
    ipcRenderer.invoke(CHOOSE).then((answer: Answer) => {
      if (answer !== null && 'why' in answer) throw new Error(answer.why);
      return answer;
    }),
  showInFolder: (url) => ipcRenderer.invoke(SHOW, url),
  unkept: (why) => ipcRenderer.send(UNKEPT, why),
} satisfies App);
addEventListener('resize', () => {
  ipcRenderer.send(ZOOMED);
});
