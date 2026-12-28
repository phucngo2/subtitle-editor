import { useAtomValue, useSetAtom } from "jotai";
import {
  pickedColorAtom,
  pickingColorAtom,
} from "@/modules/typesetting/state/colorPicker";
import { dialogAtom } from "@/state/ui";
import { ColorPickerForm } from "./ColorPickerForm";

export const ColorPickerDialog = () => {
  const initialColor = useAtomValue(pickedColorAtom);
  const setPicking = useSetAtom(pickingColorAtom);
  const setDialog = useSetAtom(dialogAtom);
  return (
    <ColorPickerForm
      initialColor={initialColor}
      onPickFromVideo={() => {
        setPicking(true);
        setDialog(null);
      }}
      onClose={() => setDialog(null)}
    />
  );
};
