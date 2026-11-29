import { Tag } from "@carbon/react";
import styles from "./StatusTag.module.scss";

const statusTypes: Record<string, "blue" | "green" | "red" | "warm-gray" | "purple"> = {
  PENDING: "warm-gray",
  DRAFT: "warm-gray",
  REJECTED: "red",
  CANCELLED: "red",
  EXPIRED: "red",
  APPROVED: "green",
  CONFIRMED: "green",
  PUBLISHED: "blue",
  COMPLETED: "purple",
};

export function StatusTag({ status }: { status: string }) {
  return (
    <Tag className={styles.status} type={statusTypes[status] || "gray"} size="sm">
      {status}
    </Tag>
  );
}
