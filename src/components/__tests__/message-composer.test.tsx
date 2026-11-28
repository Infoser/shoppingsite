import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MessageComposer } from "@/components/message-composer";
import { LIMITS } from "@/lib/constants";

const sendMessage = vi.hoisted(() => vi.fn(async () => ({ ok: true, data: { id: "m1" } })));
const routerRefresh = vi.hoisted(() => vi.fn());

vi.mock("@/lib/actions/inquiries", () => ({ sendMessage }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: routerRefresh, push: vi.fn() }),
}));

describe("MessageComposer", () => {
  it("requires a message before sending", () => {
    render(<MessageComposer inquiryId="i1" />);
    expect(screen.getByRole("button", { name: /send/i })).toBeDisabled();
  });

  it("shows the remaining character count", () => {
    render(<MessageComposer inquiryId="i1" />);
    expect(screen.getByText(`${LIMITS.messageBody} characters left`)).toBeInTheDocument();
  });

  it("blocks sending past the character limit", () => {
    render(<MessageComposer inquiryId="i1" />);
    const textarea = screen.getByRole("textbox");

    fireEvent.change(textarea, { target: { value: "x".repeat(LIMITS.messageBody + 1) } });

    expect(screen.getByRole("button", { name: /send/i })).toBeDisabled();
    expect(screen.getByText(/characters over the limit/i)).toBeInTheDocument();
  });

  it("allows sending exactly at the limit", () => {
    render(<MessageComposer inquiryId="i1" />);
    const textarea = screen.getByRole("textbox");

    fireEvent.change(textarea, { target: { value: "x".repeat(LIMITS.messageBody) } });

    expect(screen.getByRole("button", { name: /send/i })).toBeEnabled();
  });

  it("requires the user to pick a category before sending", () => {
    render(<MessageComposer inquiryId="i1" />);
    expect(screen.getAllByRole("radio")).toHaveLength(3);
    expect(screen.getByRole("radio", { name: /pickup location/i })).toHaveAttribute(
      "aria-checked",
      "true",
    );
  });

  it("sends the selected category with the message", async () => {
    render(<MessageComposer inquiryId="i1" />);

    fireEvent.click(screen.getByRole("radio", { name: /price/i }));
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Can you do 2000?" } });
    fireEvent.click(screen.getByRole("button", { name: /send/i }));

    await waitFor(() => {
      expect(sendMessage).toHaveBeenCalledWith({
        inquiryId: "i1",
        category: "price",
        body: "Can you do 2000?",
      });
    });
  });

  it("fills the body from a quick reply", () => {
    render(<MessageComposer inquiryId="i1" />);

    fireEvent.click(screen.getByRole("button", { name: /library gate, 5 pm/i }));

    expect(screen.getByRole("textbox")).toHaveValue("Library gate, 5 PM");
  });

  it("shows a read-only message when disabled", () => {
    render(
      <MessageComposer inquiryId="i1" disabled disabledReason="This conversation is closed." />,
    );
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(screen.getByText("This conversation is closed.")).toBeInTheDocument();
  });
});
