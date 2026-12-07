import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Field } from "./Field";
import { NumberInput } from "./NumberInput";
import { Segmented } from "./Segmented";
import { TextArea, TextInput } from "./TextInput";

afterEach(cleanup);

describe("Field", () => {
  it("does not press the number input's minus button when the label or hint is tapped", () => {
    const onChange = vi.fn();
    render(
      <Field label="身高" hint="光脚量">
        <NumberInput label="身高" value={175} onChange={onChange} min={120} max={230} unit="厘米" />
      </Field>,
    );
    fireEvent.click(screen.getByText("身高", { selector: "div" }));
    fireEvent.click(screen.getByText("光脚量"));
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole("textbox", { name: "身高" })).toHaveAccessibleDescription("光脚量");
  });

  it("names text boxes by its label and describes them by its hint", () => {
    render(
      <>
        <Field label="怎么称呼你" hint="二十个字以内">
          <TextInput value="" onChange={() => {}} />
        </Field>
        <Field label="饮食忌口">
          <TextArea value="" onChange={() => {}} />
        </Field>
      </>,
    );
    expect(screen.getByRole("textbox", { name: "怎么称呼你" })).toHaveAccessibleDescription("二十个字以内");
    expect(screen.getByRole("textbox", { name: "饮食忌口" })).not.toHaveAttribute("aria-describedby");
  });

  it("describes a segmented control by its hint", () => {
    render(
      <Field label="性别" hint="用来估算基础代谢">
        <Segmented label="性别" value="male" onChange={() => {}} options={[{ value: "male", label: "男" }, { value: "female", label: "女" }]} />
      </Field>,
    );
    expect(screen.getByRole("radiogroup", { name: "性别" })).toHaveAccessibleDescription("用来估算基础代谢");
  });
});

describe("NumberInput", () => {
  const type = (input: HTMLElement, text: string) => {
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: text } });
    fireEvent.blur(input);
  };

  it("keeps a typed decimal when decimals is finer than step", () => {
    const onChange = vi.fn();
    render(<NumberInput label="重量" value={20} onChange={onChange} step={2} decimals={1} min={0} unit="kg" />);
    type(screen.getByRole("textbox", { name: "重量" }), "22.5");
    expect(onChange).toHaveBeenLastCalledWith(22.5);
  });

  it("shows the value with its decimals and moves by step from there", () => {
    const onChange = vi.fn();
    render(<NumberInput label="重量" value={22.5} onChange={onChange} step={2} decimals={1} min={0} unit="kg" />);
    expect(screen.getByRole("textbox", { name: "重量" })).toHaveValue("22.5");
    fireEvent.click(screen.getByRole("button", { name: "重量增加 2" }));
    expect(onChange).toHaveBeenLastCalledWith(24.5);
  });

  it("rounds typed values to the decimals of step by default and clamps them", () => {
    const onChange = vi.fn();
    render(<NumberInput label="身高" value={175} onChange={onChange} min={120} max={230} />);
    const input = screen.getByRole("textbox", { name: "身高" });
    type(input, "175.6");
    expect(onChange).toHaveBeenLastCalledWith(176);
    type(input, "300");
    expect(onChange).toHaveBeenLastCalledWith(230);
  });

  it("never shows fewer decimals than step has", () => {
    render(<NumberInput label="重量" value={21.25} onChange={() => {}} step={1.25} decimals={1} />);
    expect(screen.getByRole("textbox", { name: "重量" })).toHaveValue("21.25");
  });
});
