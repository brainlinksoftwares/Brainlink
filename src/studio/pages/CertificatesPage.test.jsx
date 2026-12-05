import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import CertificatesPage from "./CertificatesPage";
import { api } from "../api";
import { qrPngDataUrl, buildCertificatePdfBytes, downloadPdfBytes } from "../certificate/files";

jest.mock("../api", () => ({ api: jest.fn() }));
jest.mock("../auth", () => ({ useAuth: () => ({ isOwner: true, user: { email: "owner@example.com" } }) }));
jest.mock("../certificate/files", () => ({
  QR_COLORS: [{ id: "dark", label: "Dark", hex: "#0F2A2E" }],
  qrPngDataUrl: jest.fn(),
  downloadQr: jest.fn(),
  buildCertificatePdfBytes: jest.fn(),
  downloadPdfBytes: jest.fn(),
}));
jest.mock("../certificate/certificatePdf", () => ({ formatCertificateDate: (d) => d }));

const saved = {
  id: "BLS-CERT-INT-K7Q4-M9XD-H", name: "Riya Sharma", email: null, role: "Web Developer Intern",
  department: null, project: "Gaon News Website", start: "2026-06-01", end: "2026-08-31",
  issue: "2026-09-05", status: "valid", title: "Certificate of Internship", fileUrl: null,
};
const SHARE_LINK = "https://drive.google.com/file/d/1AbCdEfGhIjKlMnOp/view?usp=sharing";
const CLEAN_LINK = "https://drive.google.com/file/d/1AbCdEfGhIjKlMnOp/view";

// CRA resets mocks before each test, so (re)apply implementations here.
beforeEach(() => {
  qrPngDataUrl.mockResolvedValue("data:image/png;base64,AAAA");
  buildCertificatePdfBytes.mockResolvedValue(new Uint8Array([37, 80, 68, 70]));
});

const fill = (placeholder, value) => fireEvent.change(screen.getByPlaceholderText(placeholder), { target: { value } });
const dates = () => document.querySelectorAll('input[type="date"]');

function serve({ stamp = true } = {}) {
  api.mockImplementation((path, opts = {}) => {
    if (path === "assets") return Promise.resolve({ stamp: stamp ? { mime: "image/png" } : null, defaults: { signatoryName: "Aaditya Vishnoi", signatoryTitle: "Founder & Director" } });
    if (path === "certificates" && opts.method === "POST") return Promise.resolve({ certificate: saved });
    if (path === "certificates" && opts.method === "PATCH") return Promise.resolve({ certificate: { ...saved, fileUrl: CLEAN_LINK } });
    return Promise.resolve({ certificates: [] });
  });
}

async function generate() {
  fill("e.g. Riya Sharma", "Riya Sharma");
  fill("e.g. Web Developer Intern", "Web Developer Intern");
  fill("e.g. Gaon News Website", "Gaon News Website");
  fireEvent.change(dates()[0], { target: { value: "2026-06-01" } });
  fireEvent.change(dates()[1], { target: { value: "2026-08-31" } });
  fireEvent.click(screen.getByRole("button", { name: /generate certificate/i }));
  await waitFor(() => expect(downloadPdfBytes).toHaveBeenCalled());
}

test("one click saves the record and downloads the PDF — nothing is uploaded automatically", async () => {
  serve();
  render(<CertificatesPage />);
  await screen.findByText("No certificates yet.");
  await waitFor(() => expect(screen.getByPlaceholderText("Authorised Signatory")).toHaveValue("Aaditya Vishnoi"));
  await generate();

  const post = api.mock.calls.find(([p, o]) => p === "certificates" && o?.method === "POST");
  expect(post[1].body).toMatchObject({ name: "Riya Sharma", role: "Web Developer Intern", department: "", signatoryName: "Aaditya Vishnoi" });
  expect(buildCertificatePdfBytes).toHaveBeenCalledWith(saved);
  expect(api.mock.calls.some(([, o]) => o?.method === "PATCH")).toBe(false);
  expect(await screen.findByText(/Official PDF created and downloaded/)).toBeInTheDocument();
  expect((await screen.findAllByText(saved.id)).length).toBeGreaterThan(0);
});

test("pasting the Drive link saves it and shows it on the verification page", async () => {
  serve();
  render(<CertificatesPage />);
  await screen.findByText("No certificates yet.");
  await generate();

  const input = screen.getByLabelText("Google Drive link of the certificate PDF");
  fireEvent.change(input, { target: { value: "https://drive.google.com/drive/folders/1Pwz0d17iEdm8DMGUHuYLVR6N6vGR8dqT" } });
  fireEvent.click(screen.getByRole("button", { name: /save link/i }));
  expect(await screen.findByText(/That's a folder link/)).toBeInTheDocument();

  fireEvent.change(input, { target: { value: SHARE_LINK } });
  fireEvent.click(screen.getByRole("button", { name: /save link/i }));
  await waitFor(() => {
    const patch = api.mock.calls.find(([p, o]) => p === "certificates" && o?.method === "PATCH");
    expect(patch[1].body).toEqual({ id: saved.id, action: "set-file", url: SHARE_LINK });
  });
  expect(await screen.findByText(/The certificate is shown on the/)).toBeInTheDocument();
});

test("department is optional", async () => {
  serve();
  render(<CertificatesPage />);
  await screen.findByText("No certificates yet.");
  expect(screen.getByPlaceholderText("e.g. Engineering")).not.toBeRequired();
});

test("generation is blocked until the stamp is uploaded", async () => {
  serve({ stamp: false });
  render(<CertificatesPage />);
  expect(await screen.findByText(/stamp hasn't been uploaded/)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /generate certificate/i })).toBeDisabled();
});
