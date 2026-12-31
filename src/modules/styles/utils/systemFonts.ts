import { invoke } from "@tauri-apps/api/core";

export type SystemFont = {
  id: number;
  fileName: string;
  families: string[];
};

export const scanSystemFonts = () => invoke<SystemFont[]>("scan_system_fonts");

export const readSystemFont = async (id: number) =>
  new Uint8Array(await invoke<ArrayBuffer>("read_system_font", { id }));
