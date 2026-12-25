import type { ReactNode } from "react";
import { Button as HeroButton } from "@heroui/react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../../lib/utils";

const actionButtonStyles = cva("ss-action-button", {
  variants: {
    tone: {
      primary: "ss-action-primary",
      secondary: "ss-action-secondary",
      quiet: "ss-action-quiet",
    },
  },
  defaultVariants: { tone: "primary" },
});

type ActionButtonProps = {
  children: ReactNode;
  onPress: () => void;
  fullWidth?: boolean;
  disabled?: boolean;
  className?: string;
} & VariantProps<typeof actionButtonStyles>;

export function ActionButton({ children, onPress, fullWidth, disabled, className, tone }: ActionButtonProps) {
  return (
    <HeroButton
      variant={tone === "secondary" ? "outline" : tone === "quiet" ? "ghost" : "primary"}
      size="md"
      isDisabled={disabled}
      onPress={onPress}
      className={cn(actionButtonStyles({ tone }), fullWidth && "ss-action-full", className)}
    >
      {children}
    </HeroButton>
  );
}
