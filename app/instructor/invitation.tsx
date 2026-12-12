"use client";
import {
  useEffect,
  useState,
  useSyncExternalStore,
  useRef,
  type FormEvent,
  type ReactNode,
} from "react";
import Link from "next/link";
import BrandLogo from "../brand-logo";
import { post } from "../campus/form";
import styles from "./invitation.module.css";

const endpoint = "/api/teaching/invitation";
function listen(change: () => void) {
  window.addEventListener("hashchange", change);
  return () => window.removeEventListener("hashchange", change);
}
export default function InvitationGate({ children }: { children: ReactNode }) {
  const hash = useSyncExternalStore(
    listen,
    () => location.hash,
    () => null,
  );
  if (!hash || !/^#[a-f0-9]{64}$/i.test(hash)) return children;
  return <Setup key={hash} token={hash.slice(1)} />;
}
type Offer = {
  name: string;
  email: string;
  terms: number;
  notice: string;
  rate: number;
  shared: boolean;
  budget: number;
  referral: string;
  existing: boolean;
};
const funding: Record<string, string> = {
  teacher: "المحاضر",
  shared: "مشترك",
  platform: "المنصة",
};
function Setup({ token }: { token: string }) {
  const [offer, setOffer] = useState<Offer>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [recent, setRecent] = useState(false);
  const [wait, setWait] = useState(0);
  const otp = useRef<HTMLInputElement>(null);
  useEffect(() => {
    let active = true;
    post(endpoint, { action: "open", token })
      .then((data) => {
        if (active) setOffer(data);
      })
      .catch((err) => {
        if (active) setError(err.message);
      });
    return () => {
      active = false;
    };
  }, [token]);
  useEffect(() => {
    if (!wait) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);
  useEffect(() => {
    if (sent) otp.current?.focus();
  }, [sent]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!offer || busy) return;
    const form = new FormData(event.currentTarget);
    const resend =
      (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") ===
      "resend";
    const action = sent && !resend ? "verify" : "send";
    if (!offer.existing && form.get("password") !== form.get("repeat")) {
      setError("كلمتا المرور غير متطابقتين.");
      return;
    }
    form.delete("repeat");
    setError("");
    setBusy(true);
    try {
      const reply = await post(endpoint, {
        ...Object.fromEntries(form),
        token,
        terms: offer.terms,
        existing: offer.existing,
        agree: form.has("agree"),
        action,
      });
      if (action === "verify") {
        history.replaceState(null, "", "/instructor");
        location.reload();
        return;
      }
      setSent(true);
      setRecent(Boolean(reply.recent));
      setWait(60);
      if (otp.current) {
        otp.current.value = "";
        otp.current.focus();
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "تعذر الاتصال. حاول مرة أخرى.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className={styles.page} dir="rtl">
      <section className={styles.card}>
        <header>
          <BrandLogo subtitle="مساحة المحاضر" compact />
          {offer && (
            <span className={styles.step}>{sent ? "٢ من ٢" : "١ من ٢"}</span>
          )}
        </header>
        <h1>
          {sent
            ? "تأكيد بريدك الإلكتروني"
            : offer?.existing
              ? "تفعيل عضوية المحاضر"
              : "تفعيل حساب المحاضر"}
        </h1>
        {!offer ? (
          error ? (
            <>
              <p role="alert">{error}</p>
              <Link href="/signin?next=/instructor">تسجيل الدخول</Link>
            </>
          ) : (
            <p role="status">بنتأكد من الدعوة…</p>
          )
        ) : (
          <form onSubmit={submit}>
            <p>
              {sent
                ? recent
                  ? "استخدم آخر رمز وصلك على بريدك. ما بعتناش رمز جديد خلال الدقيقة دي."
                  : "بعتنا رمز من ٦ أرقام لبريدك. الرمز صالح لمدة ١٠ دقائق أو لحد انتهاء الدعوة، أيهما أقرب."
                : offer.existing
                  ? "عندك حساب على المنصة. اكتب كلمة مروره الحالية لربط عضوية التدريس بنفس الحساب."
                  : "أكمل بياناتك وراجع الاتفاق. هنرسل رمز التحقق لبريد الدعوة."}
            </p>
            <label>
              البريد الإلكتروني
              <input
                value={offer.email}
                readOnly
                dir="ltr"
                type="email"
                autoComplete="username"
              />
            </label>
            <div hidden={sent}>
              <label>
                {offer.existing ? "الاسم المعروض" : "الاسم بالكامل"}
                <input
                  name="name"
                  required
                  minLength={2}
                  maxLength={160}
                  autoComplete="name"
                  defaultValue={offer.name}
                />
              </label>
              {!offer.existing && (
                <>
                  <label>
                    رقم الموبايل
                    <input
                      type="tel"
                      autoComplete="tel"
                      name="phone"
                      required
                      maxLength={24}
                      dir="ltr"
                      placeholder="01xxxxxxxxx"
                    />
                  </label>
                  <div className={styles.pair}>
                    <label>
                      الجامعة أو جهة العمل
                      <input
                        name="university"
                        required
                        minLength={2}
                        maxLength={180}
                        autoComplete="organization"
                      />
                    </label>
                    <label>
                      الكلية أو التخصص
                      <input
                        name="faculty"
                        required
                        minLength={2}
                        maxLength={180}
                      />
                    </label>
                  </div>
                </>
              )}
              <div className={offer.existing ? undefined : styles.pair}>
                <label>
                  {offer.existing ? "كلمة المرور الحالية" : "كلمة المرور"}
                  <input
                    name="password"
                    type="password"
                    dir="ltr"
                    required
                    minLength={offer.existing ? 1 : 10}
                    maxLength={256}
                    autoComplete={
                      offer.existing ? "current-password" : "new-password"
                    }
                  />
                </label>
                {!offer.existing && (
                  <label>
                    تأكيد كلمة المرور
                    <input
                      name="repeat"
                      type="password"
                      required
                      dir="ltr"
                      autoComplete="new-password"
                    />
                  </label>
                )}
              </div>
              {offer.existing ? (
                <Link href="/forgot-password" target="_blank" rel="noreferrer">
                  نسيت كلمة المرور؟
                </Link>
              ) : (
                <small>اختار كلمة مرور من ١٠ أحرف على الأقل.</small>
              )}
              <section className={styles.agreement}>
                <h2>اتفاق التدريس</h2>
                <p>{offer.notice}</p>
                <dl>
                  <dt>عمولة المنصة</dt>
                  <dd>{offer.rate / 100}%</dd>
                  <dt>تمويل التشغيل</dt>
                  <dd>{offer.shared ? "مشترك" : "المنصة"}</dd>
                  <dt>تمويل عمولة السفير</dt>
                  <dd>{funding[offer.referral]}</dd>
                  <dt>سقف التكاليف المباشرة شهريًا</dt>
                  <dd>{offer.budget / 100} ج.م</dd>
                </dl>
              </section>
              <label className={styles.check}>
                <input type="checkbox" name="agree" required />
                قرأت اتفاق التدريس وأوافق عليه
              </label>
            </div>
            {sent && (
              <label>
                رمز التحقق
                <input
                  ref={otp}
                  className={styles.otp}
                  name="code"
                  dir="ltr"
                  required
                  autoComplete="one-time-code"
                  inputMode="numeric"
                  maxLength={6}
                  minLength={6}
                  onChange={(e) => {
                    e.target.value = e.target.value.replace(/[٠-٩]/g, (d) =>
                      String(d.charCodeAt(0) - 1632),
                    );
                  }}
                />
              </label>
            )}
            {error && (
              <p role="alert" className={styles.error}>
                {error}
              </p>
            )}
            <button className={styles.primary} type="submit" disabled={busy}>
              {busy
                ? "لحظة من فضلك…"
                : sent
                  ? "تأكيد الرمز والدخول للوحة المحاضر"
                  : "إرسال رمز التحقق"}
            </button>
            {sent && (
              <div className={styles.links}>
                <button
                  disabled={busy || wait > 0}
                  formNoValidate
                  value="resend"
                  type="submit"
                >
                  {wait
                    ? "إعادة الإرسال بعد " + wait + " ث"
                    : "إعادة إرسال الرمز"}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setSent(false);
                    setError("");
                  }}
                >
                  تعديل البيانات
                </button>
              </div>
            )}
          </form>
        )}
      </section>
    </main>
  );
}
