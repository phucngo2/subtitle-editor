import { MantineProvider } from "@mantine/core";
import { Notifications } from "@mantine/notifications";
import { useAtomValue } from "jotai";
import { useEffect, useMemo } from "react";
import { AutosaveRecovery } from "@/modules/ass/components/AutosaveRecovery";
import { DialogModal } from "@/components/DialogModal";
import { TopNav } from "@/components/TopNav";
import { createAppTheme } from "@/config/theme";
import { useAutosave } from "@/modules/ass/hooks/useAutosave";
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
