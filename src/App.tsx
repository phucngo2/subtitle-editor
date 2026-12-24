import { Group, MantineProvider, Modal } from "@mantine/core";
import { useAtomValue } from "jotai";
import { useEffect, useState, type ReactNode } from "react";
import { TopNav } from "./components/TopNav";
import { NAV_ITEMS, type DialogId } from "./config/navigation";
import { theme } from "./config/theme";
import { useDraggableModal } from "./hooks/useDraggableModal";
import { EditorScreen } from "./screens/EditorScreen";
import { FileDialog } from "./dialogs/FileDialog";
import { StylesDialog } from "./dialogs/StylesDialog";
import { SettingsDialog } from "./dialogs/SettingsDialog";
import { isDirtyAtom } from "./state/script";

import "@mantine/core/styles.css";
import "./App.css";

const DIALOG_CONTENT: Record<DialogId, ReactNode> = {
  file: <FileDialog />,
  styles: <StylesDialog />,
  settings: <SettingsDialog />,
};

const App = () => {
  const [dialog, setDialog] = useState<DialogId | null>(null);
  // Keeps the last opened dialog rendered while the modal animates closed, so its content doesn't shrink or vanish.
  const [shownDialog, setShownDialog] = useState<DialogId | null>(null);
  if (dialog && dialog !== shownDialog) setShownDialog(dialog);
  const drag = useDraggableModal(dialog !== null);
  const isDirty = useAtomValue(isDirtyAtom);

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

  const activeItem = shownDialog
    ? NAV_ITEMS.find((item) => item.id === shownDialog)
    : undefined;
  const ActiveIcon = activeItem?.icon;
  const title = activeItem && ActiveIcon && (
    <Group component="span" gap="xs" wrap="nowrap">
      <ActiveIcon size={18} aria-hidden="true" />
      {activeItem.label}
    </Group>
  );

  return (
    <MantineProvider defaultColorScheme="auto" theme={theme}>
      <div className="app">
        <TopNav onOpen={setDialog} />
        <main className="app-content">
          <EditorScreen />
        </main>
        <Modal.Root
          opened={dialog !== null}
          onClose={() => setDialog(null)}
          size="lg"
          centered
          styles={{
            header: {
              borderBottom: "1px solid var(--mantine-color-default-border)",
            },
          }}
        >
          <Modal.Overlay />
          <Modal.Content style={drag.contentStyle}>
            <Modal.Header {...drag.headerProps}>
              <Modal.Title>{title}</Modal.Title>
              <Modal.CloseButton />
            </Modal.Header>
            <Modal.Body>
              {shownDialog && DIALOG_CONTENT[shownDialog]}
            </Modal.Body>
          </Modal.Content>
        </Modal.Root>
      </div>
    </MantineProvider>
  );
};

export default App;
