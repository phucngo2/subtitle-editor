import { MantineProvider } from "@mantine/core";
import { Notifications } from "@mantine/notifications";
import { isTauri } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { ask } from "@tauri-apps/plugin-dialog";
import { useAtomValue } from "jotai";
import { useEffect, useMemo } from "react";
import { AutosaveRecovery } from "@/modules/ass/components/AutosaveRecovery";
import { DialogModal } from "@/components/DialogModal";
import { TopNav } from "@/components/TopNav";
import { createAppTheme } from "@/config/theme";
import { useAutosave } from "@/modules/ass/hooks/useAutosave";
import {
  isDesktopApp,
  listenForQuitRequests,
  quitApp,
} from "@/modules/app/utils/quit";
import { useUpdateCheck } from "@/modules/update/hooks/useUpdateCheck";
import { EditorScreen } from "@/modules/editor/components/EditorScreen";
import {
  controlSizeAtom,
  TEXT_SIZE_MAX,
  TEXT_SIZE_MIN,
  textSizeAtom,
} from "@/state/controlSize";
import { isDirtyAtom } from "@/modules/ass/state/script";

import "@mantine/core/styles.css";
import "@mantine/notifications/styles.css";
import "./App.css";

const App = () => {
  const isDirty = useAtomValue(isDirtyAtom);
  const controlSize = useAtomValue(controlSizeAtom);
  const textSize = Math.min(
    TEXT_SIZE_MAX,
    Math.max(TEXT_SIZE_MIN, useAtomValue(textSizeAtom)),
  );
  const theme = useMemo(
    () => createAppTheme(controlSize, textSize),
    [controlSize, textSize],
  );
  useUpdateCheck();
  useAutosave();

  // Marks the tab title and warns before closing the page while there are unsaved changes.
  useEffect(() => {
    document.title = isDirty ? "• Subtitle Editor" : "Subtitle Editor";
    if (!isDirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isDirty]);

  // The native Quit menu item routes here, so Quit asks before discarding unsaved changes.
  useEffect(() => {
    if (!isDesktopApp()) return;
    let cancelled = false;
    let unlisten: (() => void) | undefined;
    void listenForQuitRequests(() => void quitApp({ dirty: isDirty })).then(
      (stop) => {
        if (cancelled) stop();
        else unlisten = stop;
      },
    );
    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, [isDirty]);

  // The desktop window close button skips beforeunload, so the native close request asks first.
  useEffect(() => {
    if (!isDirty || !isTauri()) return;
    const appWindow = getCurrentWindow();
    let cancelled = false;
    let prompting = false;
    let unlisten: (() => void) | undefined;
    void appWindow
      .onCloseRequested(async (event) => {
        event.preventDefault();
        if (prompting) return;
        prompting = true;
        const discard = await ask("Close without saving your changes?", {
          title: "Unsaved changes",
          kind: "warning",
          okLabel: "Close",
          cancelLabel: "Cancel",
        });
        prompting = false;
        if (discard) await appWindow.destroy();
      })
      .then((stop) => {
        if (cancelled) stop();
        else unlisten = stop;
      });
    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, [isDirty]);

  return (
    <MantineProvider defaultColorScheme="auto" theme={theme}>
      <div className="app">
        <TopNav />
        <Notifications position="bottom-right" />
        <main className="app-content">
          <EditorScreen />
        </main>
        <DialogModal />
        <AutosaveRecovery />
      </div>
    </MantineProvider>
  );
};

export default App;
