import React, { useState } from "react";

type AppProps = {
  title?: string;
};

export default function App({ title = "Car System" }: AppProps) {

  const [result, setResult] = useState("");
  const [error, setError] = useState("");

  async function readSelectedRange() {
    setError("");

    try {
      await Excel.run(async (context) => {
        const range = context.workbook.getSelectedRange();
        range.load("address, values");
        await context.sync();

        setResult(
          `${range.address}\n${JSON.stringify(range.values, null, 2)}`
        );
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  return (
    <main style={{ padding: 16, fontFamily: "Arial" }}>
      <h2>{title}</h2>
      <p>เลือกช่วงข้อมูลใน Excel แล้วกดปุ่ม</p>

      <button onClick={readSelectedRange}>
        อ่านข้อมูลที่เลือก
      </button>

      {result && <pre style={{ whiteSpace: "pre-wrap" }}>{result}</pre>}
      {error && <p style={{ color: "red" }}>{error}</p>}
    </main>
  );
}