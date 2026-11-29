import { InlineNotification } from "@carbon/react";
import styles from "./ApiNotification.module.scss";

export function ApiNotification({
  kind,
  title,
  message,
}: {
  kind: "error" | "success" | "info" | "warning";
  title: string;
  message: string;
}) {
  return (
    <InlineNotification
      className={styles.message}
      hideCloseButton
      kind={kind}
      lowContrast
      subtitle={message}
      title={title}
    />
  );
}
