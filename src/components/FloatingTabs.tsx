import { UnstyledButton } from "@mantine/core";
import { SCREENS, type ScreenId } from "../config/navigation";

type FloatingTabsProps = {
  active: ScreenId;
  onChange: (screen: ScreenId) => void;
};

export const FloatingTabs = ({ active, onChange }: FloatingTabsProps) => {
  return (
    <nav className="floating-tabs" aria-label="Main navigation">
      {SCREENS.map((screen) => (
        <UnstyledButton
          key={screen.id}
          className="floating-tab"
          data-active={screen.id === active}
          aria-current={screen.id === active ? "page" : undefined}
          onClick={() => onChange(screen.id)}
        >
          {screen.label}
        </UnstyledButton>
      ))}
    </nav>
  );
};
