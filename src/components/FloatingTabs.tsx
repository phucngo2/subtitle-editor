import { Tooltip, UnstyledButton } from "@mantine/core";
import { SCREENS, type ScreenId } from "../config/navigation";

type FloatingTabsProps = {
  active: ScreenId;
  onChange: (screen: ScreenId) => void;
};

export const FloatingTabs = ({ active, onChange }: FloatingTabsProps) => {
  return (
    <nav className="floating-tabs" aria-label="Main navigation">
      {SCREENS.map(({ id, label, icon: Icon }) => (
        <Tooltip key={id} label={label} withArrow events={{ hover: true, focus: true, touch: false }}>
          <UnstyledButton
            className="floating-tab"
            data-active={id === active}
            aria-label={label}
            aria-current={id === active ? "page" : undefined}
            onClick={() => onChange(id)}
          >
            <Icon size={22} aria-hidden="true" />
          </UnstyledButton>
        </Tooltip>
      ))}
    </nav>
  );
};
