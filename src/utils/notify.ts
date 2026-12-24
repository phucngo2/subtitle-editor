import { notifications } from "@mantine/notifications";

/** Shows a short status message as a toast in the bottom-right corner. */
export const notify = (message: string) => {
  notifications.show({ message });
};
