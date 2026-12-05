import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import CertificatesPage from "./CertificatesPage";
import { api } from "../api";
import { downloadCertificateDocx, qrPngDataUrl, downloadQr } from "../certificate/files";

jest.mock("../api", () => ({ api: jest.fn() }));
jest.mock("../auth", () => ({ useAuth: () => ({ isOwner: true }) }));
jest.mock("../certificate/files", () => ({
  QR_COLORS: [{ id: "dark", label: "Dark", hex: "#0F2A2E" }],
  qrPngDataUrl: jest.fn(),
  downloadQr: jest.fn(),
  downloadCertificateDocx: jest.fn(),
}));

// CRA resets mocks before each test, so (re)apply implementations here.
beforeEach(() => {
  qrPngDataUrl.mockResolvedValue("data:image/png;base64,AAAA");
  downloadQr.mockResolvedValue();
  downloadCertificateDocx.mockResolvedValue();
});

const saved = {
  id: "BLS-CERT-INT-K7Q4-M9XD-H", name: "Riya Sharma", email: null, role: "Web Developer Intern",
  department: "Engineering", project: "Gaon News Website", start: "2026-06-01", end: "2026-08-31",
  issue: "2026-09-05", status: "valid", created_by: "owner@example.com",
};

test("filling the form saves the record, downloads the certificate and shows the new ID", async () => {
  api.mockImplementation((path, opts) =>
    Promise.resolve(opts?.method === "POST" ? { certificate: saved } : { certificates: [] })
  );
  render(<CertificatesPage />);
  await screen.findByText("No certificates yet.");

  const fill = (placeholder, value) => fireEvent.change(screen.getByPlaceholderText(placeholder), { target: { value } });
  fill("e.g. Riya Sharma", "Riya Sharma");
  fill("e.g. Web Developer Intern", "Web Developer Intern");
  fill("e.g. Engineering", "Engineering");
  fill("e.g. Gaon News Website", "Gaon News Website");
  const [start, end] = document.querySelectorAll('input[type="date"]');
  fireEvent.change(start, { target: { value: "2026-06-01" } });
  fireEvent.change(end, { target: { value: "2026-08-31" } });

  fireEvent.click(screen.getByRole("button", { name: /generate certificate/i }));

  await waitFor(() => expect(downloadCertificateDocx).toHaveBeenCalledWith(saved));
  const post = api.mock.calls.find(([, o]) => o?.method === "POST");
  expect(post[0]).toBe("certificates");
  expect(post[1].body).toMatchObject({ name: "Riya Sharma", role: "Web Developer Intern", department: "Engineering", start: "2026-06-01", end: "2026-08-31" });
  expect((await screen.findAllByText(saved.id)).length).toBeGreaterThan(0); // result panel + list row
  expect(await screen.findByText(/Certificate downloaded/)).toBeInTheDocument();
});

test("rejects an end date before the start date without calling the server", async () => {
  api.mockResolvedValue({ certificates: [] });
  render(<CertificatesPage />);
  await screen.findByText("No certificates yet.");
  const [start, end] = document.querySelectorAll('input[type="date"]');
  ["e.g. Riya Sharma", "e.g. Web Developer Intern", "e.g. Engineering"].forEach((p) =>
    fireEvent.change(screen.getByPlaceholderText(p), { target: { value: "x" } }));
  fireEvent.change(start, { target: { value: "2026-08-31" } });
  fireEvent.change(end, { target: { value: "2026-06-01" } });
  fireEvent.submit(screen.getByRole("button", { name: /generate certificate/i }).closest("form"));
  expect(await screen.findByRole("alert")).toHaveTextContent("End date is before the start date.");
  expect(api.mock.calls.some(([, o]) => o?.method === "POST")).toBe(false);
});
