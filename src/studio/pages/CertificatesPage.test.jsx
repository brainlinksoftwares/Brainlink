import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import CertificatesPage from "./CertificatesPage";
import { api } from "../api";
import { qrPngDataUrl, buildCertificatePdfBytes, downloadPdfBytes, downloadLetter } from "../certificate/files";

jest.mock("../api", () => ({ api: jest.fn() }));
jest.mock("../auth", () => ({ useAuth: () => ({ isOwner: true, user: { email: "owner@example.com" } }) }));
jest.mock("../certificate/files", () => ({
  QR_COLORS: [{ id: "dark", label: "Dark", hex: "#0F2A2E" }],
  qrPngDataUrl: jest.fn(),
  downloadQr: jest.fn(),
  buildCertificatePdfBytes: jest.fn(),
  downloadPdfBytes: jest.fn(),
  downloadLetter: jest.fn(),
}));
jest.mock("../certificate/certificatePdf", () => ({ formatCertificateDate: (d) => d }));

const saved = {
  id: "BLS-CERT-INT-K7Q4-M9XD-H", name: "Riya Sharma", email: null, role: "Web Developer Intern",
  department: null, project: "Gaon News Website", start: "2026-06-01", end: "2026-08-31",
  issue: "2026-09-05", status: "valid", title: "Certificate of Internship", fileUrl: null, documents: null,
};
const SHARE_LINK = "https://drive.google.com/file/d/1AbCdEfGhIjKlMnOp/view?usp=sharing";
const CLEAN_LINK = "https://drive.google.com/file/d/1AbCdEfGhIjKlMnOp/view";

// CRA resets mocks before each test, so (re)apply implementations here.
beforeEach(() => {
  qrPngDataUrl.mockResolvedValue("data:image/png;base64,AAAA");
  buildCertificatePdfBytes.mockResolvedValue(new Uint8Array([37, 80, 68, 70]));
  downloadLetter.mockResolvedValue();
});

const fill = (placeholder, value) => fireEvent.change(screen.getByPlaceholderText(placeholder), { target: { value } });
const dates = () => document.querySelectorAll('input[type="date"]');

function serve({ stamp = true, list = [] } = {}) {
  api.mockImplementation((path, opts = {}) => {
    if (path === "assets") return Promise.resolve({ stamp: stamp ? { mime: "image/png" } : null, defaults: { signatoryName: "Aaditya Vishnoi", signatoryTitle: "Founder & Director" } });
    if (path === "certificates" && opts.method === "POST") return Promise.resolve({ certificate: { ...saved, documents: opts.body.documents } });
    if (path === "certificates" && opts.method === "PATCH" && opts.body.action === "set-file") return Promise.resolve({ certificate: { ...saved, fileUrl: CLEAN_LINK } });
    if (path === "certificates" && opts.method === "PATCH" && opts.body.action === "set-documents") return Promise.resolve({ certificate: { ...saved, documents: opts.body.documents } });
    return Promise.resolve({ certificates: list });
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

test("one click saves the record and downloads the certificate, offer letter and LOR", async () => {
  serve();
  render(<CertificatesPage />);
  await screen.findByText("No certificates yet.");
  await waitFor(() => expect(screen.getByPlaceholderText("Authorised Signatory")).toHaveValue("Aaditya Vishnoi"));
  await generate();

  const post = api.mock.calls.find(([p, o]) => p === "certificates" && o?.method === "POST");
  expect(post[1].body).toMatchObject({ name: "Riya Sharma", role: "Web Developer Intern", department: "", signatoryName: "Aaditya Vishnoi" });
  // Letter dates default to the start date (offer) and the issue date (LOR).
  expect(post[1].body.documents.offer).toMatchObject({ date: "2026-06-01", stipendType: "unpaid", mode: "Remote" });
  expect(post[1].body.documents.lor.date).toBe(post[1].body.issue);
  await waitFor(() => expect(downloadLetter).toHaveBeenCalledTimes(2));
  expect(downloadLetter.mock.calls.map((c) => c[0])).toEqual(["offer", "lor"]);
  expect(api.mock.calls.some(([, o]) => o?.method === "PATCH")).toBe(false); // nothing uploaded automatically
  expect(await screen.findByText(/Letter of recommendation PDF downloaded/)).toBeInTheDocument();
});

test("letters can be switched off; a paid offer needs an amount", async () => {
  serve();
  render(<CertificatesPage />);
  await screen.findByText("No certificates yet.");
  fireEvent.change(screen.getByDisplayValue("Unpaid internship"), { target: { value: "paid" } });
  fill("e.g. Riya Sharma", "Riya Sharma");
  fill("e.g. Web Developer Intern", "Web Developer Intern");
  fireEvent.change(dates()[0], { target: { value: "2026-06-01" } });
  fireEvent.change(dates()[1], { target: { value: "2026-08-31" } });
  fireEvent.click(screen.getByRole("button", { name: /generate certificate/i }));
  expect(await screen.findByText(/Enter the monthly stipend amount/)).toBeInTheDocument();

  fireEvent.click(screen.getByLabelText("Offer letter"));
  fireEvent.click(screen.getByLabelText("Letter of recommendation"));
  fireEvent.click(screen.getByRole("button", { name: /^generate certificate$/i }));
  await waitFor(() => expect(downloadPdfBytes).toHaveBeenCalled());
  expect(downloadLetter).not.toHaveBeenCalled();
  const post = api.mock.calls.find(([p, o]) => p === "certificates" && o?.method === "POST");
  expect(post[1].body.documents.offer.date).toBe(""); // not issued → not listed on the verify page
});

test("pasting a Drive link saves it for that document", async () => {
  serve();
  render(<CertificatesPage />);
  await screen.findByText("No certificates yet.");
  await generate();

  const input = screen.getByLabelText("Google Drive link of the certificate PDF");
  const form = input.closest("form");
  fireEvent.change(input, { target: { value: "https://drive.google.com/drive/folders/1Pwz0d17iEdm8DMGUHuYLVR6N6vGR8dqT" } });
  fireEvent.click(within(form).getByRole("button", { name: /save link/i }));
  expect(await screen.findByText(/That's a folder link/)).toBeInTheDocument();

  fireEvent.change(input, { target: { value: SHARE_LINK } });
  fireEvent.click(within(form).getByRole("button", { name: /save link/i }));
  await waitFor(() => {
    const patch = api.mock.calls.find(([p, o]) => p === "certificates" && o?.method === "PATCH");
    expect(patch[1].body).toEqual({ id: saved.id, action: "set-file", doc: "certificate", url: SHARE_LINK });
  });
});

test("existing interns: Documents → save & download the offer letter", async () => {
  serve({ list: [saved] });
  render(<CertificatesPage />);
  fireEvent.click(await screen.findByRole("button", { name: /documents/i }));
  fireEvent.click(screen.getByRole("button", { name: /save & download offer letter/i }));
  await waitFor(() => expect(downloadLetter).toHaveBeenCalled());
  const patch = api.mock.calls.find(([p, o]) => p === "certificates" && o?.body?.action === "set-documents");
  expect(patch[1].body.documents.offer.date).toBe("2026-06-01");
  expect(patch[1].body.documents.lor.date).toBe(""); // only the letter being made gets a date
  expect(downloadLetter.mock.calls[0][0]).toBe("offer");
  expect(downloadLetter.mock.calls[0][1].documents.offer.date).toBe("2026-06-01");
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
