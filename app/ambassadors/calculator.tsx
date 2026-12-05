"use client";
import { useState } from "react";
import { estimate, money, proportion, type Tiers } from "../campus/rules";
export default function Calculator({
  en,
  price,
  discount,
  tiers,
}: {
  en: boolean;
  price: number;
  discount: number;
  tiers: Tiers;
}) {
  const [base, setBase] = useState(String(price / 100)),
    [sales, setSales] = useState("10"),
    [pct, setPct] = useState(String(discount / 100));
  let output = "—",
    net = "—";
  try {
    const b = money(base),
      d = money(pct),
      n = Number(sales);
    if (
      sales !== "" &&
      d <= 10000 &&
      Number.isInteger(n) &&
      n >= 0 &&
      n <= 100000
    ) {
      const f = new Intl.NumberFormat(en ? "en-EG" : "ar-EG", {
        style: "currency",
        currency: "EGP",
      });
      output = f.format(estimate(b, n, d, tiers) / 100);
      net = f.format((b - proportion(b, d, 10000)) / 100);
    }
  } catch {}
  return (
    <section className="campus-calc">
      <h2>{en ? "Earnings calculator" : "احسب عمولتك المتوقعة"}</h2>
      <div className="campus-form">
        <label>
          {en ? "Course price (EGP)" : "سعر الكورس بالجنيه"}
          <input
            type="number"
            min="0"
            step=".01"
            value={base}
            onChange={(e) => setBase(e.target.value)}
          />
        </label>
        <div className="campus-grid">
          <label>
            {en ? "Student discount (%)" : "خصم الطالب (%)"}
            <input
              type="number"
              min="0"
              max="100"
              step=".01"
              value={pct}
              onChange={(e) => setPct(e.target.value)}
            />
          </label>
          <label>
            {en ? "Successful sales" : "عدد المبيعات المؤكدة"}
            <input
              type="number"
              min="0"
              max="100000"
              value={sales}
              onChange={(e) => setSales(e.target.value)}
            />
          </label>
        </div>
      </div>
      <small>
        {en ? "Student pays" : "يدفع الطالب"} · {net}
      </small>
      <hr />
      <small>
        {en
          ? "Estimated semester commission"
          : "العمولة التقديرية للفصل الدراسي"}
      </small>
      <output aria-live="polite">{output}</output>
      <small>
        {en
          ? "Actual earnings depend on verified sales and refunds."
          : "الأرباح الفعلية تعتمد على المبيعات المؤكدة والاستردادات."}
      </small>
    </section>
  );
}
