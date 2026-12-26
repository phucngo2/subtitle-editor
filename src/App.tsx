import { MantineProvider } from "@mantine/core";
import { Notifications } from "@mantine/notifications";
import { useAtomValue } from "jotai";
import { useEffect } from "react";
import { DialogModal } from "./components/DialogModal";
import { TopNav } from "./components/TopNav";
import { theme } from "./config/theme";
import { useUpdateCheck } from "./hooks/useUpdateCheck";
import { EditorScreen } from "./screens/editor/EditorScreen";
import { isDirtyAtom } from "./state/script";

import "@mantine/core/styles.css";
import "@mantine/notifications/styles.css";
import "./App.css";

const App = () => {
  const isDirty = useAtomValue(isDirtyAtom);
  useUpdateCheck();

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
      </div>
    </MantineProvider>
  );
};

export default App;
