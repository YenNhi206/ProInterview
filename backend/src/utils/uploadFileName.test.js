import { test } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import multer from "multer";
import { UPLOAD_MULTER_CHARSET, repairUploadFileName } from "./uploadFileName.js";

const asLatin1 = (s) => Buffer.from(s, "utf8").toString("latin1");

test("repairUploadFileName: sửa tên bị đọc nhầm latin1, kể cả dấu rời (NFD)", () => {
  assert.equal(repairUploadFileName(asLatin1("SE191147_Lê Phương Anh.pdf")), "SE191147_Lê Phương Anh.pdf");
  assert.equal(repairUploadFileName(asLatin1("Lê Phương Anh.pdf".normalize("NFD"))), "Lê Phương Anh.pdf");
});

test("repairUploadFileName: tên đúng giữ nguyên", () => {
  for (const name of ["CV_Backend_mau.pdf", "Lê.pdf", "Phương Anh.pdf", "café.pdf", "", "Résumé.docx"]) {
    assert.equal(repairUploadFileName(name), name);
  }
  assert.equal(repairUploadFileName(null), "");
});

test("multer + UPLOAD_MULTER_CHARSET đọc đúng tên tệp UTF-8 trình duyệt gửi", async () => {
  const app = express();
  const upload = multer({ storage: multer.memoryStorage(), ...UPLOAD_MULTER_CHARSET });
  app.post("/up", upload.single("file"), (req, res) => res.json({ name: req.file.originalname }));
  const server = app.listen(0);
  try {
    const { port } = server.address();
    const boundary = "----b";
    const body = Buffer.concat([
      Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="Lê Phương Anh.pdf"\r\nContent-Type: application/pdf\r\n\r\n`, "utf8"),
      Buffer.from("%PDF-1.4"),
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]);
    const res = await fetch(`http://127.0.0.1:${port}/up`, {
      method: "POST",
      headers: { "content-type": `multipart/form-data; boundary=${boundary}` },
      body,
    });
    assert.equal((await res.json()).name, "Lê Phương Anh.pdf");
  } finally {
    server.close();
  }
});
