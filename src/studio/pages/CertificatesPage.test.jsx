import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import CertificatesPage from "./CertificatesPage";
import { api } from "../api";
import { getDriveToken } from "../auth";
import { qrPngDataUrl, buildCertificatePdfBytes, downloadPdfBytes } from "../certificate/files";
import { uploadCertificatePdf } from "../certificate/drive";

jest.mock("../api", () => ({ api: jest.fn() }));
jest.mock("../auth", () => ({
  useAuth: () => ({ isOwner: true, user: { email: "owner@example.com" } }),
  getDriveToken: jest.fn(),
  cachedDriveToken: jest.fn(),
}));
jest.mock("../certificate/files", () => ({
  QR_COLORS: [{ id: "dark", label: "Dark", hex: "#0F2A2E" }],
  qrPngDataUrl: jest.fn(),
  downloadQr: jest.fn(),
  buildCertificatePdfBytes: jest.fn(),
  downloadPdfBytes: jest.fn(),
  certificateFileName: (id, name) => `${id} - ${name}`,
}));
jest.mock("../certificate/drive", () => ({ uploadCertificatePdf: jest.fn(), deleteDriveFile: jest.fn() }));
jest.mock("../certificate/certificatePdf", () => ({ formatCertificateDate: (d) => d }));

const saved = {
  id: "BLS-CERT-INT-K7Q4-M9XD-H", name: "Riya Sharma", email: null, role: "Web Developer Intern",
  department: null, project: "Gaon News Website", start: "2026-06-01", end: "2026-08-31",
  issue: "2026-09-05", status: "valid", title: "Certificate of Internship", fileUrl: null,
};
const DRIVE_URL = "https://drive.google.com/file/d/abc123DEF456/view";

// CRA resets mocks before each test, so (re)apply implementations here.
beforeEach(() => {
  qrPngDataUrl.mockResolvedValue("data:image/png;base64,AAAA");
  buildCertificatePdfBytes.mockResolvedValue(new Uint8Array([37, 80, 68, 70]));
  getDriveToken.mockResolvedValue("drive-token");
  uploadCertificatePdf.mockResolvedValue(DRIVE_URL);
});

const fill = (placeholder, value) => fireEvent.change(screen.getByPlaceholderText(placeholder), { target: { value } });
const dates = () => document.querySelectorAll('input[type="date"]');

function serve({ stamp = true } = {}) {
  api.mockImplementation((path, opts = {}) => {
    if (path === "assets") return Promise.resolve({ stamp: stamp ? { mime: "image/png" } : null, signature: null, defaults: { signatoryName: "Aaditya Vishnoi", signatoryTitle: "Founder & Director" } });
    if (path === "certificates" && opts.method === "POST") return Promise.resolve({ certificate: saved });
    if (path === "certificates" && opts.method === "PATCH") return Promise.resolve({ certificate: { ...saved, fileUrl: opts.body.url } });
    return Promise.resolve({ certificates: [] });
  });
}

test("one click: saves the record, builds + downloads the PDF, uploads it to Drive and links it", async () => {
  serve();
  render(<CertificatesPage />);
  await screen.findByText("No certificates yet.");
  await waitFor(() => expect(screen.getByPlaceholderText("Authorised Signatory")).toHaveValue("Aaditya Vishnoi"));

  fill("e.g. Riya Sharma", "Riya Sharma");
  fill("e.g. Web Developer Intern", "Web Developer Intern");
  fill("e.g. Gaon News Website", "Gaon News Website");
  fireEvent.change(dates()[0], { target: { value: "2026-06-01" } });
  fireEvent.change(dates()[1], { target: { value: "2026-08-31" } });
  fireEvent.click(screen.getByRole("button", { name: /generate certificate/i }));

  await waitFor(() => expect(downloadPdfBytes).toHaveBeenCalled());
  const post = api.mock.calls.find(([p, o]) => p === "certificates" && o?.method === "POST");
  expect(post[1].body).toMatchObject({ name: "Riya Sharma", role: "Web Developer Intern", department: "", signatoryName: "Aaditya Vishnoi", title: "Certificate of Internship" });
  expect(buildCertificatePdfBytes).toHaveBeenCalledWith(saved);

  await waitFor(() => expect(uploadCertificatePdf).toHaveBeenCalled());
  expect(uploadCertificatePdf.mock.calls[0][0]).toBe("drive-token");
  const patch = api.mock.calls.find(([p, o]) => p === "certificates" && o?.method === "PATCH");
  expect(patch[1].body).toEqual({ id: saved.id, action: "set-file", url: DRIVE_URL });
  expect(await screen.findByText(/Uploaded to Google Drive and shown on the verify page/)).toBeInTheDocument();
  expect((await screen.findAllByText(saved.id)).length).toBeGreaterThan(0);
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

test("if Drive access is refused, the certificate is still saved and downloaded", async () => {
  serve();
  getDriveToken.mockRejectedValue(Object.assign(new Error("closed"), { code: "auth/popup-closed-by-user" }));
  render(<CertificatesPage />);
  await screen.findByText("No certificates yet.");
  fill("e.g. Riya Sharma", "Riya Sharma");
  fill("e.g. Web Developer Intern", "Web Developer Intern");
  fireEvent.change(dates()[0], { target: { value: "2026-06-01" } });
  fireEvent.change(dates()[1], { target: { value: "2026-08-31" } });
  fireEvent.click(screen.getByRole("button", { name: /generate certificate/i }));
  expect(await screen.findByText(/Google Drive upload skipped/)).toBeInTheDocument();
  expect(downloadPdfBytes).toHaveBeenCalled();
  expect(uploadCertificatePdf).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: /upload to drive/i })).toBeInTheDocument();
});
