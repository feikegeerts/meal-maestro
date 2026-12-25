import { fireEvent, render, screen } from "@testing-library/react";
import { AddItemBar } from "../add-item-bar";

vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));

it("returns to the text field after adding, so the phone keyboard stays open", () => {
  const onAdd = vi.fn();
  render(<AddItemBar onAdd={onAdd} />);
  const input = screen.getByRole("textbox");
  const button = screen.getByRole("button", { name: "Add item" });

  input.focus();
  fireEvent.change(input, { target: { value: "2 uien" } });
  // False means the default, moving the focus, was prevented
  expect(fireEvent.mouseDown(button)).toBe(false);
  input.blur(); // what iOS may still do
  fireEvent.click(button);

  expect(onAdd).toHaveBeenCalledTimes(1);
  expect(input).toHaveValue("");
  expect(input).toHaveFocus();
});
