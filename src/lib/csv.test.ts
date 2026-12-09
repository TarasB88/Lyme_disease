import { describe, expect, it } from "vitest";
import { consumeCsvStream, parseCsvRows } from "./csv";

describe("CSV parsing", () => {
  it("preserves quoted commas, escaped quotes, embedded newlines and UTF-8 BOM", () => {
    const csv = '\uFEFFname,notes\r\n"A, B","He said ""yes"""\r\n"first line\nsecond line",plain\r\n';
    expect(parseCsvRows(csv)).toEqual([
      ["name", "notes"],
      ["A, B", 'He said "yes"'],
      ["first line\nsecond line", "plain"],
    ]);
  });

  it("handles quoted fields split across stream chunks", async () => {
    const chunks = ['name,notes\r\n"A,', ' B","He said "', '"yes"', '""\r\n'];
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        const encoder = new TextEncoder();
        for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
        controller.close();
      },
    });
    const rows: string[][] = [];
    await consumeCsvStream(stream, (row) => rows.push(row));
    expect(rows).toEqual([
      ["name", "notes"],
      ["A, B", 'He said "yes"'],
    ]);
  });
});
