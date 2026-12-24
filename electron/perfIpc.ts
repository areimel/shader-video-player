import { app, ipcMain } from "electron";
import { summariseMetrics } from "./perfMetrics";

/** `perf:metrics`: read-only, no arguments. Asked once a second, only while the performance monitor is open. */
export function registerPerfIpc(): void {
  ipcMain.handle("perf:metrics", () => summariseMetrics(app.getAppMetrics()));
}
