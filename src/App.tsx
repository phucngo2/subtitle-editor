import { MantineProvider } from "@mantine/core";
import { useState } from "react";
import { FloatingTabs } from "./components/FloatingTabs";
import { type ScreenId } from "./config/navigation";
import { theme } from "./config/theme";
import { EditorScreen } from "./screens/EditorScreen";
import { FileScreen } from "./screens/FileScreen";
import { StylesScreen } from "./screens/StylesScreen";
import { SettingsScreen } from "./screens/SettingsScreen";

import "@mantine/core/styles.css";
import "./App.css";

const renderScreen = (screen: ScreenId) => {
  switch (screen) {
    case "home":
      return <EditorScreen />;
    case "file":
      return <FileScreen />;
    case "styles":
      return <StylesScreen />;
    case "settings":
      return <SettingsScreen />;
  }
};

const App = () => {
  const [screen, setScreen] = useState<ScreenId>("home");

  return (
    <MantineProvider defaultColorScheme="auto" theme={theme}>
      <div className="app">
        <main className="app-content">{renderScreen(screen)}</main>
        <FloatingTabs active={screen} onChange={setScreen} />
      </div>
    </MantineProvider>
  );
};

export default App;
