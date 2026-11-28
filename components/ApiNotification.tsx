import { InlineNotification } from "@carbon/react";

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
      className="message"
      hideCloseButton
      kind={kind}
      lowContrast
      subtitle={message}
      title={title}
    />
  );
}
