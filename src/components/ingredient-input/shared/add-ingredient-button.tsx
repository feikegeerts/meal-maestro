import { Button } from "@/components/ui/button";
import { Plus } from "lucide-react";

interface AddIngredientButtonProps {
  onAdd: () => void;
  disabled?: boolean;
  t: (key: string) => string;
}

export function AddIngredientButton({ onAdd, disabled = false, t }: AddIngredientButtonProps) {
  return (
    <Button
      type="button"
      variant="outline"
      onClick={onAdd}
      disabled={disabled}
      className="h-11 w-full border-dashed sm:h-10"
    >
      <Plus aria-hidden="true" />
      {t("addIngredient")}
    </Button>
  );
}
