"use client";
import styles from "./CarbonLinkButton.module.scss";
import Link from "next/link";
import { Button, type ButtonKind } from "@carbon/react";
import type { ReactNode } from "react";

export function CarbonLinkButton({
  href,
  kind = "primary",
  children,
}: {
  href: string;
  kind?: ButtonKind;
  children: ReactNode;
}) {
  return (
    <Button className={styles.button} as={Link} href={href} kind={kind}>
      {children}
    </Button>
  );
}
